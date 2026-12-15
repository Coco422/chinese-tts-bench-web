# Chinese TTS Bench 静态展示站（v3 · 无克隆官方音色基础测）

纯原生 HTML / CSS / ES Modules 实现，无新增 npm 构建或运行依赖。静态资源与数据全程采用相对路径，不写死域名根，适配子路径部署（如 `https://bench.fxjzai.com/tts/` 下的 `./data/`、`./benchmarks/`）与仓库本地预览（`/site/` 下的 `../` 相对路径）。

## 目录结构

```text
site/
├── index.html              # 语义化单页入口（4 项导航、跳链、实时播报区与内联 SVG 图标）
├── css/styles.css          # v3 视觉系统（白底留白、近黑字排、精准蓝、玻璃层次与响应式卡片）
└── js/
    ├── soundwave-webgl.js  # 自主流动蓝银光学玻璃声波引擎 + 按模型确定的装饰形态映射
    ├── data-adapter.js     # 集中数据适配层（25 题无克隆基础集、16 项目录、官方音色表；零假分）
    └── app.js              # Hash 路由（探索 / 模型 / 详情 / 试听横评榜 / 评测方法）
```

## 数据接入与诚实边界

- **已撤下历史作者克隆音频**：本站公开目录、数据文件与部署包不包含任何作者个人声音或旧 2026-09-16 历史试听样本。
- **无克隆基础测试集（25 题）**：从 `benchmarks/v1-mini/cases.jsonl` 动态加载 25 条无需参考音的基础题（`clarity` 5、`prosody` 5、`narration` 3、`number` 4、`math` 4、`mixed` 4）；题库中的 4 条 `clone` 题仅作旧方案保留，本轮暂不评分。
- **16 项中文开源语音目录与无克隆能力矩阵**：从 `data/catalog/models.json` 加载（2026-12-15 GitHub API 实查 Stars、最近推送与分列代码/权重/输出许可），明确区分官方预设音色、无参考设计/随机声线、仅克隆（本轮不支持）与工程/接口工具参考（不入模型榜）。
- **已核实官方预设音色清单**：从 `data/catalog/official-voices.json` 加载（共 65 个已核实音色：Qwen3-TTS CustomVoice 9 音色、Kokoro-82M 官方 `VOICES.md` 全部 54 个表格行含 8 普通话与 46 其他语言、CosyVoice-300M-SFT 2 已核实中文 SFT 音色），支持按语言筛选。
- **首批无克隆官方音色实跑样本（Kokoro-82M · CPU 部分实测）**：从 `data/runs/nonclone-kokoro-82m.json` 加载 39 条公开 MP3（默认中文音色 `zf_xiaoxiao` 覆盖全部 25 题基础集 + 8 个官方中文预设在 `clarity-01`、`prosody-01` 同题对听），全站使用单个 `<audio>` 实例互斥播放。横评榜显式区分硬件条件筛选（`全部硬件条件（分列展示 · 不混排）` / `RTX 3090 24GB` / `CPU 8 线程`），CPU 配置不归入 RTX 3090 条件；本批为 CPU 单 seed `20261215` 实跑，**尚未经过双 ASR 与人工盲听评分**，保持 `partial`（不排名），单维海报按钮维持禁用（`< 3` 同条件有效配置）。
- **默认 pipeline 截断诚实披露**：本次默认中文前端分块在长段上超过 510 音素，发生输入截断（核查 `kokoro==0.9.4` `kokoro/pipeline.py` L385–432：存在基于 ASCII `[.!?]` 与约 400 字符的非英语分块逻辑，但本题中文标点未触发有效切分，L427–429 执行 `ps = ps[:510]`）：`narration-02`（`764→510`，丢 254 音素字符）与 `narration-03` 第 2/4 段（`598→510`、`569→510`）；本站保留原始默认 pipeline 音频并在逐题复核位与 RTF 数值旁醒目标注，不将 25 文件生成等同于 25 题质量通过。

## 蓝银光学玻璃声波视觉（`soundwave-webgl.js`）

- **无指针/触摸扰动，纯自主流动**：已移除全部声波 `pointermove/leave/cancel` 监听、局部鼠标扰动、视差与光照跟随，画布设置 `pointer-events: none`。
- **实体几何与双 Pass 深度合成**：首页 3 条闭合双凸透镜截面 3D 玻璃体（内页轻量 `accent` 模式 2 条）+ 10 条有序平行银蓝轮廓细丝 + 底部实时焦散层，逐体清零深度缓冲。
- **按模型区分的固定装饰形态**：为目录全部 16 个项目生成稳定且各具差异的蓝银光学玻璃轮廓；纯属装饰，不映射评分、音质或能力，也不是模型真实音频输出。

## 本地预览

```bash
cd /Users/ray/Private/proj/chinese-tts-bench-web
python3 -m http.server 8765 --bind 127.0.0.1
# 访问 http://127.0.0.1:8765/site/
```
