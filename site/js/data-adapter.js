/**
 * Data Adaptation Layer for Chinese TTS Bench (Non-Clone Foundation Suite · Multi-Batch Edition)
 *
 * Single source of truth for:
 *  - Loading the frozen public v1-mini prompt bank (`benchmarks/v1-mini/cases.jsonl`)
 *  - Loading the audited catalog (`data/catalog/models.json`)
 *  - Loading the official preset voice directory (`data/catalog/official-voices.json`, 78 verified voices)
 *  - Loading all authorized non-clone public run manifests (`data/runs/nonclone-*.json`, 8 playable batches:
 *    7 RTX 3090 GPU configs + 1 preserved Kokoro-82M CPU batch)
 *  - Enforcing strict separation across:
 *      * 7 GPU configs (not 7 independent model families; Qwen3 has 0.6B/1.7B, Kokoro has CPU+GPU2)
 *      * 3 non-clone voice modes (`official_preset` | `reference_free_design` | `reference_free_random`)
 *      * Hardware conditions (`rtx3090-gpu-nonclone` vs `cpu-x86-8t-official-preset-nonstream`)
 *      * Generated file counts (e.g. 25/25) vs quality evaluation (unscored; zero composite score / ranking)
 *      * Model Judge 5-case diagnostic findings vs ASR / human blind listening
 *      * Quarantined (MOSS-TTS Local v1.5 runner stereo-flatten bug), Held (OmniVoice codec license),
 *        Preserved CPU timeout (CosyVoice CPU 23/25 + 2 timeouts), and Pending/Blocked candidates
 */

export const V1_MINI_CASES_SHA256 =
  '59b49e5b8262d6b2f097026e5629835dc6b6283b742fdace62db98e894330421';

export const MIN_POSTER_CONFIGS = 3;

export const CATEGORIES = Object.freeze([
  { id: 'clarity', label: '清晰度与多音字', shortLabel: '清晰度', expectedCount: 5, activeNonClone: true },
  { id: 'prosody', label: '断句、停顿与情绪', shortLabel: '断句情绪', expectedCount: 5, activeNonClone: true },
  { id: 'narration', label: '短/中/长口播', shortLabel: '长短口播', expectedCount: 3, activeNonClone: true },
  { id: 'number', label: '日期、金额与编号', shortLabel: '数字规范', expectedCount: 4, activeNonClone: true },
  { id: 'math', label: '公式与数学符号', shortLabel: '数学公式', expectedCount: 4, activeNonClone: true },
  { id: 'mixed', label: '中英混合与缩写', shortLabel: '中英混合', expectedCount: 4, activeNonClone: true },
  { id: 'clone', label: '声音克隆（旧方案暂不评分）', shortLabel: '旧克隆组', expectedCount: 4, activeNonClone: false },
]);

export const ACTIVE_NON_CLONE_CATEGORIES = Object.freeze(
  CATEGORIES.filter((c) => c.activeNonClone)
);

export const HOME_SCENES = Object.freeze([
  {
    id: 'clarity-narration',
    label: '清晰度与长短口播',
    categories: ['clarity', 'narration'],
    defaultCaseId: 'clarity-01',
    description: '多音字、日常播报与长段落连续朗读（长文重点核查截断与漏句）。',
  },
  {
    id: 'prosody',
    label: '断句与情绪',
    categories: ['prosody'],
    defaultCaseId: 'prosody-01',
    description: '省略号停顿、转折语气、问句与情绪节奏控制。',
  },
  {
    id: 'number-math',
    label: '数字与数学公式',
    categories: ['number', 'math'],
    defaultCaseId: 'math-01',
    description: '日期、金额、千分位、上标平方、负号与顺序敏感数学符号。',
  },
  {
    id: 'mixed',
    label: '中英混合',
    categories: ['mixed'],
    defaultCaseId: 'mixed-01',
    description: '中文语境中嵌入 Python / TypeScript / API / GitHub Pages 等常见英文词。',
  },
]);

export const SUITE_VERSIONS = Object.freeze([
  {
    id: 'v1-mini-nonclone-25',
    label: 'v1-mini 无克隆基础集（25 题）',
    casesCount: 25,
    sha256: V1_MINI_CASES_SHA256,
  },
]);

export function formatStars(stars) {
  if (typeof stars !== 'number' || !Number.isFinite(stars)) return '—';
  if (stars >= 1000) return `${(stars / 1000).toFixed(1)}k`;
  return String(stars);
}

export function resolveAssetUrl(relOrUrl) {
  if (!relOrUrl) return '';
  if (/^https?:\/\//i.test(relOrUrl)) return relOrUrl;
  return new URL(relOrUrl, window.location.href).href;
}

export const VOICE_MODE_META = Object.freeze({
  official_preset: {
    id: 'official_preset',
    label: '官方预设音色',
    shortLabel: '官方预设',
    note: '使用官方发布的固定命名预设 speaker，reference_audio=null。',
  },
  reference_free_design: {
    id: 'reference_free_design',
    label: '无参考音色设计',
    shortLabel: '无参考设计',
    note: '纯文本音色描述 + 冻结 seed=20261215 生成，无固定官方命名 speaker。',
  },
  reference_free_random: {
    id: 'reference_free_random',
    label: '无参考随机声线',
    shortLabel: '无参考随机',
    note: '原生无参考纯文本生成 + 冻结 seed=20261215，无固定官方命名 speaker。',
  },
});

export const VOICE_MODE_FILTERS = Object.freeze([
  { id: 'all', label: '全部无克隆模式（分列标注）' },
  { id: 'official_preset', label: '仅官方预设音色 (official_preset)' },
  { id: 'reference_free_design', label: '仅无参考音色设计 (reference_free_design)' },
  { id: 'reference_free_random', label: '仅无参考随机声线 (reference_free_random)' },
]);

export const BENCHMARK_VIEWS = Object.freeze({
  objective: {
    id: 'objective',
    label: '读字准确',
    sourceTag: '自动转写（待运行：SenseVoice / Qwen3-ASR 对照，Whisper 备选）',
    metrics: [
      { id: 'han_cer', label: '中文 CER（待运行：SenseVoice / Qwen3-ASR）', unit: '%', lowerBetter: true, note: '待运行：SenseVoice / Qwen3-ASR 对照，Whisper 备选；后续使用原始 WAV 评分，不以文件生成代替读对。' },
      { id: 'en_wer', label: '英文 WER（待运行：Qwen3-ASR / Whisper 备选）', unit: '%', lowerBetter: true, note: '仅在中英混合英文词分母上计算；尚未执行。' },
      { id: 'slot_acc', label: '数字/数学槽位准确率（待运行）', unit: '%', lowerBetter: false, note: '当前仅有 gemini-4-neon 5 条 AI 抽检作诊断参考，尚未执行自动评分。' },
    ],
  },
  subjective: {
    id: 'subjective',
    label: '听感与完整度',
    sourceTag: '人工盲听（未开展）',
    metrics: [
      { id: 'naturalness', label: '自然度与韵律（人工盲听 · 未开展）', unit: '', lowerBetter: false, note: '正式人工盲听当前未开展；具名 A/B 试听与 AI 抽检均不算人工盲听，不虚构 MOS。' },
      { id: 'completeness', label: '长短口播完整性（待复核）', unit: '%', lowerBetter: false, note: '长文生成成功不等于读对；须经后续转写与人工复核确认无漏句或截断。' },
      { id: 'voice_stability', label: '声线稳定性（未开展）', unit: '', lowerBetter: false, note: '按官方命名音色与无参考设计/随机模式分别评估。' },
    ],
  },
  resources: {
    id: 'resources',
    label: '速度与显存',
    sourceTag: '实机运行记录（单 seed 部分实测）',
    metrics: [
      { id: 'rtf_median', label: '中位 Clean RTF（越低越快）', unit: '×', lowerBetter: true, note: '7 个 RTX 3090 配置与 Kokoro CPU 分列展示、绝不跨硬件混排；MOSS 缺陷批不入资源对比。' },
      { id: 'peak_vram_gb', label: 'PyTorch 峰值显存分配', unit: ' GB', lowerBetter: true, note: '仅记录 RTX 3090 CUDA 批次的 PyTorch max_memory_allocated；CPU 批次不占显存。' },
      { id: 'ttfa_median', label: '首包延迟 TTFA', unit: ' ms', lowerBetter: true, note: '当前 8 批均为非流式离线批处理（non-streaming），均标「不支持」。' },
    ],
  },
});

export const PROTOCOL_CONDITIONS = Object.freeze([
  {
    id: 'all',
    label: '全部硬件与批次（RTX 3090 + CPU · 分列不混排）',
    hardware: '分列展示（严禁跨硬件混排）',
    mode: '无克隆基础测（reference_audio=null · 单 seed 20261215）',
  },
  {
    id: 'rtx3090-gpu-nonclone',
    label: 'RTX 3090 24GB（GPU0 / GPU2 / GPU3 · 7 配置可听）',
    hardware: '单卡 RTX 3090 24GB（无外部进程争抢）',
    mode: '无克隆单 seed 20261215 · 7 个可听配置 + 隔离/暂缓/待测记录',
  },
  {
    id: 'cpu-x86-8t-official-preset-nonstream',
    label: 'CPU（32核 x86_64 · 8 线程 · Kokoro 可听 / CosyVoice 保留超时）',
    hardware: 'CPU 32-core x86_64（限 8 线程，CUDA 禁用）',
    mode: '官方预设音色 · 单 seed 20261215 部分实测',
  },
]);

export const STATUS_META = Object.freeze({
  partial: {
    label: '部分实测（未评分）',
    tone: 'partial',
    description: '已完成无克隆单 seed 20261215 实跑与音频核验，尚未执行双 ASR 与人工盲听评分，不参与排名。',
  },
  partial_timeout: {
    label: 'CPU 部分超时',
    tone: 'warn',
    description: 'CPU 8 线程实跑 23/25 成功 + 2 篇长文超时（narration-02 600s、narration-03 2400s），记录保留不覆盖。',
  },
  quarantined: {
    label: 'Runner 缺陷隔离',
    tone: 'danger',
    description: '因 runner 双声道张量 reshape(-1) 缺陷导致音频 2× 拼接重复与 RTF 人为减半，已隔离不公开音频、不计排名（非模型自身重复生成）。',
  },
  held_license: {
    label: '许可复核暂缓',
    tone: 'warn',
    description: '已完成私有生成，但内置 codec 使用社区许可条款，公开音频暂缓至条款审核完成。',
  },
  not_run: {
    label: '待测',
    tone: 'neutral',
    description: '权重/配置已核验或登记，尚未启动本轮实跑。',
  },
  blocked: {
    label: '环境 / 门禁阻断',
    tone: 'warn',
    description: '因隔离环境安装超时、共享 codec 缓存版本不匹配或 HF 访问门禁尚未运行。',
  },
  unsupported: {
    label: '不支持',
    tone: 'neutral',
    description: '官方接口仅支持克隆参考模式，本轮无克隆基础测明确不适用。',
  },
});

export const PUBLIC_NONCLONE_MANIFESTS = Object.freeze([
  'data/runs/nonclone-qwen3-0.6b-gpu0.json',
  'data/runs/nonclone-qwen3-1.7b-gpu0.json',
  'data/runs/nonclone-cosyvoice-300m-sft-gpu2.json',
  'data/runs/nonclone-kokoro-82m-gpu2.json',
  'data/runs/nonclone-libra-tts-0.3b-gpu2.json',
  'data/runs/nonclone-voxcpm2-voicedesign-gpu3.json',
  'data/runs/nonclone-vibevoice-1.5b-native-gpu3.json',
  'data/runs/nonclone-kokoro-82m.json',
]);

/* Attached cleanly in memory for untouched live CPU manifest data/runs/nonclone-kokoro-82m.json */
const KOKORO_CPU_JUDGE_AUDIT = Object.freeze({
  auditor_type: 'model',
  auditor_model_id: 'gemini-4-neon',
  auditor_provider_revision: null,
  audited_date: '2026-12-16',
  audited_at_precise: null,
  summary_label: 'AI 抽检 · gemini-4-neon · 5 条 · 2026-12-16',
  boundary_disclaimer:
    '由 AI 模型（gemini-4-neon）对本批次 5 条样本直接听审得出，仅作缺陷诊断参考，不可外推至全 25 题，不代表 ASR 评分或人工盲听结论。',
  scope_note: '抽检对象：Kokoro-82M (CPU 8 线程) 默认声线 zf_xiaoxiao，共 5 条同批样本。',
  sampled_count: 5,
  total_base_cases: 25,
  items: [
    {
      case_id: 'number-01',
      category: 'number',
      frozen_source_paragraphs: 1,
      mp3_sha256_prefix: '2dd6c132d7d4',
      transcript_scope: 'full_verbatim',
      blind_heard_transcript: '本次活动的截止日期是2026年3月15日，报名费用为人民币一二百八十元整。',
      observations: ['日期读法基本正确（2026年3月15日）。', '金额 1,280 元整错读为“一二百八十元整”（漏位值“千”）。'],
      severity: 'slot_error_detected',
    },
    {
      case_id: 'math-01',
      category: 'math',
      frozen_source_paragraphs: 1,
      mp3_sha256_prefix: '6e6a1e9297b2',
      transcript_scope: 'full_verbatim',
      blind_heard_transcript: '哈二三零求的值。',
      observations: ['数学符号与拉丁变量（x²、+、-、=、x）严重漏读/错读，证实 misaki[zh] 默认 lang_code="z" 未处理拉丁与数学符号。'],
      severity: 'severe_unintelligible_formula',
    },
    {
      case_id: 'mixed-01',
      category: 'mixed',
      frozen_source_paragraphs: 1,
      mp3_sha256_prefix: 'fe73a33aae8c',
      transcript_scope: 'full_verbatim',
      blind_heard_transcript: '这个项目用到了雨通和具备，爱文当托管在以度八上。',
      observations: ['全部英文词（Python、TypeScript、API、GitHub Pages）在 lang_code="z" 下严重乱读崩坏。'],
      severity: 'severe_english_failure',
    },
    {
      case_id: 'narration-01',
      category: 'narration',
      frozen_source_paragraphs: 2,
      mp3_sha256_prefix: '6ca4f944c6bb',
      transcript_scope: 'full_verbatim',
      blind_heard_transcript:
        '那天下午，他从最后一个会议室走出来，窗外的光线已经变成了橙黄色。他在走廊里站了一会儿，不确定下一步该去哪里。两年前他换了这份工作，觉得会更有意思。大部分时候确实是。但今天这种会开完，他有点不想动。他想起来公司楼下有家面馆，之前路过几次，一直没进去。今天刚好没有什么要赶的事。他按了电梯，决定先去吃碗面，别的回头再说。面馆不大，靠窗有几张空桌，他随便找了一张坐下来，把手机翻了个面放在桌上等面上来。',
      observations: ['冻结原文 2 段完整读完，未触发 510 音素截断。'],
      severity: 'complete_no_truncation',
    },
    {
      case_id: 'narration-02',
      category: 'narration',
      frozen_source_paragraphs: 1,
      mp3_sha256_prefix: '30bf7bfcfd66',
      transcript_scope: 'full_verbatim',
      blind_heard_transcript:
        '合成技术最早出现在上世纪五六十年代，当时的系统基于规则拼接录音片段，听起来机械而不连贯。进入九十年代，统计方法开始被引入，系统可以根据大量语料自动学习语音的分布规律，合成质量逐步提升。近年来，随着深度学习模型参数规模的快速增长和训练数据的积累，主流系[截断]',
      observations: ['单段 189 字尾部在“主流系”处硬截断（764→510 音素），句首“语音”两字被吞。'],
      severity: 'confirmed_hard_truncation',
    },
  ],
});

/**
 * Full configuration registry (7 GPU playable configs + 2 CPU configs + Quarantined / Held / Pending).
 * Explicitly structured so hardware & voice_mode filtering works cleanly and no fake scores exist.
 */
export const LEADERBOARD_CONFIGS = Object.freeze([
  {
    id: 'qwen3-tts-0.6b-customvoice-gpu0',
    modelSlug: 'qwen3-tts',
    name: 'Qwen3-TTS 0.6B CustomVoice',
    monogram: 'Q',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'Vivian',
    voiceCountNote: '5 / 9 官方音色已测（中文 5 个）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU0)',
    status: 'partial',
    generatedLabel: '25/25 基础 + 10/10 音色',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：公式错读 x²；口播开头漏 6 字',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'qwen3-tts-1.7b-customvoice-gpu0',
    modelSlug: 'qwen3-tts',
    name: 'Qwen3-TTS 1.7B CustomVoice',
    monogram: 'Q',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'Vivian',
    voiceCountNote: '5 / 9 官方音色已测（中文 5 个）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU0)',
    status: 'partial',
    generatedLabel: '25/25 基础 + 10/10 音色',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：口播完整；公式仍错读 x²',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'cosyvoice-300m-sft-gpu2',
    modelSlug: 'cosyvoice',
    name: 'CosyVoice-300M-SFT (GPU2)',
    monogram: 'C',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: '中文女',
    voiceCountNote: '3 / 7 官方音色已测（粤语女单标 yue）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU2)',
    status: 'partial',
    generatedLabel: '25/25 基础 + 6/6 音色',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：公式漏平方/负号；英文词错读',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'kokoro-82m-gpu2',
    modelSlug: 'kokoro',
    name: 'Kokoro-82M (GPU2)',
    monogram: 'K',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'zf_xiaoxiao',
    voiceCountNote: '8 / 54 官方音色已测（中文 8 个）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU2)',
    status: 'partial',
    generatedLabel: '25/25 基础 + 16/16 音色',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：长口播 510 音素硬截断；公式/英文失效',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'libra-tts-0.3b-gpu2',
    modelSlug: 'libra-tts',
    name: 'Libra-TTS 0.3B',
    monogram: 'L',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'aliya',
    voiceCountNote: '8 / 8 官方音色全部已测',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU2)',
    status: 'partial',
    generatedLabel: '25/25 基础 + 16/16 音色',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：纯中文清晰快；公式/中英路由失效',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'voxcpm2-voicedesign-gpu3',
    modelSlug: 'voxcpm2',
    name: 'VoxCPM2 (VoiceDesign)',
    monogram: 'V',
    licenseShort: 'Apache-2.0',
    voiceMode: 'reference_free_design',
    defaultVoice: 'design-zh-female-neutral',
    voiceCountNote: '无固定官方音色（文本描述 + 冻结 seed）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU3)',
    status: 'partial',
    generatedLabel: '25/25 基础（无参考设计）',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：5/5 完整准确（读对 x²）；句间轻微漂移',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'vibevoice-1.5b-native-gpu3',
    modelSlug: 'vibevoice',
    name: 'VibeVoice-1.5B (HF 转换版 · Native)',
    monogram: 'V',
    licenseShort: 'MIT (HF 转换版)',
    voiceMode: 'reference_free_random',
    defaultVoice: 'random-zh-seed20261215',
    voiceCountNote: '无固定官方音色（随机声线 + 冻结 seed）',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU3)',
    status: 'partial',
    generatedLabel: '25/25 基础（HF 转换版）',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：4 条短句伴钢琴配乐幻觉；数字/公式错读',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'kokoro-82m-cpu',
    modelSlug: 'kokoro',
    name: 'Kokoro-82M (CPU 8 线程)',
    monogram: 'K',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'zf_xiaoxiao',
    voiceCountNote: '8 / 54 官方音色已测（39 MP3）',
    device: 'cpu',
    conditionId: 'cpu-x86-8t-official-preset-nonstream',
    conditionLabel: 'CPU 8 线程',
    status: 'partial',
    generatedLabel: '25/25 基础 + 16/16 音色（39 MP3）',
    judgeShortAlert: 'AI 抽检 (gemini-4-neon)：长口播 510 音素硬截断；RTF 受截断影响',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'cosyvoice-300m-sft-cpu',
    modelSlug: 'cosyvoice',
    name: 'CosyVoice-300M-SFT (CPU 8 线程)',
    monogram: 'C',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: '中文女',
    voiceCountNote: 'CPU 批次记录',
    device: 'cpu',
    conditionId: 'cpu-x86-8t-official-preset-nonstream',
    conditionLabel: 'CPU 8 线程',
    status: 'partial_timeout',
    generatedLabel: '23/25 · 2 项超时',
    judgeShortAlert: '23/25 · 2 项超时（长口播超时）',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'moss-tts-local-v1.5-native-gpu2',
    modelSlug: 'moss-tts',
    name: 'MOSS-TTS Local v1.5 (Native · 隔离)',
    monogram: 'M',
    licenseShort: 'Apache-2.0',
    voiceMode: 'reference_free_random',
    defaultVoice: 'random-zh-seed20261215',
    voiceCountNote: 'runner 双声道拼接缺陷隔离 · 零公开音频',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU2 隔离)',
    status: 'quarantined',
    generatedLabel: '25/25 已生成（缺陷隔离 · 另留 GPU3 smoke rc=1）',
    judgeShortAlert: 'Runner (2,N) 双声道 reshape(-1) 缺陷（非模型重复）；不公开音频与 RTF',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'omnivoice-voicedesign-gpu2',
    modelSlug: 'omnivoice',
    name: 'OmniVoice (VoiceDesign · 暂缓)',
    monogram: 'O',
    licenseShort: 'Apache-2.0 + Boson 社区 Codec',
    voiceMode: 'reference_free_design',
    defaultVoice: 'design-zh-female-neutral',
    voiceCountNote: '内置 Codec 社区条款待核 · 零公开音频',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB (GPU2 暂缓)',
    status: 'held_license',
    generatedLabel: '25/25 + 4/4 已生成（音频暂缓公开）',
    judgeShortAlert: '内置 bosonai/higgs-audio-v2-tokenizer 社区许可待核，暂缓音频公开',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'm5-tts-50m-customvoice',
    modelSlug: 'm5-tts',
    name: 'M5-TTS 50M CustomVoice',
    monogram: 'M',
    licenseShort: 'Apache-2.0',
    voiceMode: 'official_preset',
    defaultVoice: 'speaker_id=1（待测）',
    voiceCountNote: '权重 6/6 + Codec 3/3 已校验，尚未执行',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB（待测）',
    status: 'not_run',
    generatedLabel: '未运行（夜间 VPN 断连）',
    judgeShortAlert: '权重与导入已就绪，待下一轮授权实跑',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'ming-3.0-tts-0.5b',
    modelSlug: 'ming-3.0-tts',
    name: 'Ming-3.0-tts 0.5B',
    monogram: 'M',
    licenseShort: 'MIT',
    voiceMode: 'official_preset',
    defaultVoice: '灵小柔（待测）',
    voiceCountNote: '权重 9/9 已校验，隔离环境未就绪',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB（阻断）',
    status: 'blocked',
    generatedLabel: '未运行（PyTorch cu124 安装超时）',
    judgeShortAlert: '隔离 venv 安装超时，尚未执行实跑',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
  {
    id: 'moss-voicegenerator',
    modelSlug: 'moss-tts',
    name: 'MOSS-VoiceGenerator',
    monogram: 'M',
    licenseShort: 'Apache-2.0',
    voiceMode: 'reference_free_design',
    defaultVoice: 'design-zh-female-neutral（阻断）',
    voiceCountNote: '模型权重 15/15 匹配，共享 Codec 1/7 不匹配',
    device: 'cuda:0',
    conditionId: 'rtx3090-gpu-nonclone',
    conditionLabel: 'RTX 3090 24GB（门禁阻断）',
    status: 'blocked',
    generatedLabel: '未运行（共享 Codec 缓存版本不匹配）',
    judgeShortAlert: '严格门禁拒用旧缓存 Codec（1/7 vs 3cd226ba），未绕过',
    metrics: { objective: {}, subjective: {}, resources: {} },
  },
]);

function buildRelativeCandidates(relPath) {
  return [`./${relPath}`, `../${relPath}`];
}

async function fetchJsonWithFallback(relPath) {
  let lastErr = null;
  for (const url of buildRelativeCandidates(relPath)) {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) {
        lastErr = new Error(`HTTP ${resp.status} for ${url}`);
        continue;
      }
      const data = await resp.json();
      return { data, sourceUrl: url, basePrefix: url.startsWith('../') ? '../' : './' };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to fetch ${relPath}`);
}

export async function loadPromptBank() {
  let lastErr = null;
  for (const url of buildRelativeCandidates('benchmarks/v1-mini/cases.jsonl')) {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) {
        lastErr = new Error(`HTTP ${resp.status} for ${url}`);
        continue;
      }
      const text = await resp.text();
      const cases = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      return { cases, sourceUrl: url, loaded: true, error: null };
    } catch (err) {
      lastErr = err;
    }
  }
  return {
    cases: [],
    sourceUrl: null,
    loaded: false,
    error: lastErr ? lastErr.message : 'Unable to load cases.jsonl',
  };
}

export async function loadCatalog() {
  try {
    const { data, sourceUrl } = await fetchJsonWithFallback('data/catalog/models.json');
    return { ...data, loaded: true, sourceUrl, error: null };
  } catch (err) {
    return { models: [], loaded: false, sourceUrl: null, error: err.message };
  }
}

export async function loadOfficialVoices() {
  try {
    const { data, sourceUrl } = await fetchJsonWithFallback('data/catalog/official-voices.json');
    return { ...data, loaded: true, sourceUrl, error: null };
  } catch (err) {
    return { voices: [], loaded: false, sourceUrl: null, error: err.message };
  }
}

export async function loadNonCloneRuns() {
  const batches = [];
  const batchByConfigId = new Map();
  const batchesByModelSlug = new Map();
  const samples = [];
  const byConfigVoiceCase = new Map();
  const byConfigDefaultCase = new Map();
  const byModelVoiceCase = new Map();
  const voicesByConfigId = new Map();
  const errors = [];

  for (const relPath of PUBLIC_NONCLONE_MANIFESTS) {
    try {
      const { data, sourceUrl, basePrefix } = await fetchJsonWithFallback(relPath);
      if (!data || data.non_clone_verified !== true || data.reference_audio !== null || data.clone_mode !== false) {
        errors.push(`Rejected non-compliant manifest: ${relPath}`);
        continue;
      }
      const configId =
        data.config_id ||
        (data.model_slug === 'kokoro' && data.device === 'cpu' ? 'kokoro-82m-cpu' : data.batch_id);
      const conditionId =
        data.condition_id ||
        (data.device === 'cpu' ? 'cpu-x86-8t-official-preset-nonstream' : 'rtx3090-gpu-nonclone');
      const voiceMode = data.voice_mode || 'official_preset';
      const defaultVoice =
        data.default_voice ||
        (Array.isArray(data.samples) && data.samples[0] ? data.samples[0].voice_id : '');
      const judgeAudit =
        data.model_judge_audit || (configId === 'kokoro-82m-cpu' ? KOKORO_CPU_JUDGE_AUDIT : null);

      const normalizedSamples = (data.samples || []).map((s) => {
        const cleanRel = String(s.mp3_rel_path || '').replace(/^\.?\//, '');
        const norm = {
          ...s,
          config_id: configId,
          batch_id: data.batch_id,
          condition_id: conditionId,
          voice_mode: s.voice_mode || voiceMode,
          mp3_rel_path: `${basePrefix}${cleanRel}`,
          source_rel_path: cleanRel,
        };
        samples.push(norm);
        byConfigVoiceCase.set(`${configId}|${norm.voice_id}|${norm.case_id}`, norm);
        if (!byModelVoiceCase.has(`${norm.model_slug}|${norm.voice_id}|${norm.case_id}`)) {
          byModelVoiceCase.set(`${norm.model_slug}|${norm.voice_id}|${norm.case_id}`, norm);
        }
        if (norm.suite_role === 'base25_default_voice') {
          byConfigDefaultCase.set(`${configId}|${norm.case_id}`, norm);
        }
        if (!voicesByConfigId.has(configId)) {
          voicesByConfigId.set(configId, new Set());
        }
        voicesByConfigId.get(configId).add(norm.voice_id);
        return norm;
      });

      const batchObj = {
        ...data,
        config_id: configId,
        condition_id: conditionId,
        voice_mode: voiceMode,
        default_voice: defaultVoice,
        model_judge_audit: judgeAudit,
        samples: normalizedSamples,
        sourceUrl,
      };
      batches.push(batchObj);
      batchByConfigId.set(configId, batchObj);
      if (!batchesByModelSlug.has(batchObj.model_slug)) {
        batchesByModelSlug.set(batchObj.model_slug, []);
      }
      batchesByModelSlug.get(batchObj.model_slug).push(batchObj);
    } catch (err) {
      errors.push(`${relPath}: ${err.message}`);
    }
  }

  return {
    loaded: batches.length > 0,
    batches,
    batchByConfigId,
    batchesByModelSlug,
    samples,
    byConfigVoiceCase,
    byConfigDefaultCase,
    byModelVoiceCase,
    voicesByConfigId,
    errors,
  };
}

export async function loadPublishedRunSnapshot(runsData) {
  const configs = LEADERBOARD_CONFIGS.map((baseCfg) => {
    const batch = runsData && runsData.batchByConfigId ? runsData.batchByConfigId.get(baseCfg.id) : null;
    if (!batch) {
      return {
        ...baseCfg,
        hasAudio: false,
        playableSampleCount: 0,
        batch: null,
        metrics: {
          objective: { ...(baseCfg.metrics.objective || {}) },
          subjective: { ...(baseCfg.metrics.subjective || {}) },
          resources: { ...(baseCfg.metrics.resources || {}) },
        },
      };
    }

    const rtfVal =
      batch.summary && batch.summary.base25_rtf_median !== undefined
        ? batch.summary.base25_rtf_median
        : batch.summary && batch.summary.base25_rtf_median_cpu !== undefined
          ? batch.summary.base25_rtf_median_cpu
          : null;
    const peakVramGb =
      batch.device === 'cpu'
        ? null
        : batch.summary && batch.summary.peak_allocated_gb !== undefined
          ? batch.summary.peak_allocated_gb
          : null;

    return {
      ...baseCfg,
      hasAudio: true,
      playableSampleCount: batch.samples.length,
      logicalBatchSamples:
        (batch.summary && batch.summary.logical_batch_samples) ||
        ((batch.summary && batch.summary.base25_completed) || 0) +
          ((batch.summary && (batch.summary.voice_matrix_completed || batch.summary.zh8voices_completed)) || 0),
      conditionId: batch.condition_id,
      device: batch.device,
      hardwareLabel: batch.hardware_label,
      batch,
      batchId: batch.batch_id,
      seed: batch.seed,
      scoringNote: batch.scoring_note,
      resourceCaveat: batch.resource_caveat,
      metrics: {
        objective: { han_cer: null, en_wer: null, slot_acc: null },
        subjective: { naturalness: null, completeness: null, voice_stability: null },
        resources: {
          rtf_median: rtfVal,
          peak_vram_gb: peakVramGb,
          ttfa_median: null,
        },
      },
    };
  });

  return {
    published: true,
    hasPublishedData: Boolean(runsData && runsData.batches.length > 0),
    playableConfigsCount: configs.filter((c) => c.hasAudio).length,
    playableGpuConfigsCount: configs.filter((c) => c.hasAudio && c.device !== 'cpu').length,
    conditionId: 'all',
    configs,
    batches: runsData ? runsData.batches : [],
  };
}

/**
 * Count configs eligible for formal single-dimension poster export.
 * Strictly requires `status === 'formal_scored'` (completed dual-ASR + human blind listening);
 * partial unscored batches, quarantined runs, and held runs NEVER unlock poster generation.
 */
export function getComparableCount(configs, viewId, metricId, conditionId) {
  if (!Array.isArray(configs)) return 0;
  return configs.filter((cfg) => {
    if (cfg.status !== 'formal_scored') return false;
    if (conditionId && conditionId !== 'all' && cfg.conditionId !== conditionId) return false;
    const val = cfg.metrics && cfg.metrics[viewId] && cfg.metrics[viewId][metricId];
    return typeof val === 'number' && Number.isFinite(val);
  }).length;
}
