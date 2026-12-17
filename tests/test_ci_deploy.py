from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unittest
import urllib.request

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_dist as bd  # noqa: E402
import cf_pages_deploy as cfd  # noqa: E402


def _copy_minimal_repo(dst: Path) -> None:
    """Copy current real public inputs into an isolated temporary repo for mutation tests."""
    for rel in [
        "LICENSE",
        "site/index.html",
        "site/css/styles.css",
        "site/js/soundwave-webgl.js",
        "site/js/data-adapter.js",
        "site/js/app.js",
        "benchmarks/v1-mini/cases.jsonl",
        "benchmarks/v1-mini/README.md",
        "data/catalog/models.json",
        "data/catalog/official-voices.json",
    ]:
        src = REPO_ROOT / rel
        target = dst / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, target)


def _rewrite_dist_checksums(dist_dir: Path) -> None:
    """Recompute SHA256SUMS.txt to simulate an attacker/tampered artifact with matching checksums."""
    pub = dist_dir / "public"
    lines = []
    for p in sorted(pub.rglob("*")):
        if p.is_file():
            rel = "public/" + p.relative_to(pub).as_posix()
            digest = hashlib.sha256(p.read_bytes()).hexdigest()
            lines.append(f"{digest}  {rel}")
    (dist_dir / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def _add_run_sample(
    repo: Path,
    manifest_name: str,
    mp3_rel: str,
    mp3_bytes: bytes,
    sample_overrides: dict,
    batch_overrides: dict | None = None,
) -> Path:
    mp3_sha = hashlib.sha256(mp3_bytes).hexdigest()
    mp3_path = repo / mp3_rel
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    mp3_path.write_bytes(mp3_bytes)

    sample = {
        "model_slug": "kokoro",
        "voice_mode": "official_preset",
        "voice_id": "zf_xiaoxiao",
        "case_id": "clarity-01",
        "reference_audio": None,
        "clone_mode": False,
        "mp3_rel_path": mp3_rel,
        "mp3_sha256": mp3_sha,
    }
    sample.update(sample_overrides)

    batch = {
        "batch_id": "nonclone-2026-12-15-test",
        "non_clone_verified": True,
        "reference_audio": None,
        "clone_mode": False,
        "samples": [sample],
    }
    if batch_overrides:
        batch.update(batch_overrides)

    rm_path = repo / "data/runs" / manifest_name
    rm_path.parent.mkdir(parents=True, exist_ok=True)
    rm_path.write_text(json.dumps(batch, ensure_ascii=False, indent=2), encoding="utf-8")
    return rm_path


class Blake3AndHashTests(unittest.TestCase):
    """Verify pure-stdlib BLAKE3 against official BLAKE3-team test vectors (0..3072 bytes)."""

    OFFICIAL_VECTORS = {
        0: "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262",
        1: "2d3adedff11b61f14c886e35afa036736dcd87a74d27b5c1510225d0f592e213",
        64: "4eed7141ea4a5cd4b788606bd23f46e212af9cacebacdc7d1f4c6dc7f2511b98",
        1024: "42214739f095a406f3fc83deb889744ac00df831c10daa55189b5d121c855af7",
        1025: "d00278ae47eb27b34faecf67b4fe263f82d5412916c1ffd97c8cb7fb814b8444",
        2048: "e776b6028c7cd22a4d0ba182a8bf62205d2ef576467e838ed6f2529b85fba24a",
        3072: "b98cb0ff3623be03326b373de6b9095218513e64f1ee2edd2525c7ad1e5cffd2",
    }

    def test_blake3_matches_official_test_vectors(self) -> None:
        for length, expected_hex in self.OFFICIAL_VECTORS.items():
            payload = bytes(i % 251 for i in range(length))
            actual = cfd.blake3_digest(payload, 32).hex()
            self.assertEqual(actual, expected_hex, f"BLAKE3 mismatch at len={length}")

    def test_batch_hashes_match_serial_in_manifest_order(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            paths = [Path(tmp) / f"{n:02}.mp3" for n in range(34)]
            for n, path in enumerate(paths):
                path.write_bytes(bytes([n]) * (n * 38 + 1))
            assets = cfd.collect_dist_assets(Path(tmp))
            self.assertEqual([a["hash"] for a in assets], [
                cfd.cf_pages_asset_hash(p.read_bytes(), p.suffix) for p in paths
            ])
            for path, asset in zip(paths, assets, strict=True):
                self.assertEqual(asset["size"], path.stat().st_size)
                self.assertEqual(asset["b64_size"], len(cfd.base64.b64encode(path.read_bytes())))

    def test_cf_pages_asset_hash_includes_extension_and_truncates_to_32_hex(self) -> None:
        h_html = cfd.cf_pages_asset_hash(b"hello", ".html")
        h_css = cfd.cf_pages_asset_hash(b"hello", ".css")
        h_noext = cfd.cf_pages_asset_hash(b"hello", "")
        self.assertEqual(len(h_html), 32)
        self.assertNotEqual(h_html, h_css)
        self.assertNotEqual(h_html, h_noext)
        self.assertRegex(h_html, r"^[0-9a-f]{32}$")


class OutputBoundarySafetyTests(unittest.TestCase):
    """Verify `--output` never deletes repo root, ancestors, source dirs, symlinks, or unfamiliar dirs."""

    def test_rejects_repo_root_ancestors_source_dirs_symlinks_and_unfamiliar_nonempty_dirs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sandbox_repo = tmp_path / "sandbox-repo"
            _copy_minimal_repo(sandbox_repo)

            # 1. Repo root itself
            with self.assertRaises(bd.BuildGateError):
                bd.build_dist(sandbox_repo, sandbox_repo)
            self.assertTrue((sandbox_repo / "site/index.html").is_file())

            # 2. Ancestor of repo root
            with self.assertRaises(bd.BuildGateError):
                bd.build_dist(sandbox_repo, tmp_path)
            self.assertTrue((sandbox_repo / "site/index.html").is_file())

            # 3. Protected source directories (site/, data/, inside site/)
            for bad_target in [sandbox_repo / "site", sandbox_repo / "data", sandbox_repo / "site/subdist"]:
                with self.assertRaises(bd.BuildGateError):
                    bd.build_dist(sandbox_repo, bad_target)
            self.assertTrue((sandbox_repo / "site/index.html").is_file())
            self.assertTrue((sandbox_repo / "data/catalog/models.json").is_file())

            # 4. Symlink output target and symlink ancestor
            real_target = tmp_path / "real_target"
            real_target.mkdir()
            link_target = tmp_path / "link_dist"
            os.symlink(real_target, link_target)
            with self.assertRaises(bd.BuildGateError):
                bd.build_dist(sandbox_repo, link_target)
            with self.assertRaises(bd.BuildGateError):
                bd.build_dist(sandbox_repo, link_target / "nested_dist")

            # 5. Non-empty unfamiliar directory must NOT be deleted
            unfamiliar = tmp_path / "user_files"
            unfamiliar.mkdir()
            sentinel = unfamiliar / "important.txt"
            sentinel.write_text("keep me", encoding="utf-8")
            with self.assertRaises(bd.BuildGateError):
                bd.build_dist(sandbox_repo, unfamiliar)
            self.assertTrue(sentinel.is_file())
            self.assertEqual(sentinel.read_text(encoding="utf-8"), "keep me")

            # 6. Dedicated dist/ builds cleanly and can be rebuilt once recognized as previous dist
            dedicated_dist = sandbox_repo / "dist"
            m1 = bd.build_dist(sandbox_repo, dedicated_dist)
            self.assertTrue(m1["gate_audit"]["passed"])
            m2 = bd.build_dist(sandbox_repo, dedicated_dist)
            self.assertTrue(m2["gate_audit"]["passed"])


class BuildAndGateTests(unittest.TestCase):
    def test_real_repo_builds_with_kokoro_p1_audio_and_verifies_standalone_artifact(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp) / "dist"
            manifest = bd.build_dist(REPO_ROOT, dist)
            self.assertTrue(manifest["gate_audit"]["passed"])
            self.assertEqual(manifest["audio_files_count"], 594)
            self.assertEqual(manifest["active_nonclone_cases"], 25)
            self.assertEqual(manifest["catalog_models_count"], 26)
            self.assertTrue((dist / "public/index.html").is_file())
            self.assertTrue((dist / "public/tts/index.html").is_file())
            expected_manifests = [
                "nonclone-moss-tts.json",
                "nonclone-m5-tts.json",
                "nonclone-ming-3.0-tts.json",
                "nonclone-qwen3-voicedesign.json",
                "nonclone-moss-voicegenerator.json",
                "nonclone-longcat-audiodit.json",
                "nonclone-kokoro-82m.json",
                "nonclone-qwen3-0.6b-gpu0.json",
                "nonclone-qwen3-1.7b-gpu0.json",
                "nonclone-cosyvoice-300m-sft-gpu2.json",
                "nonclone-kokoro-82m-gpu2.json",
                "nonclone-libra-tts-0.3b-gpu2.json",
                "nonclone-voxcpm2-voicedesign-gpu3.json",
                "nonclone-vibevoice-1.5b-native-gpu3.json",
            ]
            for mf in expected_manifests:
                self.assertTrue((dist / "public/tts/data/runs" / mf).is_file(), f"Missing manifest {mf}")
            cpu_mp3s = list((dist / "public/tts/audio/nonclone-p1/kokoro-82m").glob("*.mp3"))
            gpu_mp3s = list((dist / "public/tts/audio/nonclone-gpu-20261216").rglob("*.mp3"))
            self.assertEqual(len(cpu_mp3s), 39)
            self.assertEqual(len(gpu_mp3s), 223)
            all_mp3_names = [p.as_posix().lower() for p in (dist / "public/tts/audio").rglob("*.mp3")]
            self.assertFalse(any("omnivoice" in n for n in all_mp3_names))
            extended = dist / "public/tts/audio/nonclone-extended-20261216"
            self.assertEqual(len(list(extended.rglob("*.mp3"))), 332)
            moss = [n for n in all_mp3_names if "moss" in n]
            self.assertEqual(len(moss), 50)
            self.assertTrue(all("/nonclone-extended-20261216/moss-" in n for n in moss))
            self.assertFalse(any("moss-tts-local-v1.5-native-base25-gpu2" in n for n in all_mp3_names))

            res = bd.verify_dist_artifact(dist)
            self.assertEqual(res["status"], "artifact_verified")
            self.assertEqual(res["official_voices_verified_pairs"], 169)

            # Tampering with a built file without updating checksums fails
            (dist / "public/index.html").write_text("tampered", encoding="utf-8")
            with self.assertRaises(bd.BuildGateError):
                bd.verify_dist_artifact(dist)

    def test_synthetic_p0_zero_audio_repo_still_builds_and_verifies(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "p0-repo"
            dist = Path(tmp) / "dist"
            _copy_minimal_repo(repo)
            manifest = bd.build_dist(repo, dist)
            self.assertTrue(manifest["gate_audit"]["passed"])
            self.assertEqual(manifest["audio_files_count"], 0)
            self.assertEqual(manifest["active_nonclone_cases"], 25)
            shutil.rmtree(repo)
            res = bd.verify_dist_artifact(dist)
            self.assertEqual(res["status"], "artifact_verified")
            self.assertEqual(res["official_voices_verified_pairs"], 169)

    def test_authorized_official_preset_and_design_batches_and_standalone_verify_dist(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            dist = Path(tmp) / "dist"
            _copy_minimal_repo(repo)

            _add_run_sample(
                repo,
                "nonclone-kokoro.json",
                "audio/nonclone-p1/kokoro-zf_xiaoxiao-clarity-01.mp3",
                b"ID3-official-kokoro-preview",
                {"model_slug": "kokoro", "voice_mode": "official_preset", "voice_id": "zf_xiaoxiao"},
            )
            _add_run_sample(
                repo,
                "nonclone-voxcpm2.json",
                "audio/nonclone-p1/voxcpm2-design-clarity-01.mp3",
                b"ID3-voxcpm2-voicedesign-preview",
                {
                    "model_slug": "voxcpm2",
                    "voice_mode": "reference_free_design",
                    "voice_id": "design-neutral-zh-female",
                    "seed": 20261215,
                },
            )

            built = bd.build_dist(repo, dist)
            self.assertEqual(built["audio_files_count"], 2)

            # Remove source repo completely to prove verify_dist_artifact is 100% standalone
            shutil.rmtree(repo)
            res = bd.verify_dist_artifact(dist)
            self.assertEqual(res["status"], "artifact_verified")
            self.assertEqual(res["official_voices_verified_pairs"], 169)

    def test_verify_dist_rejects_tampered_manifest_even_when_checksums_are_recomputed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            dist = Path(tmp) / "dist"
            _copy_minimal_repo(repo)
            _add_run_sample(
                repo,
                "nonclone-kokoro.json",
                "audio/nonclone-p1/kokoro-zf_xiaoxiao-clarity-01.mp3",
                b"ID3-official-kokoro-preview",
                {"model_slug": "kokoro", "voice_mode": "official_preset", "voice_id": "zf_xiaoxiao"},
            )
            bd.build_dist(repo, dist)

            # Case A: tamper built manifest to inject reference_audio + clone_mode AND resync checksums
            built_manifest = dist / "public/tts/data/runs/nonclone-kokoro.json"
            orig_text = built_manifest.read_text(encoding="utf-8")
            tampered = json.loads(orig_text)
            tampered["reference_audio"] = "author_ref.wav"
            tampered["clone_mode"] = True
            tampered["samples"][0]["reference_audio"] = "author_ref.wav"
            tampered["samples"][0]["clone_mode"] = True
            built_manifest.write_text(json.dumps(tampered, indent=2), encoding="utf-8")
            _rewrite_dist_checksums(dist)

            with self.assertRaises(bd.BuildGateError) as ctx_a:
                bd.verify_dist_artifact(dist)
            self.assertIn("reference_audio", str(ctx_a.exception))

            # Case B: tamper built manifest to unknown voice_id AND resync checksums
            tampered_b = json.loads(orig_text)
            tampered_b["samples"][0]["voice_id"] = "zf_unknown_fake_voice"
            built_manifest.write_text(json.dumps(tampered_b, indent=2), encoding="utf-8")
            _rewrite_dist_checksums(dist)

            with self.assertRaises(bd.BuildGateError) as ctx_b:
                bd.verify_dist_artifact(dist)
            self.assertIn("official-voices.json", str(ctx_b.exception))

    def test_rejects_unknown_voice_wrong_model_voice_and_mismatched_voice_mode(self) -> None:
        # 1. Unknown voice_id on valid official_preset model
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            _add_run_sample(
                repo, "bad-unknown-voice.json", "audio/p1/a.mp3", b"ID3-a",
                {"model_slug": "kokoro", "voice_mode": "official_preset", "voice_id": "zf_does_not_exist"},
            )
            with self.assertRaises(bd.BuildGateError) as ctx:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("official-voices.json", str(ctx.exception))

        # 2. Valid voice_id attributed to WRONG model_slug ('Vivian' belongs to qwen3-tts, not kokoro)
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            _add_run_sample(
                repo, "bad-wrong-owner.json", "audio/p1/b.mp3", b"ID3-b",
                {"model_slug": "kokoro", "voice_mode": "official_preset", "voice_id": "Vivian"},
            )
            with self.assertRaises(bd.BuildGateError) as ctx2:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("Vivian", str(ctx2.exception))

        # 3. Clone-only or reference_free_design model falsely claiming official_preset
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            _add_run_sample(
                repo, "bad-mode.json", "audio/p1/c.mp3", b"ID3-c",
                {"model_slug": "voxcpm2", "voice_mode": "official_preset", "voice_id": "Vivian"},
            )
            with self.assertRaises(bd.BuildGateError) as ctx3:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("cannot claim voice_mode='official_preset'", str(ctx3.exception))

        # 4. reference_free_design sample missing integer frozen seed
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            _add_run_sample(
                repo, "bad-noseed.json", "audio/p1/d.mp3", b"ID3-d",
                {"model_slug": "voxcpm2", "voice_mode": "reference_free_design", "voice_id": "design-zh"},
            )
            with self.assertRaises(bd.BuildGateError) as ctx4:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("frozen seed", str(ctx4.exception))

    def test_rejects_retired_history_and_author_voice_artifacts(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            hist = repo / "data/runs/history-2026-09-16.json"
            hist.parent.mkdir(parents=True, exist_ok=True)
            hist.write_text("{}", encoding="utf-8")
            with self.assertRaises(bd.BuildGateError) as ctx:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("2026-09-16", str(ctx.exception))

    def test_rejects_undeclared_mp3_and_wav_files(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            stray = repo / "audio/stray.mp3"
            stray.parent.mkdir(parents=True, exist_ok=True)
            stray.write_bytes(b"stray")
            with self.assertRaises(bd.BuildGateError) as ctx:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("Undeclared MP3", str(ctx.exception))

            stray.unlink()
            wav = repo / "audio/raw.wav"
            wav.write_bytes(b"RIFF")
            with self.assertRaises(bd.BuildGateError) as ctx2:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn(".mp3", str(ctx2.exception))

    def test_rejects_symlink_input_and_hardcoded_root_path(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            secret_file = Path(tmp) / "outside.txt"
            secret_file.write_text("secret", encoding="utf-8")
            (repo / "LICENSE").unlink()
            os.symlink(secret_file, repo / "LICENSE")
            with self.assertRaises(bd.BuildGateError) as ctx:
                bd.build_dist(repo, Path(tmp) / "dist", verify_only=True)
            self.assertIn("Symlink", str(ctx.exception))

        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            _copy_minimal_repo(repo)
            html = (repo / "site/index.html").read_text(encoding="utf-8")
            (repo / "site/index.html").write_text(html.replace('./css/styles.css', '/css/styles.css'), encoding="utf-8")
            with self.assertRaises(bd.BuildGateError) as ctx2:
                bd.build_dist(repo, Path(tmp) / "dist")
            self.assertIn("Hardcoded domain-root", str(ctx2.exception))

    def test_asr_coverage_and_default_voice_denominators(self) -> None:
        seen = set()
        for path in (REPO_ROOT / "data/runs").glob("*.json"):
            batch = json.loads(path.read_text(encoding="utf-8"))
            base = [s for s in batch["samples"] if s["suite_role"] == "base25_default_voice"]
            self.assertEqual(len(base), 25)
            self.assertEqual(len({s["case_id"] for s in base}), 25)
            self.assertFalse(batch.get("ranked"))
            for sample in batch["samples"]:
                self.assertNotIn(sample["wav_sha256"], seen)
                seen.add(sample["wav_sha256"])
                self.assertEqual(set(sample["asr"]), {"sv", "qw"})
            diagnostics = batch["diagnostics"]
            self.assertEqual(len(diagnostics["metrics"]), 14)
            for key, rate in diagnostics["metrics"].items():
                engine, category, field = key.split("_")
                results = [s["asr"][engine][field] for s in base if s["category"] == category]
                if field == "slots":
                    results = [(sum(r.values()), len(r)) for r in results]
                num, den = map(sum, zip(*results))
                self.assertEqual(diagnostics["counts"][key], [num, den])
                self.assertEqual(round(100 * num / den, 2), rate)
        self.assertEqual(len(seen), 594)

    def test_model_judge_audit_items_match_same_batch_default_voice_mp3_hashes(self) -> None:
        """Guard against cross-batch hash reuse: every direct-listen judge item must match its own batch sample."""
        runs_dir = REPO_ROOT / "data/runs"
        checked_manifests = 0
        checked_items = 0
        for manifest_path in sorted(runs_dir.glob("*.json")):
            batch = json.loads(manifest_path.read_text(encoding="utf-8"))
            audit = batch.get("model_judge_audit")
            if not audit:
                continue
            checked_manifests += 1
            self.assertEqual(audit.get("auditor_type"), "model", f"{manifest_path.name}: auditor_type must be 'model'")
            self.assertEqual(audit.get("auditor_model_id"), "gemini-4-neon", f"{manifest_path.name}: auditor_model_id must be 'gemini-4-neon'")
            self.assertRegex(str(audit.get("audited_date") or ""), r"^2026-12-1[56]$", f"{manifest_path.name}: invalid audited_date")
            items = audit.get("items") or []
            self.assertGreater(len(items), 0, f"{manifest_path.name}: empty model_judge_audit.items")
            default_voice = batch.get("default_voice")
            self.assertTrue(default_voice, f"{manifest_path.name}: missing default_voice")
            samples_by_vc = {
                (s["voice_id"], s["case_id"]): s
                for s in batch.get("samples", [])
            }
            for item in items:
                checked_items += 1
                cid = item.get("case_id")
                prefix = str(item.get("mp3_sha256_prefix") or "")
                self.assertRegex(prefix, r"^[0-9a-f]{8,64}$", f"{manifest_path.name}/{cid}: bad mp3_sha256_prefix {prefix!r}")
                key = (default_voice, cid)
                self.assertIn(key, samples_by_vc, f"{manifest_path.name}: judge item {key} missing from batch samples")
                actual_sha = samples_by_vc[key]["mp3_sha256"]
                self.assertTrue(
                    actual_sha.startswith(prefix),
                    f"{manifest_path.name}/{cid}: cross-batch hash mismatch (judge prefix={prefix}, same-batch sample={actual_sha[:12]})",
                )
        self.assertEqual(checked_manifests, 12)
        self.assertEqual(checked_items, 55)

        # Ensure app.js never fabricates auditor_model_id or audited_date fallbacks on unknown records
        app_js = (REPO_ROOT / "site/js/app.js").read_text(encoding="utf-8")
        self.assertNotIn("audit.auditor_model_id || 'gemini-4-neon'", app_js)
        self.assertNotIn("audit.audited_date || batch.generated_at", app_js)
        self.assertIn("audit.auditor_model_id || '未记录'", app_js)
        self.assertIn("audit.audited_date || null", app_js)


class CloudflarePagesRestClientTests(unittest.TestCase):
    ACCOUNT_ID = "6a6d07eb58736c0ebdeb93a524eb43bb"
    PROJECT = "fxjzai-bench"
    API_TOKEN = "cf_secret_api_token_should_never_leak_987654"

    def _make_sample_dist(self, root: Path) -> Path:
        pub = root / "public"
        (pub / "tts").mkdir(parents=True, exist_ok=True)
        (pub / "index.html").write_text("<html>root</html>", encoding="utf-8")
        (pub / "tts/index.html").write_text("<html>tts</html>", encoding="utf-8")
        return pub

    def test_polls_past_intermediate_initialize_success_through_deploy_active_to_deploy_success(self) -> None:
        """Regression: initialize/success must NOT terminate polling early."""
        with tempfile.TemporaryDirectory() as tmp:
            pub = self._make_sample_dist(Path(tmp))
            assets = cfd.collect_dist_assets(pub)
            missing_only = [assets[1]["hash"]]
            jwt_seq = iter(["jwt_initial_secret_111111", "jwt_refreshed_secret_222222"])
            poll_count = {"n": 0}
            poll_seq = iter([
                {
                    "id": "dep-123",
                    "url": "https://dep-123.fxjzai-bench.pages.dev",
                    "latest_stage": {"name": "initialize", "status": "success"},
                    "stages": [
                        {"name": "queued", "status": "success"},
                        {"name": "initialize", "status": "success"},
                        {"name": "deploy", "status": "idle"},
                    ],
                },
                {
                    "id": "dep-123",
                    "url": "https://dep-123.fxjzai-bench.pages.dev",
                    "latest_stage": {"name": "deploy", "status": "active"},
                    "stages": [
                        {"name": "queued", "status": "success"},
                        {"name": "initialize", "status": "success"},
                        {"name": "deploy", "status": "active"},
                    ],
                },
                {
                    "id": "dep-123",
                    "url": "https://dep-123.fxjzai-bench.pages.dev",
                    "latest_stage": {"name": "deploy", "status": "success"},
                    "stages": [
                        {"name": "queued", "status": "success"},
                        {"name": "initialize", "status": "success"},
                        {"name": "deploy", "status": "success"},
                    ],
                },
            ])
            upload_401_once = {"done": False}

            def fake_transport(req: urllib.request.Request, _timeout: float) -> tuple[int, bytes]:
                auth = req.headers.get("Authorization", "")
                url = req.full_url
                if url.endswith("/upload-token"):
                    self.assertEqual(auth, f"Bearer {self.API_TOKEN}")
                    return 200, json.dumps({"success": True, "result": {"jwt": next(jwt_seq)}}).encode()
                if url.endswith("/pages/assets/check-missing"):
                    self.assertEqual(auth, "Bearer jwt_initial_secret_111111")
                    return 200, json.dumps({"success": True, "result": missing_only}).encode()
                if url.endswith("/pages/assets/upload"):
                    if not upload_401_once["done"]:
                        upload_401_once["done"] = True
                        return 401, json.dumps({"success": False, "errors": [{"code": 8000013, "message": "JWT expired"}]}).encode()
                    self.assertEqual(auth, "Bearer jwt_refreshed_secret_222222")
                    uploaded = json.loads((req.data or b"[]").decode())
                    self.assertEqual([x["key"] for x in uploaded], missing_only)
                    return 200, json.dumps({"success": True, "result": None}).encode()
                if url.endswith("/pages/assets/upsert-hashes"):
                    self.assertEqual(auth, "Bearer jwt_refreshed_secret_222222")
                    return 200, json.dumps({"success": True, "result": True}).encode()
                if url.endswith("/deployments") and req.get_method() == "POST":
                    self.assertEqual(auth, f"Bearer {self.API_TOKEN}")
                    body_txt = (req.data or b"").decode("utf-8")
                    self.assertIn('"/index.html"', body_txt)
                    self.assertIn('"/tts/index.html"', body_txt)
                    self.assertIn("abc123commit", body_txt)
                    return 200, json.dumps({"success": True, "result": {"id": "dep-123", "url": "https://dep-123.fxjzai-bench.pages.dev"}}).encode()
                if url.endswith("/deployments/dep-123") and req.get_method() == "GET":
                    poll_count["n"] += 1
                    return 200, json.dumps({"success": True, "result": next(poll_seq)}).encode()
                raise AssertionError(f"Unexpected call: {req.get_method()} {url}")

            client = cfd.CloudflarePagesClient(
                self.ACCOUNT_ID,
                self.PROJECT,
                self.API_TOKEN,
                transport=fake_transport,
                sleep_fn=lambda _s: None,
            )
            res = client.deploy_directory(pub, branch="main", commit_hash="abc123commit")
            self.assertEqual(res["status"], "success")
            self.assertEqual(res["deployment_id"], "dep-123")
            self.assertEqual(res["latest_stage"], {"name": "deploy", "status": "success"})
            self.assertEqual(poll_count["n"], 3)
            self.assertEqual(res["uploaded_missing"], 1)

    def test_intermediate_initialize_success_followed_by_deploy_failure_raises(self) -> None:
        """Regression: initialize/success followed by deploy/failure MUST fail, never report success."""
        with tempfile.TemporaryDirectory() as tmp:
            pub = self._make_sample_dist(Path(tmp))
            poll_count = {"n": 0}
            poll_seq = iter([
                {
                    "id": "dep-fail",
                    "latest_stage": {"name": "initialize", "status": "success"},
                    "stages": [
                        {"name": "initialize", "status": "success"},
                        {"name": "deploy", "status": "idle"},
                    ],
                },
                {
                    "id": "dep-fail",
                    "latest_stage": {"name": "deploy", "status": "failure"},
                    "stages": [
                        {"name": "initialize", "status": "success"},
                        {"name": "deploy", "status": "failure"},
                    ],
                },
            ])

            def fake_transport(req: urllib.request.Request, _timeout: float) -> tuple[int, bytes]:
                url = req.full_url
                if url.endswith("/upload-token"):
                    return 200, json.dumps({"success": True, "result": {"jwt": "jwt_secret_token_zzzz"}}).encode()
                if url.endswith("/check-missing"):
                    return 200, json.dumps({"success": True, "result": []}).encode()
                if url.endswith("/upsert-hashes"):
                    return 200, json.dumps({"success": True, "result": True}).encode()
                if url.endswith("/deployments") and req.get_method() == "POST":
                    return 200, json.dumps({"success": True, "result": {"id": "dep-fail"}}).encode()
                if url.endswith("/deployments/dep-fail"):
                    poll_count["n"] += 1
                    return 200, json.dumps({"success": True, "result": next(poll_seq)}).encode()
                raise AssertionError(url)

            client = cfd.CloudflarePagesClient(
                self.ACCOUNT_ID, self.PROJECT, self.API_TOKEN,
                transport=fake_transport, sleep_fn=lambda _s: None,
            )
            with self.assertRaises(cfd.DeployError) as ctx:
                client.deploy_directory(pub, branch="main")
            self.assertEqual(poll_count["n"], 2)
            self.assertIn("failure", str(ctx.exception))
            self.assertNotIn(self.API_TOKEN, str(ctx.exception))
            self.assertNotIn("jwt_secret_token_zzzz", str(ctx.exception))

    def test_stuck_on_initialize_success_times_out_instead_of_false_success(self) -> None:
        def fake_transport(req: urllib.request.Request, _timeout: float) -> tuple[int, bytes]:
            return 200, json.dumps({
                "success": True,
                "result": {"id": "dep-stuck", "latest_stage": {"name": "initialize", "status": "success"}},
            }).encode()

        client = cfd.CloudflarePagesClient(
            self.ACCOUNT_ID, self.PROJECT, self.API_TOKEN,
            poll_interval_seconds=0.0, poll_timeout_seconds=0.0,
            transport=fake_transport, sleep_fn=lambda _s: None,
        )
        with self.assertRaises(cfd.DeployError) as ctx:
            client.wait_for_deployment("dep-stuck")
        self.assertIn("Timed out", str(ctx.exception))

    def test_retries_transient_timeout_and_502_then_fails_cleanly_without_secret_leak(self) -> None:
        attempts = {"n": 0}

        def flaky_transport(req: urllib.request.Request, _timeout: float) -> tuple[int, bytes]:
            attempts["n"] += 1
            if attempts["n"] == 1:
                raise TimeoutError(f"timed out with {self.API_TOKEN}")
            if attempts["n"] == 2:
                return 502, f"Bad Gateway echoing Bearer {self.API_TOKEN}".encode()
            return 500, json.dumps({"success": False, "errors": [{"code": 1000, "message": f"boom {self.API_TOKEN}"}]}).encode()

        client = cfd.CloudflarePagesClient(
            self.ACCOUNT_ID, self.PROJECT, self.API_TOKEN,
            max_retries=2, transport=flaky_transport, sleep_fn=lambda _s: None,
        )
        with self.assertRaises(cfd.DeployError) as ctx:
            client.get_upload_token()
        self.assertEqual(attempts["n"], 3)
        self.assertNotIn(self.API_TOKEN, str(ctx.exception))
        self.assertIn("***REDACTED***", str(ctx.exception))

    def test_blocks_redirects_and_non_official_hosts(self) -> None:
        with self.assertRaises(cfd.DeployError):
            cfd.validate_cf_api_url("http://api.cloudflare.com/client/v4")
        with self.assertRaises(cfd.DeployError):
            cfd.validate_cf_api_url("https://evil.example.com/client/v4")

        handler = cfd._NoRedirectHandler()
        with self.assertRaises(cfd.DeployError) as ctx:
            handler.redirect_request(None, None, 302, "Found", {}, "https://evil.example.com/")
        self.assertIn("redirect", str(ctx.exception).lower())


class WorkflowSecurityStaticTests(unittest.TestCase):
    def test_ci_workflow_pins_actions_and_guards_secrets(self) -> None:
        wf = (REPO_ROOT / ".github/workflows/ci-deploy.yml").read_text(encoding="utf-8")
        self.assertNotIn("pull_request_target", wf)
        self.assertIn("contents: read", wf)
        self.assertIn("github.event_name != 'pull_request'", wf)
        self.assertIn("github.ref == 'refs/heads/main'", wf)
        uses_lines = re.findall(r"uses:\s*([^\s#]+)", wf)
        self.assertGreaterEqual(len(uses_lines), 5)
        for u in uses_lines:
            self.assertRegex(u, r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+@[0-9a-f]{40}$", f"Action not SHA-pinned: {u}")


if __name__ == "__main__":
    unittest.main()
