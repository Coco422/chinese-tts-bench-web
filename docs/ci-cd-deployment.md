# CI/CD 自动校验与 Cloudflare Pages 部署说明

本仓库通过 GitHub Actions + 纯 Python 标准库白名单构建/校验脚本 + Cloudflare 官方 Pages Direct Upload REST API 实现自动校验与发布，**不新增 npm/Wrangler 运行依赖**，不触碰 DNS / WAF / 重定向配置，也不删除旧部署。

## 1. 流水线结构

- 工作流文件：`.github/workflows/ci-deploy.yml`
  - **PR (`pull_request` -> `main`)**：只读 CI（`permissions: contents: read`，不读取任何生产 Secret），执行 JS 语法检查、离线单元测试、白名单 `dist/` 构建与隐私/语义门禁检查、本地 `--dry-run`，并上传 `fxjzai-bench-tts-dist` 审核产物。
  - **主分支合并 (`push` -> `main`) 与手动触发 (`workflow_dispatch`)**：先跑完整 `verify-and-build` 并上传 artifact；通过后由 `deploy-pages` 下载**同一份已审 artifact**，复核 `SHA256SUMS.txt` 与发布门禁，再调用 `scripts/cf_pages_deploy.py` 部署到既有 Pages 项目 `fxjzai-bench`（正式 URL：`https://bench.fxjzai.com/tts/`）。
  - 所有第三方 GitHub Actions 均固定为 40 位 commit SHA；禁用 `pull_request_target`；PR 允许并发取消，`main` 生产发布串行不中断。

## 2. 脚本职责

- `scripts/build_dist.py`：
  - 仅从公开仓内部读取 `site/`、`benchmarks/v1-mini/`、`data/catalog/`、`LICENSE` 以及 `data/runs/*.json` 显式声明且通过校验的非克隆官方音色音频，输出 `dist/public/index.html`（极简入口 -> `./tts/`）+ `dist/public/tts/**` + `dist/BUILD_MANIFEST.json` + `dist/SHA256SUMS.txt`。
  - **严格输出目录保护**：禁止 `--output` 指向仓库本身（`.`）、仓库祖先目录、源输入目录（`site/`、`data/` 等）、符号链接或任意非空陌生目录；仅允许覆盖识别为本脚本生成的既有 `dist/` 目录。
  - **完整音色与模式语义门禁**：
    - `official_preset` 样本必须满足对应模型在 `data/catalog/models.json` 中为 `official_preset` 且 `(model_slug, voice_id)` 存在于 `data/catalog/official-voices.json`；
    - `reference_free_design` / `reference_free_random` 样本必须与目录能力一致并显式提供整数冻结 `seed`，不得冒充 `official_preset`；
    - 拒绝符号链接、路径逃逸、隐藏文件、`.wav/.toml/.log/.py`、宿主机私有路径、域名根 `/` 硬编码、未声明散落 MP3，以及任何已撤下的 `2026-09-16` 作者音色历史文件或其已知 14 条 MP3 哈希。
  - **独立产物复核（`--verify-dist`）**：不依赖源仓，独立对 `dist/` 重新校验 `SHA256SUMS.txt`、文件集漂移、隐私/根路径扫描、`cases.jsonl` / `models.json` / `official-voices.json` 语义以及 `dist/public/tts/data/runs/*.json` 中全部非克隆标志、`(model_slug, voice_id)` 归属与 MP3 哈希。
- `scripts/cf_pages_deploy.py`：
  - 纯 Python 标准库实现 Cloudflare 官方 Pages Direct Upload REST API 流程：
    1. `GET /client/v4/accounts/{account_id}/pages/projects/{project}/upload-token`（API Token 换短期上传 JWT）
    2. `POST /client/v4/pages/assets/check-missing`（BLAKE3 `base64(bytes) + ext_no_dot` 前 32 位十六进制，仅上传缺失资产）
    3. `POST /client/v4/pages/assets/upload`（分桶上传，遇 401 自动刷新 JWT 并有限重试）
    4. `POST /client/v4/pages/assets/upsert-hashes`
    5. `POST /client/v4/accounts/{account_id}/pages/projects/{project}/deployments`（multipart `manifest` + `branch` + `commit_hash`）
    6. `GET /client/v4/accounts/{account_id}/pages/projects/{project}/deployments/{id}`（持续轮询直至最终 `deploy` 阶段进入 `success`，忽略 `initialize`/`build`/`upload` 等中间阶段的 `success`；任意阶段 `failure`/`canceled` 或轮询超时均返回非零退出码）
  - 严格限定 `https://api.cloudflare.com`，禁止 HTTP 重定向转发 `Authorization`，所有日志与异常对 API Token 与 JWT 脱敏。

## 3. 一次性接通配置（由 Codex / 仓库管理员操作）

1. **在 Cloudflare Dashboard 创建最小权限 API Token**：
   - 权限：**Account → Cloudflare Pages → Edit**（注意：Cloudflare Pages API Token 权限为账号级 `account scope`，请勿授予 DNS、Workers、Zones 或其他产品权限）。
   - Account Resources：仅限定单账号 `6a6d07eb58736c0ebdeb93a524eb43bb`。
2. **在 GitHub 仓库 `Coco422/chinese-tts-bench-web` 配置 Secrets & Variables**：
   - Repository Secret（必填）：`CLOUDFLARE_API_TOKEN` = 上述最小权限 Token。
   - Repository Variables（可选，工作流内置安全默认值）：
     - `CLOUDFLARE_ACCOUNT_ID` = `6a6d07eb58736c0ebdeb93a524eb43bb`
     - `CLOUDFLARE_PAGES_PROJECT` = `fxjzai-bench`
3. **验证与上线**：
   - 将审核后的仓库源码与 `.github/workflows/ci-deploy.yml` 合并至 `main` 后，首个真实 Actions 运行即会完成构建、审计并发布至 `https://bench.fxjzai.com/tts/`。

## 4. 本地唯一验证与打包命令

```bash
cd /Users/ray/Private/proj/chinese-tts-bench-web
node --check site/js/soundwave-webgl.js site/js/data-adapter.js site/js/app.js
python3 -m unittest discover -s tests -v
python3 scripts/build_dist.py --output dist
python3 scripts/build_dist.py --verify-dist dist
python3 scripts/cf_pages_deploy.py --dist-dir dist/public --dry-run
```

> 注：首个真实 GitHub Actions 发布（P0 零音频清理版）已于 `main` (`de10c80`) 跑通并上线至 `https://bench.fxjzai.com/tts/`。当前工作区已接入首批 Kokoro-82M 官方中文预设 39 条 MP3（由 `data/runs/nonclone-kokoro-82m.json` 声明，通过全量非克隆/音色归属/SHA256 门禁）；任何向 `main` 的 push 均会自动触发生产发布，请务必经审查后再合并推送。
