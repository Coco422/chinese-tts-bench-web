#!/usr/bin/env python3
"""Minimal standard-library Cloudflare Pages Direct Upload REST API client.

Implements the official Cloudflare Pages Direct Upload API workflow without npm/Wrangler dependencies:
  1. GET  /client/v4/accounts/{account_id}/pages/projects/{project}/upload-token
  2. POST /client/v4/pages/assets/check-missing
  3. POST /client/v4/pages/assets/upload
  4. POST /client/v4/pages/assets/upsert-hashes
  5. POST /client/v4/accounts/{account_id}/pages/projects/{project}/deployments  (multipart/form-data)
  6. GET  /client/v4/accounts/{account_id}/pages/projects/{project}/deployments/{id}  (poll to terminal status)

Security properties:
  - Reads CLOUDFLARE_API_TOKEN exclusively from environment variables (never CLI arguments).
  - Redacts API token and upload JWT from all stdout/stderr logs and exception messages.
  - Strictly enforces HTTPS to `api.cloudflare.com` and disables HTTP redirects so Authorization
    headers are never forwarded to third-party hosts.
  - Never deletes historical deployments or mutates DNS/WAF/redirect settings.
"""
from __future__ import annotations

import argparse
import base64
from concurrent.futures import ProcessPoolExecutor
import json
import mimetypes
import os
from pathlib import Path
import re
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Callable


API_BASE_URL = "https://api.cloudflare.com/client/v4"
ALLOWED_API_HOST = "api.cloudflare.com"

# Official Cloudflare Pages asset limits (matches cloudflare/workers-sdk constants)
MAX_ASSET_COUNT = 20_000
MAX_ASSET_SIZE_BYTES = 25 * 1024 * 1024  # 25 MiB per file
MAX_BUCKET_BYTES = 38 * 1024 * 1024      # stay safely below 40 MiB encoded payload ceiling
MAX_BUCKET_FILES = 500
CHECK_MISSING_CHUNK_SIZE = 2000

CONTENT_TYPE_MAP = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".jsonl": "application/x-ndjson; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".mp3": "audio/mpeg",
    ".woff2": "font/woff2",
}


# =============================================================================
# Pure Python Standard-Library BLAKE3 (official BLAKE3 specification)
# =============================================================================

_B3_IV = (
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A,
    0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
)
_B3_MSG_PERM = (2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8)
_B3_CHUNK_START = 1 << 0
_B3_CHUNK_END = 1 << 1
_B3_PARENT = 1 << 2
_B3_ROOT = 1 << 3
_B3_MASK32 = 0xFFFFFFFF


def _rotr32(x: int, n: int) -> int:
    return ((x >> n) | ((x << (32 - n)) & _B3_MASK32)) & _B3_MASK32


def _b3_g(state: list[int], a: int, b: int, c: int, d: int, mx: int, my: int) -> None:
    state[a] = (state[a] + state[b] + mx) & _B3_MASK32
    state[d] = _rotr32(state[d] ^ state[a], 16)
    state[c] = (state[c] + state[d]) & _B3_MASK32
    state[b] = _rotr32(state[b] ^ state[c], 12)
    state[a] = (state[a] + state[b] + my) & _B3_MASK32
    state[d] = _rotr32(state[d] ^ state[a], 8)
    state[c] = (state[c] + state[d]) & _B3_MASK32
    state[b] = _rotr32(state[b] ^ state[c], 7)


def _b3_round(state: list[int], m: list[int]) -> None:
    _b3_g(state, 0, 4, 8, 12, m[0], m[1])
    _b3_g(state, 1, 5, 9, 13, m[2], m[3])
    _b3_g(state, 2, 6, 10, 14, m[4], m[5])
    _b3_g(state, 3, 7, 11, 15, m[6], m[7])
    _b3_g(state, 0, 5, 10, 15, m[8], m[9])
    _b3_g(state, 1, 6, 11, 12, m[10], m[11])
    _b3_g(state, 2, 7, 8, 13, m[12], m[13])
    _b3_g(state, 3, 4, 9, 14, m[14], m[15])


def _b3_compress(cv: list[int], block: bytes, counter: int, block_len: int, flags: int) -> list[int]:
    m = list(struct.unpack("<16I", block))
    state = [
        cv[0], cv[1], cv[2], cv[3],
        cv[4], cv[5], cv[6], cv[7],
        _B3_IV[0], _B3_IV[1], _B3_IV[2], _B3_IV[3],
        counter & _B3_MASK32, (counter >> 32) & _B3_MASK32, block_len, flags,
    ]
    for r in range(7):
        _b3_round(state, m)
        if r < 6:
            m = [m[i] for i in _B3_MSG_PERM]
    for i in range(8):
        state[i] ^= state[i + 8]
        state[i + 8] ^= cv[i]
    return state


def blake3_digest(data: bytes, out_len: int = 32) -> bytes:
    """Compute BLAKE3 digest (default 32 bytes) matching the official BLAKE3 reference spec."""
    cv_stack: list[list[int]] = []
    chunk_counter = 0
    pos = 0
    total = len(data)

    def compress_chunk(chunk_bytes: bytes, counter: int) -> tuple[list[int], bytes, int, int]:
        cv = list(_B3_IV)
        if not chunk_bytes:
            return cv, b"\x00" * 64, 0, _B3_CHUNK_START | _B3_CHUNK_END
        n_blocks = (len(chunk_bytes) + 63) // 64
        for bi in range(n_blocks - 1):
            blk = chunk_bytes[bi * 64 : (bi + 1) * 64]
            fl = _B3_CHUNK_START if bi == 0 else 0
            cv = _b3_compress(cv, blk, counter, 64, fl)[:8]
        last_start = (n_blocks - 1) * 64
        last_raw = chunk_bytes[last_start:]
        last_blk = last_raw + b"\x00" * (64 - len(last_raw))
        last_flags = (_B3_CHUNK_START if n_blocks == 1 else 0) | _B3_CHUNK_END
        return cv, last_blk, len(last_raw), last_flags

    def parent_cv(left: list[int], right: list[int]) -> list[int]:
        blk = struct.pack("<16I", *(left + right))
        return _b3_compress(list(_B3_IV), blk, 0, 64, _B3_PARENT)[:8]

    if total <= 1024:
        in_cv, blk, blen, flags = compress_chunk(data, 0)
        root_words = _b3_compress(in_cv, blk, 0, blen, flags | _B3_ROOT)
        return struct.pack("<16I", *root_words)[:out_len]

    while total - pos > 1024:
        chunk = data[pos : pos + 1024]
        in_cv, blk, blen, flags = compress_chunk(chunk, chunk_counter)
        cv = _b3_compress(in_cv, blk, chunk_counter, blen, flags)[:8]
        chunk_counter += 1
        pos += 1024
        # Merge completed subtrees according to trailing zeros of chunk_counter
        total_chunks = chunk_counter
        while total_chunks & 1 == 0:
            cv = parent_cv(cv_stack.pop(), cv)
            total_chunks >>= 1
        cv_stack.append(cv)

    # Final chunk
    last_chunk = data[pos:]
    in_cv, blk, blen, flags = compress_chunk(last_chunk, chunk_counter)
    cv = _b3_compress(in_cv, blk, chunk_counter, blen, flags)[:8]

    while len(cv_stack) > 1:
        cv = parent_cv(cv_stack.pop(), cv)
    root_blk = struct.pack("<16I", *(cv_stack.pop() + cv))
    root_words = _b3_compress(list(_B3_IV), root_blk, 0, 64, _B3_PARENT | _B3_ROOT)
    return struct.pack("<16I", *root_words)[:out_len]


def cf_pages_asset_hash(raw_bytes: bytes, suffix: str) -> str:
    """Exact Cloudflare Pages Direct Upload asset hash: blake3(base64(bytes) + ext_no_dot)[:32]."""
    b64 = base64.b64encode(raw_bytes).decode("ascii")
    ext = suffix[1:] if suffix.startswith(".") else suffix
    return blake3_digest((b64 + ext).encode("utf-8"), 32).hex()[:32]


def _file_hash(path: Path) -> str:
    return cf_pages_asset_hash(path.read_bytes(), path.suffix)


def _asset_hashes(paths: list[Path]) -> list[str]:
    """Preserve manifest order while hashing independent assets on up to four CPUs."""
    workers = min(4, os.cpu_count() or 1)
    if len(paths) < 32 or workers == 1:
        return [_file_hash(path) for path in paths]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(_file_hash, paths))


# =============================================================================
# Secret Masking & Safe HTTPS Transport
# =============================================================================

class DeployError(RuntimeError):
    """Raised on any Cloudflare Pages API, transport, or terminal deployment failure."""


class SecretMasker:
    def __init__(self, secrets: list[str] | None = None) -> None:
        self._secrets: list[str] = []
        for s in secrets or []:
            self.add(s)

    def add(self, secret: str | None) -> None:
        if secret and len(secret) >= 6 and secret not in self._secrets:
            self._secrets.append(secret)

    def mask(self, text: str) -> str:
        out = str(text)
        for sec in self._secrets:
            out = out.replace(sec, "***REDACTED***")
        out = re.sub(r"Bearer\s+[A-Za-z0-9._\-]+", "Bearer ***REDACTED***", out)
        return out


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        raise DeployError(f"HTTP redirect ({code}) blocked to prevent Authorization header forwarding")


def validate_cf_api_url(url: str) -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != ALLOWED_API_HOST:
        raise DeployError(f"Refusing non-official API URL: {parsed.scheme}://{parsed.hostname}")


def guess_content_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in CONTENT_TYPE_MAP:
        return CONTENT_TYPE_MAP[ext]
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed or "application/octet-stream"


def encode_multipart_form(fields: list[tuple[str, str]]) -> tuple[bytes, str]:
    boundary = f"----cfpages{uuid.uuid4().hex}"
    chunks: list[bytes] = []
    for name, value in fields:
        chunks.append(f"--{boundary}\r\n".encode("ascii"))
        chunks.append(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        chunks.append(value.encode("utf-8"))
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("ascii"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def collect_dist_assets(dist_dir: Path) -> list[dict[str, Any]]:
    dist_resolved = dist_dir.resolve()
    if not dist_resolved.is_dir():
        raise DeployError(f"Distribution directory does not exist: {dist_dir}")
    assets: list[dict[str, Any]] = []
    for p in sorted(dist_resolved.rglob("*")):
        if p.is_symlink():
            raise DeployError(f"Symlink forbidden in deploy directory: {p.relative_to(dist_resolved)}")
        if not p.is_file():
            continue
        rel = p.relative_to(dist_resolved).as_posix()
        if any(part.startswith(".") for part in Path(rel).parts):
            raise DeployError(f"Hidden file forbidden in deploy directory: {rel}")
        size = p.stat().st_size
        if size > MAX_ASSET_SIZE_BYTES:
            raise DeployError(f"Asset exceeds Cloudflare Pages 25 MiB per-file limit: {rel} ({size} bytes)")
        assets.append({
            "rel_path": rel,
            "manifest_key": f"/{rel}",
            "size": size,
            "b64_size": 4 * ((size + 2) // 3),
            "content_type": guess_content_type(p),
            "abs_path": p,
        })
    if not assets:
        raise DeployError("Distribution directory contains no deployable files")
    if len(assets) > MAX_ASSET_COUNT:
        raise DeployError(f"Asset count {len(assets)} exceeds Cloudflare Pages limit {MAX_ASSET_COUNT}")
    hashes = _asset_hashes([asset["abs_path"] for asset in assets])
    for asset, digest in zip(assets, hashes, strict=True):
        asset["hash"] = digest
    return assets


def partition_upload_buckets(missing_assets: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """Group missing assets into bounded buckets respecting Cloudflare size and file-count limits."""
    buckets: list[list[dict[str, Any]]] = []
    current: list[dict[str, Any]] = []
    current_bytes = 0
    for asset in sorted(missing_assets, key=lambda x: x["b64_size"], reverse=True):
        item_overhead = asset["b64_size"] + 256
        if current and (len(current) >= MAX_BUCKET_FILES or current_bytes + item_overhead > MAX_BUCKET_BYTES):
            buckets.append(current)
            current = []
            current_bytes = 0
        current.append(asset)
        current_bytes += item_overhead
    if current:
        buckets.append(current)
    return buckets


class CloudflarePagesClient:
    def __init__(
        self,
        account_id: str,
        project_name: str,
        api_token: str,
        *,
        api_base: str = API_BASE_URL,
        timeout_seconds: float = 30.0,
        max_retries: int = 3,
        poll_interval_seconds: float = 3.0,
        poll_timeout_seconds: float = 180.0,
        transport: Callable[[urllib.request.Request, float], tuple[int, bytes]] | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if not account_id or not re.fullmatch(r"[a-f0-9]{32}", account_id):
            raise DeployError("CLOUDFLARE_ACCOUNT_ID must be a 32-char hex Cloudflare account ID")
        if not project_name or not re.fullmatch(r"[a-z0-9][a-z0-9\-]{0,57}", project_name):
            raise DeployError(f"Invalid Cloudflare Pages project name: {project_name!r}")
        if not api_token:
            raise DeployError("CLOUDFLARE_API_TOKEN environment variable is required")

        self.account_id = account_id
        self.project_name = project_name
        self.api_token = api_token
        self.api_base = api_base.rstrip("/")
        validate_cf_api_url(self.api_base)
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.poll_interval_seconds = poll_interval_seconds
        self.poll_timeout_seconds = poll_timeout_seconds
        self.masker = SecretMasker([api_token])
        self._sleep = sleep_fn
        self._opener = urllib.request.build_opener(_NoRedirectHandler())
        self._transport = transport or self._default_transport

    def _default_transport(self, req: urllib.request.Request, timeout: float) -> tuple[int, bytes]:
        validate_cf_api_url(req.full_url)
        try:
            with self._opener.open(req, timeout=timeout) as resp:
                return int(resp.status), resp.read()
        except urllib.error.HTTPError as exc:
            body = exc.read() if hasattr(exc, "read") else b""
            return int(exc.code), body

    def _request_json(
        self,
        method: str,
        path: str,
        *,
        bearer_token: str,
        body: bytes | None = None,
        content_type: str | None = None,
        retry_on_401: bool = False,
        refresh_jwt: Callable[[], str] | None = None,
    ) -> Any:
        url = f"{self.api_base}{path}"
        validate_cf_api_url(url)
        token = bearer_token
        refreshed = False

        for attempt in range(self.max_retries + 1):
            headers = {
                "Authorization": f"Bearer {token}",
                "User-Agent": "chinese-tts-bench-pages-deployer/1.0",
            }
            if content_type:
                headers["Content-Type"] = content_type
            req = urllib.request.Request(url, data=body, headers=headers, method=method)
            try:
                status, raw_body = self._transport(req, self.timeout_seconds)
            except DeployError:
                raise
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                if attempt < self.max_retries:
                    self._sleep(min(8.0, 2.0**attempt))
                    continue
                raise DeployError(self.masker.mask(f"Network error calling {method} {path}: {exc}")) from None

            if status == 401 and retry_on_401 and refresh_jwt is not None and not refreshed:
                token = refresh_jwt()
                self.masker.add(token)
                refreshed = True
                continue

            if status in (429, 500, 502, 503, 504) and attempt < self.max_retries:
                self._sleep(min(8.0, 2.0**attempt))
                continue

            try:
                payload = json.loads(raw_body.decode("utf-8", errors="replace")) if raw_body else {}
            except json.JSONDecodeError:
                payload = {}

            if status >= 400 or payload.get("success") is False:
                errs = payload.get("errors") or []
                err_summary = "; ".join(f"{e.get('code')}: {e.get('message')}" for e in errs if isinstance(e, dict))
                if not err_summary:
                    err_summary = raw_body.decode("utf-8", errors="replace")[:240]
                raise DeployError(self.masker.mask(f"Cloudflare API error HTTP {status} on {method} {path}: {err_summary}"))

            return payload.get("result")

        raise DeployError(f"Exhausted retries on {method} {path}")

    def get_upload_token(self) -> str:
        res = self._request_json(
            "GET",
            f"/accounts/{self.account_id}/pages/projects/{self.project_name}/upload-token",
            bearer_token=self.api_token,
        )
        jwt = res.get("jwt") if isinstance(res, dict) else None
        if not jwt:
            raise DeployError("upload-token response did not include a JWT")
        self.masker.add(jwt)
        return str(jwt)

    def check_missing(self, hashes: list[str], jwt: str) -> tuple[list[str], str]:
        current_jwt = jwt
        missing: list[str] = []

        def refresh() -> str:
            nonlocal current_jwt
            current_jwt = self.get_upload_token()
            return current_jwt

        for i in range(0, len(hashes), CHECK_MISSING_CHUNK_SIZE):
            chunk = hashes[i : i + CHECK_MISSING_CHUNK_SIZE]
            res = self._request_json(
                "POST",
                "/pages/assets/check-missing",
                bearer_token=current_jwt,
                body=json.dumps({"hashes": chunk}).encode("utf-8"),
                content_type="application/json",
                retry_on_401=True,
                refresh_jwt=refresh,
            )
            if not isinstance(res, list):
                raise DeployError("check-missing returned unexpected non-list result")
            missing.extend(str(h) for h in res)
        return missing, current_jwt

    def upload_bucket(self, bucket: list[dict[str, Any]], jwt: str) -> str:
        current_jwt = jwt

        def refresh() -> str:
            nonlocal current_jwt
            current_jwt = self.get_upload_token()
            return current_jwt

        payload = []
        for asset in bucket:
            raw = asset["abs_path"].read_bytes()
            payload.append({
                "key": asset["hash"],
                "value": base64.b64encode(raw).decode("ascii"),
                "metadata": {"contentType": asset["content_type"]},
                "base64": True,
            })

        self._request_json(
            "POST",
            "/pages/assets/upload",
            bearer_token=current_jwt,
            body=json.dumps(payload).encode("utf-8"),
            content_type="application/json",
            retry_on_401=True,
            refresh_jwt=refresh,
        )
        return current_jwt

    def upsert_hashes(self, hashes: list[str], jwt: str) -> str:
        current_jwt = jwt

        def refresh() -> str:
            nonlocal current_jwt
            current_jwt = self.get_upload_token()
            return current_jwt

        for i in range(0, len(hashes), CHECK_MISSING_CHUNK_SIZE):
            chunk = hashes[i : i + CHECK_MISSING_CHUNK_SIZE]
            self._request_json(
                "POST",
                "/pages/assets/upsert-hashes",
                bearer_token=current_jwt,
                body=json.dumps({"hashes": chunk}).encode("utf-8"),
                content_type="application/json",
                retry_on_401=True,
                refresh_jwt=refresh,
            )
        return current_jwt

    def create_deployment(
        self,
        manifest: dict[str, str],
        *,
        branch: str,
        commit_hash: str | None = None,
        commit_message: str | None = None,
    ) -> dict[str, Any]:
        fields: list[tuple[str, str]] = [
            ("manifest", json.dumps(manifest, separators=(",", ":"), sort_keys=True)),
            ("branch", branch),
            ("commit_dirty", "false"),
        ]
        if commit_hash:
            fields.append(("commit_hash", commit_hash))
        if commit_message:
            fields.append(("commit_message", commit_message[:200]))

        body, content_type = encode_multipart_form(fields)
        res = self._request_json(
            "POST",
            f"/accounts/{self.account_id}/pages/projects/{self.project_name}/deployments",
            bearer_token=self.api_token,
            body=body,
            content_type=content_type,
        )
        if not isinstance(res, dict) or not res.get("id"):
            raise DeployError("create_deployment response missing deployment id")
        return res

    def wait_for_deployment(self, deployment_id: str) -> dict[str, Any]:
        deadline = time.monotonic() + self.poll_timeout_seconds
        last_stage: dict[str, Any] = {}
        while True:
            res = self._request_json(
                "GET",
                f"/accounts/{self.account_id}/pages/projects/{self.project_name}/deployments/{deployment_id}",
                bearer_token=self.api_token,
            )
            if not isinstance(res, dict):
                raise DeployError("deployment status response was not a JSON object")
            stage = res.get("latest_stage") or {}
            stages = res.get("stages") if isinstance(res.get("stages"), list) else []
            last_stage = stage

            # Any stage reaching failure/canceled is an immediate terminal failure.
            if stage.get("status") in ("failure", "canceled"):
                raise DeployError(
                    f"Cloudflare Pages deployment {deployment_id} ended in terminal status={stage.get('status')} "
                    f"(stage={stage.get('name')})"
                )
            for st in stages:
                if isinstance(st, dict) and st.get("status") in ("failure", "canceled"):
                    raise DeployError(
                        f"Cloudflare Pages deployment {deployment_id} failed at stage={st.get('name')} "
                        f"(status={st.get('status')})"
                    )

            # Terminal success ONLY when the final `deploy` stage itself has status == "success".
            # Intermediate stages (queued / initialize / clone_repo / build / upload) with status == "success"
            # must continue polling.
            deploy_stage_ok = stage.get("name") == "deploy" and stage.get("status") == "success"
            if deploy_stage_ok and stages:
                deploy_entries = [st for st in stages if isinstance(st, dict) and st.get("name") == "deploy"]
                if deploy_entries and any(st.get("status") != "success" for st in deploy_entries):
                    deploy_stage_ok = False
            if deploy_stage_ok:
                return res

            if time.monotonic() >= deadline:
                raise DeployError(
                    f"Timed out after {self.poll_timeout_seconds}s waiting for deployment {deployment_id} "
                    f"(last_stage={last_stage})"
                )
            self._sleep(self.poll_interval_seconds)

    def deploy_directory(
        self,
        dist_dir: Path,
        *,
        branch: str = "main",
        commit_hash: str | None = None,
        commit_message: str | None = None,
    ) -> dict[str, Any]:
        assets = collect_dist_assets(dist_dir)
        by_hash: dict[str, dict[str, Any]] = {}
        for a in assets:
            by_hash.setdefault(a["hash"], a)
        unique_hashes = list(by_hash.keys())

        jwt = self.get_upload_token()
        missing_hashes, jwt = self.check_missing(unique_hashes, jwt)
        missing_set = set(missing_hashes)
        missing_assets = [by_hash[h] for h in missing_hashes if h in by_hash]

        buckets = partition_upload_buckets(missing_assets)
        for bucket in buckets:
            jwt = self.upload_bucket(bucket, jwt)

        if unique_hashes:
            jwt = self.upsert_hashes(unique_hashes, jwt)

        manifest = {a["manifest_key"]: a["hash"] for a in assets}
        created = self.create_deployment(
            manifest,
            branch=branch,
            commit_hash=commit_hash,
            commit_message=commit_message,
        )
        deployment_id = str(created["id"])
        final = self.wait_for_deployment(deployment_id)
        return {
            "status": "success",
            "project": self.project_name,
            "branch": branch,
            "deployment_id": deployment_id,
            "url": final.get("url") or created.get("url"),
            "latest_stage": final.get("latest_stage"),
            "commit_hash": commit_hash,
            "total_assets": len(assets),
            "unique_hashes": len(unique_hashes),
            "uploaded_missing": len(missing_set),
            "upload_buckets": len(buckets),
        }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Deploy whitelisted static dist/public to Cloudflare Pages via official REST API")
    p.add_argument("--dist-dir", type=Path, required=True, help="Directory containing deploy root (e.g. dist/public)")
    p.add_argument("--account-id", default=os.environ.get("CLOUDFLARE_ACCOUNT_ID", "6a6d07eb58736c0ebdeb93a524eb43bb"))
    p.add_argument("--project-name", default=os.environ.get("CLOUDFLARE_PAGES_PROJECT", "fxjzai-bench"))
    p.add_argument("--branch", default=os.environ.get("CF_PAGES_BRANCH", "main"))
    p.add_argument("--commit-hash", default=os.environ.get("GITHUB_SHA"))
    p.add_argument("--commit-message", default=None)
    p.add_argument("--timeout-seconds", type=float, default=30.0)
    p.add_argument("--poll-timeout-seconds", type=float, default=180.0)
    p.add_argument("--dry-run", action="store_true", help="Compute manifest and bucket plan locally without API calls")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        if args.dry_run:
            assets = collect_dist_assets(args.dist_dir)
            buckets = partition_upload_buckets(assets)
            print(json.dumps({
                "status": "dry_run",
                "project": args.project_name,
                "branch": args.branch,
                "total_assets": len(assets),
                "total_bytes": sum(a["size"] for a in assets),
                "upload_buckets_if_all_missing": len(buckets),
                "manifest": {a["manifest_key"]: a["hash"] for a in assets},
            }, ensure_ascii=False, indent=2))
            return 0

        api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
        client = CloudflarePagesClient(
            account_id=args.account_id,
            project_name=args.project_name,
            api_token=api_token,
            timeout_seconds=args.timeout_seconds,
            poll_timeout_seconds=args.poll_timeout_seconds,
        )
        result = client.deploy_directory(
            args.dist_dir,
            branch=args.branch,
            commit_hash=args.commit_hash,
            commit_message=args.commit_message,
        )
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except DeployError as exc:
        print(f"DEPLOY ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
