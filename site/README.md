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
- **已核实官方预设音色清单**：从 `data/catalog/official-voices.json` 加载（Qwen3-TTS CustomVoice 9 音色、Kokoro-82M 8 普通话音色、CosyVoice-300M-SFT 已核实中文 SFT 音色），支持按语言筛选，实跑完成前统一诚实标注「未生成」。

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
