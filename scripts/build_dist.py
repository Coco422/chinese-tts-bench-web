#!/usr/bin/env python3
"""Reproducible whitelist static builder and privacy/semantic release gate for Chinese TTS Bench.

Builds `dist/` strictly from repository-local public inputs:
  - `dist/public/index.html`    Minimal root portal linking to `./tts/`
  - `dist/public/tts/**`        Main v3 static site, 25-item non-clone prompt bank,
                                16-project catalog, verified official voice registry,
                                and any explicitly authorized non-clone official-voice MP3s.
  - `dist/BUILD_MANIFEST.json`  File list, SHA256 hashes, Cloudflare Pages BLAKE3-32 hashes, gate report.
  - `dist/SHA256SUMS.txt`       Standard SHA256 checksums for artifact verification before deploy.

Zero external runtime dependencies (Python 3.10+ standard library only).
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
from typing import Any

# Frozen v1-mini prompt bank SHA256 (29 total texts: 25 active non-clone + 4 legacy clone retained unscored)
EXPECTED_CASES_SHA256 = "59b49e5b8262d6b2f097026e5629835dc6b6283b742fdace62db98e894330421"
EXPECTED_NONCLONE_COUNT = 25

# Known SHA256 hashes of the 14 retired 2026-09-16 author-cloned MP3 files (permanently blocked from public builds)
RETIRED_AUTHOR_VOICE_SHA256S = frozenset({
    "e3d59a0fa1463e8701639be983d1b40733886cb8e54e325cad161d71ae51b1b0",
    "ca07d85e65e659e73f6f0bd63177a0d1147180ac1707015445c1493ff6860880",
    "f21a095f4bb0efaf073aec674e516803e475611463aa899d2008691127bcb5f2",
    "87d9b90cb49b9713a9b2ec947e2512bcac3132e11cca93e2d941cc1f31b3d889",
    "72718950c33061c4105fcbc83f43dc5b09e1ae178b300a595d399717fa7e028c",
    "d26fa8345c67b6e8b988da5f1724fc9421912dba3c227b4d5226ed2139cf8fa5",
    "f200e5cde80b50e1550bbed21cdb922bd190f98847278893db1ef304da6fea71",
    "bfa769e114e99ac9c12e64733fcdb0e57a1bc4cc3744dcced301373ee15ab961",
    "4630e9970cc599fa85b95682b969fb2557c9384b56ffc64d445bc3a095ea8c36",
    "709ef04cc2f9ce09b68767efbc948de10b32c0e1b0eb4ca78060574dff76ca79",
    "24740b52ec5626960bf5b7b832fef099bc7905c4957f25e23baeffab4c490025",
    "cb0aa0dddc9554c75bc970396ca2e176fbf3cf25c7b43d0f6595fc09d5284537",
    "b26168bb8cceb39852a3134cecae1e32ad2f7e74ac36d966612e79fc63ba3502",
    "7ba8934316d4703c14d7bb83ad515571d78e7e35f4c26141585b97e30114469b",
})

FORBIDDEN_PUBLIC_EXTS = frozenset({
    ".wav", ".flac", ".pcm", ".toml", ".log", ".pid", ".py", ".sh", ".env", ".pem", ".key",
})

PROTECTED_REPO_SUBDIRS = frozenset({
    "site", "benchmarks", "data", "audio", "scripts", "tests", "docs", ".github", ".git",
})

BUILDER_MARKER_PROJECT = "fxjzai-bench"
BUILDER_MARKER_DEPLOY_ROOT = "public/"
BUILDER_MARKER_SUBPATH = "tts/"
EXPECTED_DIST_TOP_ENTRIES = frozenset({"BUILD_MANIFEST.json", "SHA256SUMS.txt", "public"})

# Patterns prohibited in published site/data assets
FORBIDDEN_TEXT_PATTERNS = [
    re.compile(r"history-2026-09-16"),
    re.compile(r"audio/2026-09-16"),
    re.compile(r"results-2026-09-16"),
    re.compile(r"/Users/"),
    re.compile(r"(?<![.\w])/data/"),
    re.compile(r"172\.16\.99\.32"),
    re.compile(r"yangr@"),
    re.compile(r"local\.toml"),
    re.compile(r"\brun\.json\b"),
    re.compile(r"worker\.log"),
    re.compile(r"tts-bench-pilot"),
]

# Legacy date is forbidden in site/ and data/ (but allowed in README historical notes if needed)
FORBIDDEN_SITE_DATA_PATTERNS = [
    re.compile(r"2026-09-16"),
]

ROOT_HARDCODE_PATTERNS = [
    re.compile(r"""(?:href|src)\s*=\s*["']/(?!/)"""),
    re.compile(r"""fetch\(\s*["'`]/"""),
]

STATIC_WHITELIST: list[tuple[str, str, str]] = [
    ("site/index.html", "tts/index.html", "v3 static SPA entrypoint under /tts/"),
    ("site/css/styles.css", "tts/css/styles.css", "v3 visual stylesheet"),
    ("site/js/soundwave-webgl.js", "tts/js/soundwave-webgl.js", "autonomous 3D optical-glass soundwave & deterministic model SVG generator"),
    ("site/js/data-adapter.js", "tts/js/data-adapter.js", "centralized data adapter (/tts/ subpath & /site/ preview compatible)"),
    ("site/js/app.js", "tts/js/app.js", "SPA router, catalog & official preset voice directory"),
    ("benchmarks/v1-mini/cases.jsonl", "tts/benchmarks/v1-mini/cases.jsonl", "frozen v1-mini prompt bank (25 active non-clone + 4 legacy clone retained unscored)"),
    ("benchmarks/v1-mini/README.md", "tts/benchmarks/v1-mini/README.md", "v1-mini prompt bank specification"),
    ("data/catalog/models.json", "tts/data/catalog/models.json", "verified Chinese TTS catalog & non-clone capability matrix"),
    ("data/catalog/official-voices.json", "tts/data/catalog/official-voices.json", "verified official preset voice registry"),
    ("LICENSE", "tts/LICENSE", "site source MIT license"),
]

ROOT_PORTAL_HTML = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="FXJZAI Bench — 开源模型同题评测入口。" />
  <title>Bench · 评测入口</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='2' y='10' width='2.4' height='4' rx='1.2' fill='%230066FF' opacity='.55'/%3E%3Crect x='6.4' y='6' width='2.4' height='12' rx='1.2' fill='%230066FF' opacity='.85'/%3E%3Crect x='10.8' y='3' width='2.4' height='18' rx='1.2' fill='%230066FF'/%3E%3Crect x='15.2' y='7' width='2.4' height='10' rx='1.2' fill='%230066FF' opacity='.82'/%3E%3Crect x='19.6' y='10' width='2.4' height='4' rx='1.2' fill='%230066FF' opacity='.55'/%3E%3C/svg%3E" />
  <style>
    :root { color-scheme: light; --ink: #0b0f19; --muted: #525d70; --accent: #0066ff; --border: #e4e9f2; --bg: #ffffff; --surface: #f7f9fc; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Noto Sans SC", sans-serif; line-height: 1.6; }
    main { width: 100%; max-width: 560px; }
    .eyebrow { margin: 0 0 8px; font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
    h1 { margin: 0 0 18px; font-size: 28px; font-weight: 700; letter-spacing: -0.025em; }
    .entry-card { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 22px; border-radius: 16px; border: 1px solid var(--border); background: var(--surface); color: inherit; text-decoration: none; transition: border-color 0.16s ease, box-shadow 0.16s ease; }
    .entry-card:hover { border-color: #b7d3ff; box-shadow: 0 8px 24px rgba(15, 36, 84, 0.06); }
    .entry-card:focus-visible { outline: 2.5px solid var(--accent); outline-offset: 2px; }
    .entry-title { margin: 0; font-size: 18px; font-weight: 700; }
    .entry-desc { margin: 4px 0 0; font-size: 14px; color: var(--muted); }
    .entry-arrow { flex-shrink: 0; font-size: 14px; font-weight: 600; color: var(--accent); white-space: nowrap; }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">BENCH.FXJZAI.COM</p>
    <h1>开源评测入口</h1>
    <a class="entry-card" href="./tts/">
      <div>
        <p class="entry-title">Chinese TTS Bench</p>
        <p class="entry-desc">中文开源语音模型无克隆官方音色基础评测、项目目录与协议（/tts/）</p>
      </div>
      <span class="entry-arrow">进入 /tts/ ›</span>
    </a>
  </main>
</body>
</html>
"""


class BuildGateError(RuntimeError):
    """Raised when build inputs, output targets, or built artifacts violate release gates."""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def ensure_safe_repo_file(content_root: Path, rel_path: str) -> Path:
    """Validate that `rel_path` is strictly relative, symlink-free, non-hidden, and inside `content_root`."""
    if not rel_path or rel_path.startswith("/") or "\\" in rel_path:
        raise BuildGateError(f"Unsafe path (must be POSIX relative): {rel_path!r}")
    parts = Path(rel_path).parts
    for part in parts:
        if part in ("..", ".") or part.startswith("."):
            raise BuildGateError(f"Forbidden path segment {part!r} in {rel_path!r}")
    root_resolved = content_root.resolve()
    cur = root_resolved
    for part in parts:
        cur = cur / part
        if cur.is_symlink():
            raise BuildGateError(f"Symlink rejected in public build input: {rel_path!r}")
    resolved = cur.resolve()
    try:
        resolved.relative_to(root_resolved)
    except ValueError as exc:
        raise BuildGateError(f"Path escapes content root: {rel_path!r}") from exc
    if not resolved.is_file():
        raise BuildGateError(f"Missing required build input file: {rel_path!r}")
    return resolved


def _is_recognized_previous_dist(out_dir: Path) -> bool:
    """Return True only when `out_dir` matches the exact structure produced by this builder."""
    if not out_dir.is_dir() or out_dir.is_symlink():
        return False
    entries = {p.name for p in out_dir.iterdir()}
    if not entries.issubset(EXPECTED_DIST_TOP_ENTRIES):
        return False
    manifest_path = out_dir / "BUILD_MANIFEST.json"
    sums_path = out_dir / "SHA256SUMS.txt"
    pub_dir = out_dir / "public"
    if not (manifest_path.is_file() and sums_path.is_file() and pub_dir.is_dir()):
        return False
    if manifest_path.is_symlink() or sums_path.is_symlink() or pub_dir.is_symlink():
        return False
    try:
        m = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False
    return (
        isinstance(m, dict)
        and m.get("pages_project") == BUILDER_MARKER_PROJECT
        and m.get("deploy_root") == BUILDER_MARKER_DEPLOY_ROOT
        and m.get("app_subpath") == BUILDER_MARKER_SUBPATH
        and isinstance(m.get("files"), list)
    )


def validate_safe_output_dir(repo_root: Path, raw_output: Path) -> Path:
    """Strictly guard `--output` before any clean rebuild so user source or unfamiliar dirs can never be deleted."""
    repo_resolved = repo_root.resolve()

    # Check the target path itself and any non-system symlink ancestors cleanly.
    # For relative paths or paths under repo_root, walk each component before resolution.
    candidate_abs = raw_output if raw_output.is_absolute() else (Path.cwd() / raw_output)
    if candidate_abs.is_symlink():
        raise BuildGateError(f"Refusing symlink output target: {raw_output}")

    # Check ancestor symlinks inside repo_root (e.g. repo/link_dir/dist) or on the final parent chain
    # (without falsely rejecting OS-level /var -> /private/var on macOS).
    raw_parents_to_check: list[Path] = []
    cur = candidate_abs
    while cur != cur.parent:
        raw_parents_to_check.append(cur)
        cur = cur.parent
    for anc in raw_parents_to_check:
        if anc.is_symlink():
            # Allow macOS system-level /var -> /private/var and /tmp -> /private/tmp only when anc is /var or /tmp
            if str(anc) in ("/var", "/tmp", "/etc"):
                continue
            raise BuildGateError(f"Refusing output path with symlink ancestor {anc}: {raw_output}")

    out_resolved = candidate_abs.resolve()

    # Forbid filesystem root, repo root itself, or any ancestor of repo root
    if out_resolved == out_resolved.parent:
        raise BuildGateError(f"Refusing filesystem root as output directory: {out_resolved}")
    if out_resolved == repo_resolved:
        raise BuildGateError(f"Refusing repository root as output directory: {out_resolved}")
    try:
        repo_resolved.relative_to(out_resolved)
        raise BuildGateError(f"Refusing ancestor of repository root as output directory: {out_resolved}")
    except ValueError:
        pass

    # Forbid overlapping any protected source directory inside repo_root
    for sub in PROTECTED_REPO_SUBDIRS:
        protected = (repo_resolved / sub).resolve()
        if out_resolved == protected:
            raise BuildGateError(f"Refusing protected repository source directory as output: {out_resolved}")
        try:
            out_resolved.relative_to(protected)
            raise BuildGateError(f"Refusing output inside protected source directory {sub}/: {out_resolved}")
        except ValueError:
            pass
        try:
            protected.relative_to(out_resolved)
            raise BuildGateError(f"Refusing output containing protected source directory {sub}/: {out_resolved}")
        except ValueError:
            pass

    # If output directory already exists, refuse non-empty unfamiliar directories
    if out_resolved.exists():
        if not out_resolved.is_dir():
            raise BuildGateError(f"Output path exists and is not a directory: {out_resolved}")
        if any(out_resolved.iterdir()) and not _is_recognized_previous_dist(out_resolved):
            raise BuildGateError(
                f"Refusing to delete non-empty directory not generated by build_dist.py: {out_resolved}"
            )

    return out_resolved


def validate_repo_hygiene(content_root: Path) -> list[str]:
    """Fail if retired author-voice history files or unmanaged audio exist under `content_root`."""
    issues: list[str] = []
    for retired in [content_root / "audio/2026-09-16", content_root / "data/runs/history-2026-09-16.json"]:
        if retired.exists() or retired.is_symlink():
            issues.append(f"Retired author-voice artifact must not exist: {retired.relative_to(content_root)}")

    runs_dir = content_root / "data/runs"
    if runs_dir.exists():
        for p in sorted(runs_dir.rglob("*")):
            if p.is_symlink():
                issues.append(f"Symlink forbidden under data/runs: {p.relative_to(content_root)}")
            elif p.is_file() and p.name != ".gitkeep":
                if "2026-09-16" in p.name or "history" in p.name.lower():
                    issues.append(f"Retired historical run file forbidden: {p.relative_to(content_root)}")
                elif p.suffix.lower() != ".json":
                    issues.append(f"Non-JSON file forbidden under data/runs: {p.relative_to(content_root)}")

    audio_dir = content_root / "audio"
    if audio_dir.exists():
        for p in sorted(audio_dir.rglob("*")):
            if p.is_symlink():
                issues.append(f"Symlink forbidden under audio/: {p.relative_to(content_root)}")
            elif p.is_file() and p.name != ".gitkeep":
                if p.suffix.lower() != ".mp3":
                    issues.append(f"Only authorized derivative .mp3 allowed under audio/, found: {p.relative_to(content_root)}")
                else:
                    digest = sha256_bytes(p.read_bytes())
                    if digest in RETIRED_AUTHOR_VOICE_SHA256S:
                        issues.append(f"Retired author-voice MP3 hash detected: {p.relative_to(content_root)} ({digest[:12]})")
    return issues


def validate_semantics(
    content_root: Path,
) -> tuple[dict[str, str], set[tuple[str, str]], set[str], list[str]]:
    """Validate prompt bank (25 non-clone), catalog model modes, and official voice registry.

    Returns:
      - `model_modes`: mapping `model_slug -> non_clone_mode`
      - `official_voice_pairs`: set of verified `(model_slug, voice_id)` pairs from `official-voices.json`
      - `nonclone_case_ids`: set of 25 active non-clone case IDs
      - `issues`: list of validation errors
    """
    issues: list[str] = []

    # 1. Prompt bank
    cases_path = ensure_safe_repo_file(content_root, "benchmarks/v1-mini/cases.jsonl")
    cases_bytes = cases_path.read_bytes()
    actual_cases_sha = sha256_bytes(cases_bytes)
    if actual_cases_sha != EXPECTED_CASES_SHA256:
        issues.append(
            f"cases.jsonl SHA256 mismatch: expected {EXPECTED_CASES_SHA256}, got {actual_cases_sha}"
        )
    case_rows = [json.loads(l) for l in cases_bytes.decode("utf-8").splitlines() if l.strip()]
    case_ids = [r["id"] for r in case_rows]
    if len(case_ids) != len(set(case_ids)):
        issues.append("Duplicate case IDs in benchmarks/v1-mini/cases.jsonl")
    nonclone_ids = {r["id"] for r in case_rows if r.get("category") != "clone"}
    if len(nonclone_ids) != EXPECTED_NONCLONE_COUNT:
        issues.append(f"Expected {EXPECTED_NONCLONE_COUNT} non-clone cases, found {len(nonclone_ids)}")

    # 2. Catalog
    models_path = ensure_safe_repo_file(content_root, "data/catalog/models.json")
    catalog = json.loads(models_path.read_text(encoding="utf-8"))
    models = catalog.get("models")
    if not isinstance(models, list) or len(models) < 12:
        issues.append("data/catalog/models.json must contain a non-empty models list (>=12 entries)")
        models = []
    model_modes: dict[str, str] = {}
    for m in models:
        slug = m.get("slug")
        if not slug or slug in model_modes:
            issues.append(f"Missing or duplicate model slug: {slug!r}")
            continue
        mode = m.get("non_clone_mode")
        if mode not in (
            "official_preset",
            "reference_free_design",
            "reference_free_random",
            "clone_only",
            "tool_excluded",
        ):
            issues.append(f"Model {slug} has invalid non_clone_mode: {mode!r}")
        else:
            model_modes[slug] = mode
        lic = m.get("licenses") or {}
        for k in ("code", "weights", "output"):
            if not lic.get(k):
                issues.append(f"Model {slug} missing licenses.{k}")

    # 3. Official voices
    voices_path = ensure_safe_repo_file(content_root, "data/catalog/official-voices.json")
    voices_obj = json.loads(voices_path.read_text(encoding="utf-8"))
    voices = voices_obj.get("voices")
    if not isinstance(voices, list) or len(voices) == 0:
        issues.append("data/catalog/official-voices.json must contain a non-empty voices list")
        voices = []
    seen_entry_ids: set[str] = set()
    official_voice_pairs: set[tuple[str, str]] = set()
    for v in voices:
        entry_id = v.get("id")
        if not entry_id or entry_id in seen_entry_ids:
            issues.append(f"Missing or duplicate official voice entry id: {entry_id!r}")
            continue
        seen_entry_ids.add(entry_id)
        mslug = v.get("model_slug")
        vid = v.get("voice_id")
        if mslug not in model_modes:
            issues.append(f"Official voice {entry_id} references unknown model_slug {mslug!r}")
        elif model_modes[mslug] != "official_preset":
            issues.append(
                f"Official voice {entry_id} belongs to model {mslug!r} whose non_clone_mode is {model_modes[mslug]!r}, not 'official_preset'"
            )
        if not vid or not v.get("language") or not v.get("source_url"):
            issues.append(f"Official voice {entry_id} missing voice_id/language/source_url")
        elif mslug in model_modes:
            official_voice_pairs.add((mslug, str(vid)))
        if v.get("audio_status") not in ("not_generated", "generated"):
            issues.append(f"Official voice {entry_id} has invalid audio_status: {v.get('audio_status')!r}")

    return model_modes, official_voice_pairs, nonclone_ids, issues


def collect_authorized_audio_batches(
    content_root: Path,
    model_modes: dict[str, str],
    official_voice_pairs: set[tuple[str, str]],
    valid_nonclone_case_ids: set[str],
) -> tuple[list[tuple[str, str, str]], list[str]]:
    """Inspect `data/runs/*.json` under `content_root` for authorized non-clone audio batches.

    Validates:
      - `non_clone_verified is True`, `reference_audio is None`, `clone_mode is False`
      - For `voice_mode == "official_preset"`: model must have `non_clone_mode == "official_preset"`
        AND `(model_slug, voice_id)` must exist in `data/catalog/official-voices.json`.
      - For `voice_mode in ("reference_free_design", "reference_free_random")`: model must match that
        exact `non_clone_mode` in `models.json` AND declare an integer frozen `seed` + non-empty `voice_id`.
      - Every declared MP3 exists, matches exact `mp3_sha256`, and is not a retired author-voice hash.
      - No undeclared stray MP3 exists under `audio/`.
    """
    extra_files: list[tuple[str, str, str]] = []
    declared_mp3_rels: set[str] = set()
    issues: list[str] = []

    runs_dir = content_root / "data/runs"
    if runs_dir.is_dir():
        for manifest_path in sorted(runs_dir.glob("*.json")):
            rel_manifest = manifest_path.relative_to(content_root).as_posix()
            try:
                safe_manifest = ensure_safe_repo_file(content_root, rel_manifest)
                batch = json.loads(safe_manifest.read_text(encoding="utf-8"))
            except (BuildGateError, json.JSONDecodeError) as exc:
                issues.append(f"Invalid run manifest {rel_manifest}: {exc}")
                continue

            if batch.get("non_clone_verified") is not True:
                issues.append(f"Run manifest {rel_manifest} missing non_clone_verified=true")
            if batch.get("reference_audio") is not None:
                issues.append(f"Run manifest {rel_manifest} must have reference_audio=null")
            if batch.get("clone_mode") is not False:
                issues.append(f"Run manifest {rel_manifest} must have clone_mode=false")
            if not batch.get("batch_id"):
                issues.append(f"Run manifest {rel_manifest} missing batch_id")

            extra_files.append((rel_manifest, f"tts/{rel_manifest}", f"authorized non-clone run manifest ({batch.get('batch_id', rel_manifest)})"))

            samples = batch.get("samples")
            if not isinstance(samples, list):
                issues.append(f"Run manifest {rel_manifest} missing samples list")
                continue

            for idx, sample in enumerate(samples):
                sid = f"{rel_manifest}#samples[{idx}]"
                if sample.get("reference_audio") is not None:
                    issues.append(f"{sid}: reference_audio must be null")
                if sample.get("clone_mode") is not False:
                    issues.append(f"{sid}: clone_mode must be false")

                mslug = sample.get("model_slug")
                vmode = sample.get("voice_mode")
                vid = sample.get("voice_id")

                if mslug not in model_modes:
                    issues.append(f"{sid}: unknown model_slug {mslug!r}")
                else:
                    catalog_mode = model_modes[mslug]
                    if vmode == "official_preset":
                        if catalog_mode != "official_preset":
                            issues.append(
                                f"{sid}: model {mslug!r} has catalog non_clone_mode={catalog_mode!r} and cannot claim voice_mode='official_preset'"
                            )
                        if not vid or (mslug, str(vid)) not in official_voice_pairs:
                            issues.append(
                                f"{sid}: (model_slug={mslug!r}, voice_id={vid!r}) not found in data/catalog/official-voices.json"
                            )
                    elif vmode in ("reference_free_design", "reference_free_random"):
                        if catalog_mode != vmode:
                            issues.append(
                                f"{sid}: model {mslug!r} catalog non_clone_mode={catalog_mode!r} does not match sample voice_mode={vmode!r}"
                            )
                        if not vid:
                            issues.append(f"{sid}: missing voice_id/descriptor for {vmode}")
                        seed = sample.get("seed")
                        if not isinstance(seed, int) or isinstance(seed, bool):
                            issues.append(f"{sid}: {vmode} sample must declare an integer frozen seed")
                    else:
                        issues.append(f"{sid}: invalid voice_mode {vmode!r}")

                if sample.get("case_id") not in valid_nonclone_case_ids:
                    issues.append(f"{sid}: case_id {sample.get('case_id')!r} not in 25 non-clone foundation set")

                mp3_rel = sample.get("mp3_rel_path")
                expected_sha = sample.get("mp3_sha256")
                if not mp3_rel or not expected_sha:
                    issues.append(f"{sid}: missing mp3_rel_path or mp3_sha256")
                    continue
                if not str(mp3_rel).startswith("audio/") or not str(mp3_rel).endswith(".mp3"):
                    issues.append(f"{sid}: mp3_rel_path must live under audio/ and end with .mp3: {mp3_rel!r}")
                    continue
                try:
                    safe_mp3 = ensure_safe_repo_file(content_root, mp3_rel)
                except BuildGateError as exc:
                    issues.append(f"{sid}: {exc}")
                    continue
                actual_sha = sha256_bytes(safe_mp3.read_bytes())
                if actual_sha in RETIRED_AUTHOR_VOICE_SHA256S:
                    issues.append(f"{sid}: retired author-voice MP3 hash blocked ({actual_sha[:12]})")
                    continue
                if actual_sha != expected_sha:
                    issues.append(f"{sid}: mp3_sha256 mismatch (expected {expected_sha[:12]}, got {actual_sha[:12]})")
                    continue
                if mp3_rel not in declared_mp3_rels:
                    declared_mp3_rels.add(mp3_rel)
                    extra_files.append((mp3_rel, f"tts/{mp3_rel}", f"authorized non-clone audio ({mslug}/{vid}/{sample.get('case_id')})"))

    # Reject any undeclared MP3s sitting under audio/
    audio_dir = content_root / "audio"
    if audio_dir.is_dir():
        for mp3 in sorted(audio_dir.rglob("*.mp3")):
            rel = mp3.relative_to(content_root).as_posix()
            if rel not in declared_mp3_rels:
                issues.append(f"Undeclared MP3 file under audio/ (not listed in any validated data/runs/*.json manifest): {rel}")

    return extra_files, issues


def scan_built_public_dir(public_dir: Path) -> list[str]:
    """Audit every file inside `dist/public/` for forbidden extensions, leaked strings, and root hardcodes."""
    issues: list[str] = []
    for p in sorted(public_dir.rglob("*")):
        rel = p.relative_to(public_dir).as_posix()
        if p.is_symlink():
            issues.append(f"Symlink found in built output: {rel}")
            continue
        if not p.is_file():
            continue
        if any(part.startswith(".") for part in Path(rel).parts):
            issues.append(f"Hidden file found in built output: {rel}")
        ext = p.suffix.lower()
        if ext in FORBIDDEN_PUBLIC_EXTS:
            issues.append(f"Forbidden extension in built output: {rel}")
        if ext == ".mp3":
            digest = sha256_bytes(p.read_bytes())
            if digest in RETIRED_AUTHOR_VOICE_SHA256S:
                issues.append(f"Retired author-voice MP3 leaked into built output: {rel}")
        if ext in {".html", ".css", ".js", ".json", ".jsonl", ".md", ".txt", ""}:
            txt = p.read_text(encoding="utf-8", errors="ignore")
            for pat in FORBIDDEN_TEXT_PATTERNS:
                m = pat.search(txt)
                if m:
                    issues.append(f"Forbidden pattern {pat.pattern!r} matched in {rel}: {m.group(0)!r}")
            if rel.startswith(("tts/index.html", "tts/css/", "tts/js/", "tts/data/", "index.html")):
                for pat in FORBIDDEN_SITE_DATA_PATTERNS:
                    m = pat.search(txt)
                    if m:
                        issues.append(f"Retired date pattern {pat.pattern!r} matched in {rel}: {m.group(0)!r}")
            if ext in {".html", ".js"}:
                for pat in ROOT_HARDCODE_PATTERNS:
                    m = pat.search(txt)
                    if m:
                        issues.append(f"Hardcoded domain-root path {pat.pattern!r} matched in {rel}: {m.group(0)!r}")
    return issues


def build_dist(repo_root: Path, output_dir: Path, verify_only: bool = False) -> dict[str, Any]:
    repo_root = repo_root.resolve()

    safe_output = None if verify_only else validate_safe_output_dir(repo_root, output_dir)

    issues = validate_repo_hygiene(repo_root)
    model_modes, official_voice_pairs, nonclone_ids, sem_issues = validate_semantics(repo_root)
    issues.extend(sem_issues)

    extra_audio_files, audio_issues = collect_authorized_audio_batches(
        repo_root, model_modes, official_voice_pairs, nonclone_ids
    )
    issues.extend(audio_issues)

    all_inputs = list(STATIC_WHITELIST) + extra_audio_files
    resolved_pairs: list[tuple[Path, str, str, str]] = []
    for src_rel, dst_rel, desc in all_inputs:
        try:
            src_abs = ensure_safe_repo_file(repo_root, src_rel)
            resolved_pairs.append((src_abs, src_rel, dst_rel, desc))
        except BuildGateError as exc:
            issues.append(str(exc))

    if issues:
        raise BuildGateError("Release gate failed:\n - " + "\n - ".join(issues))

    if verify_only:
        return {
            "status": "verified",
            "repo_root": str(repo_root),
            "whitelisted_inputs": len(resolved_pairs),
            "audio_files_count": sum(1 for _, _, dst, _ in resolved_pairs if dst.endswith(".mp3")),
        }

    assert safe_output is not None
    public_dir = safe_output / "public"
    if safe_output.exists():
        shutil.rmtree(safe_output)
    (public_dir / "tts").mkdir(parents=True, exist_ok=True)

    # Import BLAKE3 hasher from sibling script for Cloudflare Pages manifest parity
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from cf_pages_deploy import _asset_hashes, cf_pages_asset_hash  # noqa: PLC0415

    manifest_files: list[dict[str, Any]] = []
    sha_lines: list[str] = []
    total_bytes = 0

    root_index_path = public_dir / "index.html"
    root_index_path.write_text(ROOT_PORTAL_HTML, encoding="utf-8")
    root_bytes = root_index_path.read_bytes()
    root_sha = sha256_bytes(root_bytes)
    root_b3 = cf_pages_asset_hash(root_bytes, ".html")
    total_bytes += len(root_bytes)
    manifest_files.append({
        "deploy_path": "index.html",
        "source_rel_path": None,
        "bytes": len(root_bytes),
        "sha256": root_sha,
        "cf_pages_hash": root_b3,
        "purpose": "minimal root portal linking to ./tts/",
    })
    sha_lines.append(f"{root_sha}  public/index.html")

    for src_abs, src_rel, dst_rel, desc in resolved_pairs:
        dst_abs = public_dir / dst_rel
        dst_abs.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_abs, dst_abs)
        raw = dst_abs.read_bytes()
        digest = sha256_bytes(raw)
        total_bytes += len(raw)
        manifest_files.append({
            "deploy_path": dst_rel,
            "source_rel_path": src_rel,
            "bytes": len(raw),
            "sha256": digest,
            "purpose": desc,
        })
        sha_lines.append(f"{digest}  public/{dst_rel}")

    copied = manifest_files[1:]  # root portal already hashed above
    hashes = _asset_hashes([public_dir / entry["deploy_path"] for entry in copied])
    for entry, digest in zip(copied, hashes, strict=True):
        entry["cf_pages_hash"] = digest

    scan_issues = scan_built_public_dir(public_dir)
    if scan_issues:
        shutil.rmtree(safe_output)
        raise BuildGateError("Built public directory failed post-build audit:\n - " + "\n - ".join(scan_issues))

    audio_count = sum(1 for f in manifest_files if f["deploy_path"].endswith(".mp3"))
    build_manifest = {
        "schema_version": 1,
        "target_domain": "bench.fxjzai.com",
        "target_url": "https://bench.fxjzai.com/tts/",
        "pages_project": BUILDER_MARKER_PROJECT,
        "deploy_root": BUILDER_MARKER_DEPLOY_ROOT,
        "app_subpath": BUILDER_MARKER_SUBPATH,
        "built_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "cases_jsonl_sha256": EXPECTED_CASES_SHA256,
        "active_nonclone_cases": len(nonclone_ids),
        "catalog_models_count": len(model_modes),
        "official_voices_verified_pairs": len(official_voice_pairs),
        "total_files": len(manifest_files),
        "total_bytes": total_bytes,
        "audio_files_count": audio_count,
        "gate_audit": {
            "passed": True,
            "issues": [],
            "checked_rules": [
                "repo_local_whitelist_only",
                "safe_output_boundary_enforced",
                "no_symlinks_or_path_traversal",
                "no_retired_2026_09_16_author_voice_assets_or_hashes",
                "authorized_nonclone_audio_manifests_and_voice_registry_verified",
                "no_hardcoded_domain_root_paths",
                "cases_25_nonclone_and_catalog_voice_semantics_verified",
            ],
        },
        "files": manifest_files,
    }
    (safe_output / "BUILD_MANIFEST.json").write_text(
        json.dumps(build_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (safe_output / "SHA256SUMS.txt").write_text("\n".join(sha_lines) + "\n", encoding="utf-8")
    return build_manifest


def verify_checksums(dist_dir: Path) -> None:
    """Verify every file listed in `dist_dir/SHA256SUMS.txt` matches disk byte-for-byte."""
    sums_path = dist_dir / "SHA256SUMS.txt"
    if not sums_path.is_file() or sums_path.is_symlink():
        raise BuildGateError(f"Missing or symlink checksum file: {sums_path}")
    lines = [l.strip() for l in sums_path.read_text(encoding="utf-8").splitlines() if l.strip()]
    if not lines:
        raise BuildGateError("SHA256SUMS.txt is empty")
    expected_paths: set[str] = set()
    for line in lines:
        parts = line.split("  ", 1)
        if len(parts) != 2:
            raise BuildGateError(f"Malformed checksum line: {line!r}")
        expected_sha, rel = parts
        target = dist_dir / rel
        if not target.is_file() or target.is_symlink():
            raise BuildGateError(f"Checksum target missing or symlink: {rel}")
        actual_sha = sha256_bytes(target.read_bytes())
        if actual_sha != expected_sha:
            raise BuildGateError(f"Checksum mismatch for {rel}: expected {expected_sha}, got {actual_sha}")
        expected_paths.add(rel)

    public_dir = dist_dir / "public"
    actual_paths = {
        "public/" + p.relative_to(public_dir).as_posix()
        for p in public_dir.rglob("*")
        if p.is_file() or p.is_symlink()
    }
    if actual_paths != expected_paths:
        extra = sorted(actual_paths - expected_paths)
        missing = sorted(expected_paths - actual_paths)
        raise BuildGateError(f"Artifact file set drift detected: extra={extra}, missing={missing}")


def verify_dist_artifact(dist_dir: Path) -> dict[str, Any]:
    """Standalone verification of an already-built `dist/` artifact (independent of source repo).

    Re-checks:
      1. Exact SHA256SUMS.txt integrity & zero file-set drift
      2. BUILD_MANIFEST.json marker consistency
      3. Full privacy/extension/root-hardcode scan over `dist/public/`
      4. Full semantic validation of `dist/public/tts/` (`cases.jsonl`, `models.json`, `official-voices.json`)
      5. Full non-clone audio batch, voice ownership, and MP3 SHA256 validation on `dist/public/tts/`
    """
    dist_resolved = dist_dir.resolve()
    if not _is_recognized_previous_dist(dist_resolved):
        raise BuildGateError(f"Artifact directory missing required build_dist markers or structure: {dist_resolved}")

    verify_checksums(dist_resolved)

    public_dir = dist_resolved / "public"
    tts_root = public_dir / "tts"
    if not tts_root.is_dir():
        raise BuildGateError(f"Artifact missing public/tts/ subpath directory: {tts_root}")

    issues = scan_built_public_dir(public_dir)
    issues.extend(validate_repo_hygiene(tts_root))
    model_modes, official_voice_pairs, nonclone_ids, sem_issues = validate_semantics(tts_root)
    issues.extend(sem_issues)

    _extra, audio_issues = collect_authorized_audio_batches(
        tts_root, model_modes, official_voice_pairs, nonclone_ids
    )
    issues.extend(audio_issues)

    if issues:
        raise BuildGateError("Artifact semantic/privacy re-audit failed:\n - " + "\n - ".join(issues))

    return {
        "status": "artifact_verified",
        "dist": str(dist_dir),
        "active_nonclone_cases": len(nonclone_ids),
        "catalog_models_count": len(model_modes),
        "official_voices_verified_pairs": len(official_voice_pairs),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build & audit whitelisted public dist/ for bench.fxjzai.com/tts/")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "dist")
    parser.add_argument("--verify-only", action="store_true", help="Run semantic & privacy gates without writing dist/")
    parser.add_argument("--verify-dist", type=Path, default=None, help="Verify an already-built dist/ artifact (checksums + full privacy & semantic re-audit)")
    args = parser.parse_args(argv)

    try:
        if args.verify_dist is not None:
            res = verify_dist_artifact(args.verify_dist)
            print(json.dumps(res, ensure_ascii=False))
            return 0

        result = build_dist(args.repo_root, args.output, verify_only=args.verify_only)
        print(json.dumps({
            "status": result.get("status", "built"),
            "total_files": result.get("total_files", result.get("whitelisted_inputs")),
            "total_bytes": result.get("total_bytes"),
            "audio_files_count": result.get("audio_files_count"),
            "gate_passed": True,
        }, ensure_ascii=False, indent=2))
        return 0
    except BuildGateError as exc:
        print(f"GATE ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
