/**
 * Centralized Data Adapter for Chinese TTS Bench (v3 — Non-Clone Official Voice Foundation)
 *
 * Loads:
 *  1. v1-mini prompt bank (`benchmarks/v1-mini/cases.jsonl`) — active round uses 25 non-clone items;
 *     4 legacy `clone` items are preserved for protocol traceability and excluded from non-clone scoring.
 *  2. Verified 16-project Chinese TTS catalog & non-clone capability matrix (`data/catalog/models.json`)
 *  3. Verified official preset voice registry (`data/catalog/official-voices.json`)
 *  4. Public non-clone run manifests (`data/runs/nonclone-kokoro-82m.json`) — CPU single-seed, un-scored,
 *     explicitly marked `partial` / unranked with verified completeness & truncation findings.
 *
 * Relative asset resolution works identically when hosted from:
 *  - Subpath deployment at `https://bench.fxjzai.com/tts/` (assets live at `./data/`, `./benchmarks/`)
 *  - Repository preview at `/site/` (assets live at `../data/`, `../benchmarks/`)
 *
 * Strict Honesty Rules:
 *  - Zero author-cloned audio or legacy author-voice records.
 *  - Never fabricate scores, GitHub Stars, or audio URLs.
 *  - Clone-only models are explicitly marked unsupported for non-clone preset runs (never faked with example.wav).
 *  - Tools/frameworks (`inference_framework`, `online_api_tool`) never enter open-weight model quality rankings.
 */

export const SITE_REPO_URL = 'https://github.com/Coco422/chinese-tts-bench-web';
export const SUITE_VERSION = 'v1-mini-base';
export const MIN_POSTER_CONFIGS = 3;

export const CATEGORIES = Object.freeze([
  { id: 'clarity', label: '基础清晰度', shortLabel: '清晰度', expectedCount: 5, legacy: false, scoringNote: '双 ASR 中文 CER（Paraformer-zh 主值 + Whisper 核验），多音字走人工观察点' },
  { id: 'prosody', label: '断句与情绪', shortLabel: '断句情绪', expectedCount: 5, legacy: false, scoringNote: '主结论为独立人工盲听；单人评委阶段仅作观察，不启用主观排序' },
  { id: 'narration', label: '口播连续性', shortLabel: '口播', expectedCount: 3, legacy: false, scoringNote: '2 篇中段（177/176 汉字）+ 1 篇长口播（850 汉字），须人工与转写核查完整性，不以生成文件等同完整读对' },
  { id: 'number', label: '数字读法', shortLabel: '数字读法', expectedCount: 4, legacy: false, scoringNote: '顺序与边界敏感槽位白名单匹配；失败全复核 + 20% 确定性抽检通过项' },
  { id: 'math', label: '数学表达', shortLabel: '数学表达', expectedCount: 4, legacy: false, scoringNote: '区分纯符号（math-01/02）与带语境（math-03/04）；失败全复核 + 20% 抽检' },
  { id: 'mixed', label: '中英混合', shortLabel: '中英混合', expectedCount: 4, legacy: false, scoringNote: '中文 CER 与英文 WER 分算；英文缩写仅按显式 allowlist 归一化' },
  { id: 'clone', label: '声音克隆（旧方案保留）', shortLabel: '克隆(旧)', expectedCount: 4, legacy: true, scoringNote: '旧双参考克隆协议保留文本；本轮无克隆基础测试暂不评分' },
]);

export const ACTIVE_NON_CLONE_CATEGORIES = Object.freeze(CATEGORIES.filter((c) => !c.legacy));

export const HOME_SCENES = Object.freeze([
  {
    id: 'clarity-narration',
    label: '清晰度与口播',
    categories: ['clarity', 'narration'],
    defaultCaseId: 'clarity-01',
    description: '标准中文朗读、多音字与长短口播连续性（Kokoro-82M 官方中文预设已可试听，其余模型待测）。',
  },
  {
    id: 'prosody',
    label: '断句与情绪',
    categories: ['prosody'],
    defaultCaseId: 'prosody-01',
    description: '自然停顿、语气转折与口语节奏表现（Kokoro-82M 8 个官方中文预设支持同题对听）。',
  },
  {
    id: 'number-math',
    label: '数字与数学',
    categories: ['number', 'math'],
    defaultCaseId: 'number-01',
    description: '日期金额、小数百分比、分数与公式符号读法（25 题无克隆基础集，未经过 ASR 评分）。',
  },
  {
    id: 'mixed',
    label: '中英混合',
    categories: ['mixed'],
    defaultCaseId: 'mixed-01',
    description: '中文语境下的技术词汇与英文缩写切换表现（官方预设音色，保留默认 pipeline 原始结果）。',
  },
]);

export const BENCHMARK_VIEWS = Object.freeze({
  objective: {
    id: 'objective',
    label: '客观实测',
    sourceTag: '实测',
    metrics: [
      { id: 'clarity_cer', label: '基础清晰度 CER', unit: '%', note: '仅统计 clarity 分类汉字 CER（Paraformer-zh 主值）；CER 不代表多音字或综合音质。' },
      { id: 'number_pass', label: '数字读法通过率', unit: '%', note: '按人工复核后的最终槽位/整题通过率报告，附分母与抽检数。' },
      { id: 'math_pass', label: '数学表达通过率', unit: '%', note: '纯符号与带语境分别汇总；失败全复核，通过项 20% 抽检。' },
      { id: 'mixed_wer', label: '中英混合英文 WER', unit: '%', note: 'Whisper-large-v3 英文词错误率，与中文 CER 分开报告。' },
      { id: 'narration_anomaly', label: '口播异常题数', unit: '题', note: '经转写与人工确认的漏句/复读/截断异常题数，不以文件生成等同完整读对。' },
    ],
  },
  resources: {
    id: 'resources',
    label: '资源消耗',
    sourceTag: '资源消耗',
    metrics: [
      { id: 'peak_vram_gb', label: '显存峰值 VRAM', unit: 'GB', note: 'RTX 3090 24GB 独占无争抢条件下的显存峰值，仅反映部署开销。' },
      { id: 'rtf_median', label: '生成速度 RTF', unit: '×', note: '排除加载与预热后的热生成 RTF 中位数（越低越快），不代表音质。' },
      { id: 'ttfa_median', label: '首包延迟 TTFA', unit: 'ms', note: '仅适用于真实流式生成；非流式配置显式标注“不支持”。' },
    ],
  },
  listening: {
    id: 'listening',
    label: '人工盲听',
    sourceTag: '人工盲听',
    metrics: [
      { id: 'prosody_blind', label: '断句、气口与情绪', unit: '', note: '单人评委阶段仅展示“单人匿名观察”，凑齐 2–3 名评委前不启用主观排序。' },
      { id: 'narration_natural', label: '口播讲述自然度', unit: '', note: '匿名随机顺序盲听；记录评委数、样本数与有效评分数。' },
    ],
  },
});

export const PROTOCOL_CONDITIONS = Object.freeze([
  { id: 'all', label: '全部硬件条件（分列展示 · 不混排）' },
  { id: 'rtx3090-official-preset-nonstream', label: 'RTX 3090 24GB · 官方预设音色（无克隆）· 非流式' },
  { id: 'cpu-x86-8t-official-preset-nonstream', label: 'CPU (32核 x86_64 · 8 线程) · 官方预设音色 · 单 seed 部分实测' },
]);

export const SUITE_VERSIONS = Object.freeze([
  { id: 'v1-mini-base', label: 'v1-mini 基础集（25 题无克隆）' },
]);

export const STATUS_META = Object.freeze({
  not_run: { label: '待测', tone: 'neutral', description: '尚未完成无克隆官方音色基础测试' },
  measured: { label: '已实测', tone: 'success', description: '覆盖率 100% 且已完成必要核验与复核' },
  partial: { label: '部分实测（不排名）', tone: 'warn', description: 'CPU 单 seed / 未完成双 ASR 与人工复核 / 含截断备注，不参与正式排序' },
  unsupported: { label: '不支持', tone: 'muted', description: '该模型仅支持克隆或无对应预设模式，不按零分处理' },
  failed: { label: '运行失败', tone: 'danger', description: '推理异常、超时或显存不足，计入失败统计' },
  refused: { label: '拒答', tone: 'danger', description: '模型明确拒绝生成，计入失败统计' },
});

/** First-wave non-clone official-preset candidates (honest empty state until real runs complete). */
export const LEADERBOARD_CONFIGS = Object.freeze([
  {
    id: 'qwen3-tts-0.6b-customvoice',
    modelSlug: 'qwen3-tts',
    name: 'Qwen3-TTS 0.6B CustomVoice',
    monogram: 'Q',
    defaultVoice: 'Vivian',
    revision: null,
    status: 'not_run',
    conditionId: 'rtx3090-official-preset-nonstream',
    conditionLabel: 'RTX 3090 24GB（待测）',
    suiteVersion: 'v1-mini-base',
    licenseShort: '代码 Apache-2.0 / 权重 Apache-2.0',
    metrics: {},
    updatedAt: null,
  },
  {
    id: 'qwen3-tts-1.7b-customvoice',
    modelSlug: 'qwen3-tts',
    name: 'Qwen3-TTS 1.7B CustomVoice',
    monogram: 'Q',
    defaultVoice: 'Vivian',
    revision: null,
    status: 'not_run',
    conditionId: 'rtx3090-official-preset-nonstream',
    conditionLabel: 'RTX 3090 24GB（待测）',
    suiteVersion: 'v1-mini-base',
    licenseShort: '代码 Apache-2.0 / 权重 Apache-2.0',
    metrics: {},
    updatedAt: null,
  },
  {
    id: 'cosyvoice-300m-sft',
    modelSlug: 'cosyvoice',
    name: 'CosyVoice-300M-SFT',
    monogram: 'C',
    defaultVoice: '中文女',
    revision: null,
    status: 'not_run',
    conditionId: 'rtx3090-official-preset-nonstream',
    conditionLabel: 'RTX 3090 24GB（待测）',
    suiteVersion: 'v1-mini-base',
    licenseShort: '代码 Apache-2.0 / 权重待核验',
    metrics: {},
    updatedAt: null,
  },
  {
    id: 'kokoro-82m',
    modelSlug: 'kokoro',
    name: 'Kokoro-82M',
    monogram: 'K',
    defaultVoice: 'zf_xiaoxiao',
    revision: null,
    status: 'not_run',
    conditionId: 'rtx3090-official-preset-nonstream',
    conditionLabel: 'RTX 3090 24GB（待测）',
    suiteVersion: 'v1-mini-base',
    licenseShort: '代码 Apache-2.0 / 权重 Apache-2.0',
    metrics: {},
    updatedAt: null,
  },
]);

let assetPrefix = './';
let cachedCases = null;
let cachedCatalog = null;
let cachedVoices = null;
let cachedRuns = null;

const PUBLIC_NONCLONE_MANIFESTS = Object.freeze([
  'data/runs/nonclone-kokoro-82m.json',
]);

async function fetchFirstAvailable(relPath) {
  const isSiteSubpath = /\/site(?:\/|$)/.test(window.location.pathname || '');
  const candidates = isSiteSubpath
    ? [`../${relPath}`, `./${relPath}`]
    : [`./${relPath}`, `../${relPath}`];
  for (const url of candidates) {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (resp.ok) {
        assetPrefix = url.startsWith('../') ? '../' : './';
        return { resp, url };
      }
    } catch {
      // try next relative base
    }
  }
  return null;
}

export function resolveAssetUrl(relPath) {
  if (!relPath) return '';
  if (/^https?:\/\//i.test(relPath)) return relPath;
  const clean = relPath.replace(/^\.?\//, '');
  return `${assetPrefix}${clean}`;
}

export async function loadPromptBank() {
  if (cachedCases) return { cases: cachedCases, loaded: true };
  const hit = await fetchFirstAvailable('benchmarks/v1-mini/cases.jsonl');
  if (!hit) {
    return {
      cases: [],
      loaded: false,
      error: '未能通过相对路径载入 benchmarks/v1-mini/cases.jsonl。',
    };
  }
  const text = await hit.resp.text();
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  cachedCases = rows;
  return { cases: rows, loaded: true };
}

export async function loadCatalog() {
  if (cachedCatalog) return cachedCatalog;
  const hit = await fetchFirstAvailable('data/catalog/models.json');
  if (!hit) {
    return { fetched_at: null, source_note: '', models: [], loaded: false };
  }
  const data = await hit.resp.json();
  cachedCatalog = { ...data, loaded: true };
  return cachedCatalog;
}

export async function loadOfficialVoices() {
  if (cachedVoices) return cachedVoices;
  const hit = await fetchFirstAvailable('data/catalog/official-voices.json');
  if (!hit) {
    return { fetched_at: null, source_note: '', voices: [], loaded: false };
  }
  const data = await hit.resp.json();
  cachedVoices = { ...data, loaded: true };
  return cachedVoices;
}

export async function loadNonCloneRuns() {
  if (cachedRuns) return cachedRuns;
  const batches = [];
  for (const relPath of PUBLIC_NONCLONE_MANIFESTS) {
    const hit = await fetchFirstAvailable(relPath);
    if (!hit) continue;
    try {
      const data = await hit.resp.json();
      if (data && data.non_clone_verified === true && data.reference_audio === null && data.clone_mode === false) {
        batches.push(data);
      }
    } catch {
      // ignore malformed manifest
    }
  }

  const samples = [];
  const byModelVoiceCase = new Map();
  const byModelDefaultCase = new Map();
  const batchByModelSlug = new Map();
  const voicesByModel = new Map();
  const caseVoiceCountsByModel = new Map();

  for (const batch of batches) {
    if (batch.model_slug) batchByModelSlug.set(batch.model_slug, batch);
    for (const s of batch.samples || []) {
      if (!s || s.reference_audio !== null || s.clone_mode !== false || !s.mp3_rel_path) continue;
      samples.push(s);
      byModelVoiceCase.set(`${s.model_slug}|${s.voice_id}|${s.case_id}`, s);
      if (s.suite_role === 'base25_default_voice') {
        byModelDefaultCase.set(`${s.model_slug}|${s.case_id}`, s);
      }
      if (!voicesByModel.has(s.model_slug)) voicesByModel.set(s.model_slug, new Set());
      voicesByModel.get(s.model_slug).add(s.voice_id);

      if (!caseVoiceCountsByModel.has(s.model_slug)) caseVoiceCountsByModel.set(s.model_slug, new Map());
      const cMap = caseVoiceCountsByModel.get(s.model_slug);
      if (!cMap.has(s.case_id)) cMap.set(s.case_id, new Set());
      cMap.get(s.case_id).add(s.voice_id);
    }
  }

  const sharedVoiceCasesByModel = new Map();
  for (const [slug, cMap] of caseVoiceCountsByModel.entries()) {
    const shared = [];
    for (const [caseId, vSet] of cMap.entries()) {
      if (vSet.size >= 2) shared.push({ caseId, voiceCount: vSet.size });
    }
    shared.sort((a, b) => b.voiceCount - a.voiceCount || a.caseId.localeCompare(b.caseId));
    sharedVoiceCasesByModel.set(slug, shared.map((x) => x.caseId));
  }

  cachedRuns = {
    loaded: batches.length > 0,
    batches,
    samples,
    byModelVoiceCase,
    byModelDefaultCase,
    batchByModelSlug,
    voicesByModel,
    sharedVoiceCasesByModel,
  };
  return cachedRuns;
}

export async function loadPublishedRunSnapshot(runsData = null) {
  const runs = runsData || (await loadNonCloneRuns());
  const configs = LEADERBOARD_CONFIGS.map((baseCfg) => {
    const batch = runs.batchByModelSlug && runs.batchByModelSlug.get(baseCfg.modelSlug);
    if (!batch || batch.model_id !== baseCfg.id) {
      return { ...baseCfg, metrics: { ...(baseCfg.metrics || {}) } };
    }
    const rtf = batch.summary && typeof batch.summary.base25_rtf_median_cpu === 'number'
      ? batch.summary.base25_rtf_median_cpu
      : null;
    const isCpu = (batch.device || 'cpu') === 'cpu';
    return {
      ...baseCfg,
      status: batch.batch_status || 'partial',
      conditionId: isCpu ? 'cpu-x86-8t-official-preset-nonstream' : baseCfg.conditionId,
      conditionLabel: isCpu ? 'CPU 8 线程 · 单 seed 部分实测' : baseCfg.conditionLabel,
      scored: Boolean(batch.scored),
      ranked: Boolean(batch.ranked),
      device: batch.device || 'cpu',
      hardwareLabel: batch.hardware_label || 'CPU',
      seed: batch.seed || null,
      seedCount: batch.seed_count || 1,
      updatedAt: batch.generated_at || null,
      resourceCaveat: batch.resource_caveat || '',
      scoringNote: batch.scoring_note || '',
      completenessFindings: batch.completeness_findings || [],
      batchSummary: batch.summary || null,
      licenseInfo: batch.license_info || null,
      metrics: {
        resources: rtf !== null ? { rtf_median: rtf } : {},
      },
    };
  });

  const hasFormalData = configs.some((c) => c.status === 'measured');
  const snapshotDate = configs.find((c) => c.updatedAt)?.updatedAt || null;

  return {
    hasFormalData,
    hasPartialAudio: runs.samples.length > 0,
    snapshotDate,
    suiteVersion: SUITE_VERSION,
    configs,
  };
}

export function getComparableCount(configs, viewId, metricId, conditionId = null) {
  if (conditionId === 'all') return 0;
  return configs.filter((cfg) => {
    if (cfg.status !== 'measured') return false;
    if (conditionId && cfg.conditionId !== conditionId) return false;
    const val = cfg.metrics && cfg.metrics[viewId] && cfg.metrics[viewId][metricId];
    return val !== null && val !== undefined;
  }).length;
}

export function formatStars(stars) {
  if (typeof stars !== 'number') return '待同步';
  return stars >= 1000 ? `${(stars / 1000).toFixed(1)}k` : String(stars);
}
