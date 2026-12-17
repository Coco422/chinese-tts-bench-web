/**
 * Chinese TTS Bench — v3 Static SPA Application (Non-Clone Multi-Batch Edition · seq147/seq150 Refined)
 *
 * Pure native ES Modules (zero npm runtime dependencies; subpath-safe relative paths
 * for `https://bench.fxjzai.com/tts/` as well as local preview).
 *
 * Visual & Interaction Contract:
 *  - Keeps the accepted v3 autonomous blue-silver optical-glass soundwave & deterministic
 *    per-model SVG silhouettes with ZERO pointer/mouse wave interaction and NO visible
 *    wave pause/info buttons (prefers-reduced-motion & background tab pause stay automatic).
 *  - Reuses existing single-`<audio>` mutual-exclusion controller (`playExclusiveTrack`)
 *    and existing `models` / `voices` A/B comparison states with explicit visible field
 *    labels, Chinese category + prompt snippets, and always-visible scrollable prompt text.
 *  - Clearly attributes all 5-case diagnostic audits to AI model `gemini-4-neon`, placing
 *    full transcripts, original diffs, licenses, revisions, hashes, and legacy CPU timeout
 *    records into compact secondary `<details>` layers so visitors focus on listening first.
 */

import { OpticalSoundwaveEngine, renderModelCardWaveSvg } from './soundwave-webgl.js';
import {
  ACTIVE_NON_CLONE_CATEGORIES,
  BENCHMARK_VIEWS,
  CATEGORIES,
  HOME_SCENES,
  MIN_POSTER_CONFIGS,
  PROTOCOL_CONDITIONS,
  STATUS_META,
  SUITE_VERSIONS,
  V1_MINI_CASES_SHA256,
  VOICE_MODE_FILTERS,
  VOICE_MODE_META,
  formatStars,
  getComparableCount,
  loadCatalog,
  loadNonCloneRuns,
  loadOfficialVoices,
  loadPromptBank,
  loadPublishedRunSnapshot,
  resolveAssetUrl,
} from './data-adapter.js';

const WIDE_BAR_HEIGHTS = [
  6, 10, 16, 9, 21, 14, 8, 24, 17, 11, 26, 19, 12, 22, 15, 9, 18, 25, 13, 10,
  20, 14, 8, 16, 23, 12, 9, 18, 13, 7, 15, 20, 11, 8, 14, 10, 6, 9, 7, 5,
];

const PLAY_SVG =
  '<svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3.2 2.2L11.6 7L3.2 11.8V2.2Z" /></svg>';
const PAUSE_SVG =
  '<svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><rect x="3" y="2.2" width="3" height="9.6" rx="0.8" /><rect x="8" y="2.2" width="3" height="9.6" rx="0.8" /></svg>';

const SEVERITY_LABEL = Object.freeze({
  accurate_clear: { label: '抽检准确清晰', cls: 'tag-chip--green' },
  accurate_minor_prosody: { label: '准确·轻微韵律/气口', cls: 'tag-chip--green' },
  accurate_minor_accent: { label: '准确·轻微口音', cls: 'tag-chip--green' },
  accurate_heavy_breathing: { label: '准确·吸气声偏重', cls: 'tag-chip--warn' },
  complete_heavy_breathing: { label: '完整·吸气声偏重', cls: 'tag-chip--warn' },
  complete_minor_polyphone_error: { label: '完整·个别多音字偏差', cls: 'tag-chip--warn' },
  clean_complete: { label: '抽检完整清晰', cls: 'tag-chip--green' },
  complete_no_truncation: { label: '完整无截断', cls: 'tag-chip--green' },
  complete_minor_slips: { label: '完整·偶发含糊', cls: 'tag-chip--warn' },
  complete_minor_slip: { label: '完整·轻微瑕疵', cls: 'tag-chip--warn' },
  complete_minor_breath_noise: { label: '完整·吸气声偏重', cls: 'tag-chip--warn' },
  complete_minor_bgm: { label: '完整·轻度背景配乐', cls: 'tag-chip--warn' },
  accurate_with_bgm_hallucination: { label: '字词准·背景钢琴配乐幻觉', cls: 'tag-chip--danger' },
  slot_error_and_bgm_hallucination: { label: '数字错读 + 配乐幻觉', cls: 'tag-chip--danger' },
  pronunciation_error: { label: '错读缺陷', cls: 'tag-chip--danger' },
  opening_omission: { label: '开头漏读', cls: 'tag-chip--danger' },
  symbol_omission: { label: '符号/负号漏读', cls: 'tag-chip--danger' },
  slot_error_detected: { label: '数字位值错读', cls: 'tag-chip--danger' },
  severe_unintelligible_formula: { label: '公式严重失真', cls: 'tag-chip--danger' },
  severe_english_failure: { label: '英文严重错读', cls: 'tag-chip--danger' },
  confirmed_hard_truncation: { label: '确认 510 音素硬截断', cls: 'tag-chip--danger' },
  severe_language_routing_failure: { label: '语种自动路由严重失效', cls: 'tag-chip--danger' },
  severe_mixed_language_routing_error: { label: '中英混合路由劣化', cls: 'tag-chip--warn' },
  language_routing_failure: { label: '语种自动路由失效', cls: 'tag-chip--danger' },
  mixed_accent_degradation: { label: '中英混合口音劣化', cls: 'tag-chip--warn' },
  bgm_hallucination: { label: '背景钢琴配乐幻觉', cls: 'tag-chip--danger' },
  bgm_and_slot_error: { label: '配乐幻觉 + 数字错读', cls: 'tag-chip--danger' },
  severe_hallucination_and_bgm: { label: '严重英文幻觉 + 配乐', cls: 'tag-chip--danger' },
});

const state = {
  route: { name: 'home', param: null },
  cases: [],
  nonCloneCases: [],
  casesLoaded: false,
  casesError: null,
  catalog: { fetched_at: null, source_note: '', models: [], loaded: false },
  officialVoices: { fetched_at: null, source_note: '', voices: [], loaded: false },
  runs: {
    loaded: false,
    batches: [],
    batchByConfigId: new Map(),
    batchesByModelSlug: new Map(),
    samples: [],
    byConfigVoiceCase: new Map(),
    byConfigDefaultCase: new Map(),
    byModelVoiceCase: new Map(),
    voicesByConfigId: new Map(),
  },
  snapshot: null,

  // Same-case A/B comparison state (reuses existing models / voices modes)
  abMode: 'models', // 'models' (跨模型对比) | 'voices' (同模型多音色)
  selectedCaseId: 'clarity-01',
  compareModelA: 'qwen3-tts-1.7b-customvoice-gpu0',
  compareModelB: 'voxcpm2-voicedesign-gpu3',
  compareVoiceConfigId: 'qwen3-tts-1.7b-customvoice-gpu0',
  compareVoiceCaseId: 'clarity-01',
  compareVoiceA: 'Vivian',
  compareVoiceB: 'Uncle_Fu',

  // Home scene tab
  homeSceneId: 'clarity-narration',

  // Catalog filters
  catalogQuery: '',
  catalogFilter: 'all',

  // Model detail state
  detailConfigBySlug: {},
  detailCategory: 'clarity',
  detailCaseId: 'clarity-01',
  detailVoiceLangBySlug: {},

  // Leaderboard & official voice directory state
  lbView: 'resources',
  lbMetric: 'rtf_median',
  lbCondition: 'all',
  lbVoiceMode: 'all',
  lbSuite: SUITE_VERSIONS[0].id,
  voiceLangFilter: 'zh',
  voiceModelFilter: 'all',
  voiceDirCaseId: 'clarity-01',

  // Methodology prompt bank filter
  methodCategory: 'active25',
};

let activeWaveEngine = null;

/** Single mutual-exclusion HTML5 audio controller */
const audioCtrl = {
  el: null,
  trackId: null,
  url: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  error: null,
};

const appRoot = document.getElementById('main-content');
const announcer = document.getElementById('live-announcer');
const navToggle = document.getElementById('nav-mobile-toggle');
const navList = document.getElementById('primary-nav-list');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function announce(message) {
  if (!announcer) return;
  announcer.textContent = '';
  requestAnimationFrame(() => {
    announcer.textContent = message;
  });
}

function formatClock(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDurationShort(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '';
  return `${seconds.toFixed(1)}s`;
}

function getCategoryShortLabel(categoryId) {
  const cat = CATEGORIES.find((c) => c.id === categoryId);
  return cat ? cat.shortLabel : categoryId || '文本';
}

function summarizePromptText(text, maxChars = 18) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars)}…`;
}

/** Visitor-friendly text label: "中文分类 · 原句摘要" (case_id stays secondary evidence) */
function formatCaseOptionLabel(caseObj, maxChars = 18) {
  if (!caseObj) return '选择测试文本';
  return `${getCategoryShortLabel(caseObj.category)} · ${summarizePromptText(caseObj.text, maxChars)}`;
}

function formatShortVoiceCaseLabel(caseId) {
  const c = getNonCloneCaseById(caseId);
  if (!c) return caseId;
  return `${getCategoryShortLabel(c.category)} · ${summarizePromptText(c.text, 8)}`;
}

function getSeverityMeta(severity) {
  return SEVERITY_LABEL[severity] || { label: severity || '已抽检', cls: 'tag-chip--blue' };
}

function getStatusPillClass(status) {
  const meta = STATUS_META[status];
  if (!meta) return '';
  if (meta.tone === 'partial') return 'status-pill--partial';
  if (meta.tone === 'warn') return 'status-pill--warn';
  if (meta.tone === 'danger') return 'status-pill--danger';
  return '';
}

function ensureAudioElement() {
  if (audioCtrl.el) return audioCtrl.el;
  const el = new Audio();
  el.preload = 'metadata';
  el.addEventListener('play', () => {
    audioCtrl.isPlaying = true;
    audioCtrl.error = null;
    syncAudioDomState();
  });
  el.addEventListener('pause', () => {
    audioCtrl.isPlaying = false;
    syncAudioDomState();
  });
  el.addEventListener('ended', () => {
    audioCtrl.isPlaying = false;
    audioCtrl.currentTime = 0;
    syncAudioDomState();
  });
  el.addEventListener('loadedmetadata', () => {
    audioCtrl.duration = Number.isFinite(el.duration) ? el.duration : 0;
    syncAudioDomState();
  });
  el.addEventListener('timeupdate', () => {
    audioCtrl.currentTime = el.currentTime || 0;
    if (Number.isFinite(el.duration) && el.duration > 0) audioCtrl.duration = el.duration;
    syncAudioDomState();
  });
  el.addEventListener('error', () => {
    audioCtrl.isPlaying = false;
    audioCtrl.error = '音频加载失败，请检查相对路径或网络状态。';
    syncAudioDomState();
  });
  audioCtrl.el = el;
  return el;
}

export function playExclusiveTrack(trackId, url, label = '') {
  if (!trackId || !url) return false;
  const el = ensureAudioElement();
  if (audioCtrl.trackId === trackId && !el.paused) {
    el.pause();
    return true;
  }
  if (!el.paused) el.pause();
  audioCtrl.trackId = trackId;
  audioCtrl.url = url;
  audioCtrl.currentTime = 0;
  audioCtrl.duration = 0;
  audioCtrl.error = null;
  const resolved = resolveAssetUrl(url);
  if (el.getAttribute('data-resolved-src') !== resolved) {
    el.src = resolved;
    el.setAttribute('data-resolved-src', resolved);
  } else {
    el.currentTime = 0;
  }
  el.play().catch((err) => {
    audioCtrl.isPlaying = false;
    audioCtrl.error = err && err.message ? `播放受限：${err.message}` : '浏览器阻止了播放，请再次点击。';
    syncAudioDomState();
  });
  announce(`播放：${label || trackId}`);
  syncAudioDomState();
  return true;
}

function stopActiveAudio() {
  if (audioCtrl.el && !audioCtrl.el.paused) audioCtrl.el.pause();
  audioCtrl.isPlaying = false;
  syncAudioDomState();
}

function syncAudioDomState() {
  document.querySelectorAll('[data-play-track]').forEach((btn) => {
    const playing = audioCtrl.isPlaying && audioCtrl.trackId === btn.dataset.playTrack;
    btn.classList.toggle('is-playing', playing);
    btn.setAttribute('aria-pressed', String(playing));
    const icon = btn.querySelector('[data-play-icon]');
    if (icon) icon.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
  });

  document.querySelectorAll('[data-audio-time-tracks]').forEach((el) => {
    const tracks = (el.dataset.audioTimeTracks || '').split(',').filter(Boolean);
    const defaultDur = Number(el.dataset.audioDefaultDur || 0);
    if (audioCtrl.trackId && tracks.includes(audioCtrl.trackId)) {
      const dur = audioCtrl.duration > 0 ? audioCtrl.duration : defaultDur;
      el.textContent = `${formatClock(audioCtrl.currentTime)} / ${formatClock(dur)}`;
    } else if (defaultDur > 0) {
      el.textContent = `0:00 / ${formatClock(defaultDur)}`;
    } else {
      el.textContent = '--:--';
    }
  });

  document.querySelectorAll('[data-audio-error-slot]').forEach((el) => {
    if (audioCtrl.error) {
      el.textContent = audioCtrl.error;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  });
}

function destroyActiveWave() {
  if (activeWaveEngine) {
    activeWaveEngine.destroy();
    activeWaveEngine = null;
  }
}

function parseRoute() {
  const raw = (window.location.hash || '#/').replace(/^#/, '') || '/';
  const [pathPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);

  if (parts.length === 0) return { name: 'home', param: null };
  if (parts[0] === 'models' && parts[1]) return { name: 'model-detail', param: decodeURIComponent(parts[1]) };
  if (parts[0] === 'models') return { name: 'models', param: null };
  if (parts[0] === 'leaderboard') return { name: 'leaderboard', param: null };
  if (parts[0] === 'blind') return { name: 'blind', param: null };
  if (parts[0] === 'methodology') return { name: 'methodology', param: null };
  return { name: 'home', param: null };
}

function updateNavActive(routeName) {
  const mapped = routeName === 'model-detail' ? 'models' : routeName;
  document.querySelectorAll('.nav-link').forEach((link) => {
    const isCurrent = link.dataset.route === mapped;
    if (isCurrent) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function getCatalogModels() {
  return (state.catalog && state.catalog.models) || [];
}

function getCatalogModelBySlug(slug) {
  const list = getCatalogModels();
  return list.find((m) => m.slug === slug) || list[0] || null;
}

function getAllOfficialVoices() {
  return (state.officialVoices && state.officialVoices.voices) || [];
}

function getVoicesForSlug(slug) {
  return getAllOfficialVoices().filter((v) => v.model_slug === slug);
}

function getBatchesForSlug(slug) {
  return (state.runs && state.runs.batchesByModelSlug && state.runs.batchesByModelSlug.get(slug)) || [];
}

function getBatchByConfigId(configId) {
  return (state.runs && state.runs.batchByConfigId && state.runs.batchByConfigId.get(configId)) || null;
}

function getConfigDefaultSample(configId, caseId) {
  return (state.runs && state.runs.byConfigDefaultCase && state.runs.byConfigDefaultCase.get(`${configId}|${caseId}`)) || null;
}

function getConfigVoiceSample(configId, voiceId, caseId) {
  return (state.runs && state.runs.byConfigVoiceCase && state.runs.byConfigVoiceCase.get(`${configId}|${voiceId}|${caseId}`)) || null;
}

function getModelVoiceSample(modelSlug, voiceId, caseId) {
  return (state.runs && state.runs.byModelVoiceCase && state.runs.byModelVoiceCase.get(`${modelSlug}|${voiceId}|${caseId}`)) || null;
}

function getPlayableConfigs() {
  return (state.snapshot ? state.snapshot.configs : []).filter((c) => c.hasAudio);
}

function getMultiVoiceBatches() {
  return (state.runs ? state.runs.batches : []).filter((b) => {
    const vset = state.runs.voicesByConfigId.get(b.config_id);
    return vset && vset.size >= 2;
  });
}

/** Return ONLY case_ids that have >= 2 distinct generated voices in this batch */
function getMultiVoiceCasesForConfig(configId) {
  const batch = getBatchByConfigId(configId);
  if (!batch) return [];
  const voicesByCase = new Map();
  for (const s of batch.samples || []) {
    if (!voicesByCase.has(s.case_id)) voicesByCase.set(s.case_id, new Set());
    voicesByCase.get(s.case_id).add(s.voice_id);
  }
  return Array.from(voicesByCase.entries())
    .filter(([, vset]) => vset.size >= 2)
    .map(([cid]) => cid);
}

/** Return ONLY voices that actually have generated audio for (configId, caseId) */
function getPlayableVoicesForConfigCase(configId, caseId) {
  const batch = getBatchByConfigId(configId);
  if (!batch) return [];
  const availableSet = new Set(
    (batch.samples || []).filter((s) => s.case_id === caseId).map((s) => s.voice_id)
  );
  const catalogVoices = getVoicesForSlug(batch.model_slug);
  const ordered = catalogVoices.filter((v) => availableSet.has(v.voice_id)).map((v) => v.voice_id);
  for (const vid of availableSet) {
    if (!ordered.includes(vid)) ordered.push(vid);
  }
  return ordered;
}

function getModelTotalMp3Count(slug) {
  return getBatchesForSlug(slug).reduce((sum, b) => sum + (b.samples ? b.samples.length : 0), 0);
}

function getNonCloneCaseById(caseId) {
  return state.nonCloneCases.find((c) => c.id === caseId) || state.nonCloneCases[0] || null;
}

function getCasesByCategory(categoryId) {
  if (categoryId === 'all') return state.cases;
  if (categoryId === 'active25') return state.nonCloneCases;
  return state.cases.filter((c) => c.category === categoryId);
}

function renderStaticBars(heights, wide = false) {
  const cls = wide ? 'audio-bars-wide' : 'static-bars';
  return `<div class="${cls}" aria-hidden="true">${heights
    .map((h) => `<span style="height:${h}px"></span>`)
    .join('')}</div>`;
}

function renderCompletenessAlert(sample) {
  if (!sample || !sample.completeness_flag) return '';
  if (sample.completeness_flag === 'hard_truncated_510_phonemes') {
    return `
      <div class="truncation-alert" role="note">
        <strong>⚠ 510 音素硬截断（未读完）：</strong>
        ${escapeHtml(sample.completeness_detail || '默认中文前端单段超过 510 音素发生截断。')}
      </div>
    `;
  }
  return `
    <div class="truncation-alert truncation-alert--info" role="note">
      <strong>ⓘ 前端转音待核：</strong>
      ${escapeHtml(sample.completeness_detail || '部分拉丁或数学符号未转中文音素，待人工复核。')}
    </div>
  `;
}

/** Compact AI Audit Summary Card with Secondary `<details>` for Full Transcript & Diff */
function renderAiAuditCard(batch) {
  const audit = batch && batch.model_judge_audit;
  if (!audit || !Array.isArray(audit.items) || audit.items.length === 0) return '';

  const modelId = audit.auditor_model_id || '未记录';
  const auditorType = audit.auditor_type || '未记录';
  const auditedDate = audit.audited_date || null;
  const shortDate = auditedDate ? auditedDate.slice(5).replace('-', '/') : '日期未记录';
  const sampledCount = audit.sampled_count || audit.items.length;

  return `
    <article class="surface-card judge-card" aria-label="AI 抽检简评">
      <div class="section-header-row" style="margin-bottom:10px;">
        <h2 style="margin:0;font-size:19px;">AI 抽检 · ${escapeHtml(modelId)} · ${sampledCount} 条 · ${escapeHtml(shortDate)}</h2>
        <span class="tag-chip tag-chip--warn">AI 模型听审 · 非人工盲听</span>
      </div>
      <p style="margin:0 0 12px;font-size:13px;color:var(--ink-secondary);">
        定向抽检仅用于定位疑点。展开查看原句和听审记录，结论不外推到整批。
      </p>
      <div class="judge-list">
        ${audit.items
          .map((item) => {
            const sev = getSeverityMeta(item.severity);
            const sample = getConfigDefaultSample(batch.config_id, item.case_id);
            const caseObj = getNonCloneCaseById(item.case_id);
            const primaryObs =
              Array.isArray(item.observations) && item.observations.length > 0
                ? item.observations[0]
                : '详见听审记录。';
            const extraObs =
              Array.isArray(item.observations) && item.observations.length > 1
                ? item.observations.slice(1)
                : [];
            const titleText = caseObj ? formatCaseOptionLabel(caseObj, 16) : getCategoryShortLabel(item.category);

            return `
              <div class="audit-row">
                <div class="audit-row-top">
                  <div class="audit-row-title">
                    <span>${escapeHtml(titleText)}</span>
                    <span class="tag-chip ${sev.cls}">${escapeHtml(sev.label)}</span>
                  </div>
                  ${
                    sample
                      ? `<button
                          type="button"
                          class="lb-audio-playable lb-audio-playable--compact"
                          data-play-track="${escapeHtml(sample.id)}"
                          data-play-url="${escapeHtml(sample.mp3_rel_path)}"
                          data-play-label="${escapeHtml(batch.model_label)} · ${escapeHtml(titleText)}"
                          aria-pressed="false"
                        >
                          <span data-play-icon>${PLAY_SVG}</span>
                          回放原音 (${formatDurationShort(sample.audio_seconds)})
                        </button>`
                      : ''
                  }
                </div>
                <p class="audit-key-obs">${escapeHtml(primaryObs)}</p>

                <details class="audit-secondary-details">
                  <summary>听审记录与原句差异</summary>
                  <div class="audit-diff-box">
                    <div class="audit-diff-block">
                      <strong>AI 记录（${escapeHtml(modelId)}）</strong> ${escapeHtml(item.blind_heard_transcript || primaryObs)}
                    </div>
                    ${
                      caseObj
                        ? `<div class="audit-diff-block audit-diff-block--orig">
                            <strong>冻结原句：</strong>${escapeHtml(caseObj.text)}
                          </div>`
                        : ''
                    }
                    ${
                      extraObs.length > 0
                        ? `<ul class="judge-obs-list" style="margin-top:0;">${extraObs.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}</ul>`
                        : ''
                    }
                    <div class="audit-evidence-foot tabular">
                      听审主体：<code>${escapeHtml(auditorType)}</code> / <code>${escapeHtml(modelId)}</code> ·
                      日期：${escapeHtml(auditedDate || '未记录')} ·
                      题号：<code>${escapeHtml(item.case_id)}</code> ·
                      同批样本哈希：<code>${escapeHtml(item.mp3_sha256_prefix || '—')}</code>
                    </div>
                  </div>
                </details>
              </div>
            `;
          })
          .join('')}
      </div>
    </article>
  `;
}

/**
 * Redesigned A/B Comparison Panel (seq147):
 *  - Explicit visible field labels (`模型`, `文本`, `音色 A`, `音色 B` / `文本`, `模型 A`, `模型 B`)
 *  - Text selector displays Chinese category + prompt summary (case_id only as secondary evidence)
 *  - Original prompt ALWAYS visible by default (scrollable for long narration; no hide/show toggle)
 *  - Strictly constrains selectable voices to those actually generated for the selected text
 */
function renderCompareBar({ idPrefix = 'ab' } = {}) {
  const playableConfigs = getPlayableConfigs();
  const allConfigs = state.snapshot ? state.snapshot.configs : [];
  const multiVoiceBatches = getMultiVoiceBatches();
  const voiceModeAvailable = multiVoiceBatches.length > 0;
  const activeMode = voiceModeAvailable && state.abMode === 'voices' ? 'voices' : 'models';

  if (activeMode === 'voices') {
    const activeBatch =
      multiVoiceBatches.find((b) => b.config_id === state.compareVoiceConfigId) || multiVoiceBatches[0];
    state.compareVoiceConfigId = activeBatch.config_id;

    const multiVoiceCases = getMultiVoiceCasesForConfig(activeBatch.config_id);
    const activeCaseId = multiVoiceCases.includes(state.compareVoiceCaseId)
      ? state.compareVoiceCaseId
      : multiVoiceCases[0] || 'clarity-01';
    state.compareVoiceCaseId = activeCaseId;
    const activeCase = getNonCloneCaseById(activeCaseId);

    // Only allow voices that actually have generated audio for this exact (batch, case)
    const voices = getPlayableVoicesForConfigCase(activeBatch.config_id, activeCaseId);
    if (!voices.includes(state.compareVoiceA)) state.compareVoiceA = voices[0] || '';
    if (!voices.includes(state.compareVoiceB) || (voices.length > 1 && state.compareVoiceB === state.compareVoiceA)) {
      state.compareVoiceB = voices.find((v) => v !== state.compareVoiceA) || voices[0] || '';
    }

    const sampleA = state.compareVoiceA
      ? getConfigVoiceSample(activeBatch.config_id, state.compareVoiceA, activeCaseId)
      : null;
    const sampleB = state.compareVoiceB
      ? getConfigVoiceSample(activeBatch.config_id, state.compareVoiceB, activeCaseId)
      : null;
    const trackIds = [sampleA?.id, sampleB?.id].filter(Boolean).join(',');
    const defaultDur = sampleA?.audio_seconds || sampleB?.audio_seconds || 0;
    const catMeta = activeCase ? CATEGORIES.find((cat) => cat.id === activeCase.category) : null;

    return `
      <div class="ab-bar-wrap">
        <div class="ab-panel" role="region" aria-label="同模型多音色同题对比面板">
          <div class="ab-panel-head">
            <div class="ab-mode-switch" role="group" aria-label="选择对比方式">
              <button type="button" class="ab-mode-btn" data-ab-mode="models" aria-pressed="false">跨模型对比</button>
              <button type="button" class="ab-mode-btn" data-ab-mode="voices" aria-pressed="true">同模型多音色</button>
            </div>
            <div class="ab-panel-player">
              ${
                sampleA
                  ? `<button
                      type="button"
                      class="ab-play-pill"
                      data-play-track="${escapeHtml(sampleA.id)}"
                      data-play-url="${escapeHtml(sampleA.mp3_rel_path)}"
                      data-play-label="${escapeHtml(activeBatch.model_label)} 音色 A ${escapeHtml(sampleA.voice_id)}"
                      aria-pressed="false"
                    ><span data-play-icon>${PLAY_SVG}</span>听 A · ${escapeHtml(sampleA.voice_id)} (${formatDurationShort(sampleA.audio_seconds)})</button>`
                  : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} 音色 A 未生成</button>`
              }
              ${
                sampleB
                  ? `<button
                      type="button"
                      class="ab-play-pill"
                      data-play-track="${escapeHtml(sampleB.id)}"
                      data-play-url="${escapeHtml(sampleB.mp3_rel_path)}"
                      data-play-label="${escapeHtml(activeBatch.model_label)} 音色 B ${escapeHtml(sampleB.voice_id)}"
                      aria-pressed="false"
                    ><span data-play-icon>${PLAY_SVG}</span>听 B · ${escapeHtml(sampleB.voice_id)} (${formatDurationShort(sampleB.audio_seconds)})</button>`
                  : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} 音色 B 未生成</button>`
              }
              <span class="time-code tabular" data-audio-time-tracks="${escapeHtml(trackIds)}" data-audio-default-dur="${defaultDur}">${defaultDur > 0 ? `0:00 / ${formatClock(defaultDur)}` : '--:--'}</span>
            </div>
          </div>

          <div class="ab-controls-grid ab-controls-grid--voices">
            <div class="ab-field">
              <label class="ab-field-label" for="${idPrefix}-vbatch-select">模型</label>
              <select id="${idPrefix}-vbatch-select" class="glass-select" data-ab-voice-batch>
                ${multiVoiceBatches
                  .map(
                    (b) =>
                      `<option value="${escapeHtml(b.config_id)}" ${b.config_id === activeBatch.config_id ? 'selected' : ''}>${escapeHtml(b.model_label)}${b.device === 'cpu' ? ' (CPU)' : ''}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="ab-field">
              <label class="ab-field-label" for="${idPrefix}-vcase-select">文本</label>
              <select id="${idPrefix}-vcase-select" class="glass-select" data-ab-voice-case>
                ${multiVoiceCases
                  .map((cid) => {
                    const c = getNonCloneCaseById(cid);
                    return `<option value="${escapeHtml(cid)}" ${cid === activeCaseId ? 'selected' : ''}>${escapeHtml(formatCaseOptionLabel(c, 16))}</option>`;
                  })
                  .join('')}
              </select>
            </div>

            <div class="ab-field">
              <label class="ab-field-label" for="${idPrefix}-voice-a">音色 A</label>
              <select id="${idPrefix}-voice-a" class="glass-select" data-ab-voice="a">
                ${voices
                  .map((vid) => `<option value="${escapeHtml(vid)}" ${vid === state.compareVoiceA ? 'selected' : ''}>${escapeHtml(vid)}</option>`)
                  .join('')}
              </select>
            </div>

            <div class="ab-swap-col">
              <button type="button" class="ab-swap-btn" data-ab-swap-voice aria-label="交换音色 A 与音色 B" title="交换音色 A / B">⇄</button>
            </div>

            <div class="ab-field">
              <label class="ab-field-label" for="${idPrefix}-voice-b">音色 B</label>
              <select id="${idPrefix}-voice-b" class="glass-select" data-ab-voice="b">
                ${voices
                  .map((vid) => `<option value="${escapeHtml(vid)}" ${vid === state.compareVoiceB ? 'selected' : ''}>${escapeHtml(vid)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <p class="audio-error-inline" data-audio-error-slot hidden></p>

          ${
            activeCase
              ? `
                <div class="ab-prompt-box">
                  <div class="ab-prompt-head">
                    <span><strong>当前朗读原句</strong> · ${escapeHtml(catMeta ? catMeta.label : activeCase.category)}</span>
                    <span>仅列出本句实际已生成的 ${voices.length} 种声线 · 具名试听（非盲听）</span>
                  </div>
                  <p class="ab-prompt-text">${escapeHtml(activeCase.text)}</p>
                  ${renderAsr(sampleA, 'A')}${renderAsr(sampleB, 'B')}
                  <div class="ab-prompt-meta">
                    <span>同题对比：${escapeHtml(activeBatch.model_label)}（音色 A ${escapeHtml(state.compareVoiceA || '—')} vs 音色 B ${escapeHtml(state.compareVoiceB || '—')}）</span>
                    <span>证据编号：<code>${escapeHtml(activeCase.id)}</code></span>
                  </div>
                </div>
              `
              : ''
          }
        </div>
      </div>
    `;
  }

  // Cross-model comparison locked to exact same text across all 25 base cases
  const activeCase = getNonCloneCaseById(state.selectedCaseId);
  const activeCaseId = activeCase ? activeCase.id : state.selectedCaseId;
  const selectableConfigs = playableConfigs.length >= 2 ? playableConfigs : allConfigs;
  const cfgA = selectableConfigs.find((c) => c.id === state.compareModelA) || selectableConfigs[0];
  const cfgB = selectableConfigs.find((c) => c.id === state.compareModelB) || selectableConfigs[1] || selectableConfigs[0];
  if (cfgA) state.compareModelA = cfgA.id;
  if (cfgB) state.compareModelB = cfgB.id;

  const sampleA = cfgA ? getConfigDefaultSample(cfgA.id, activeCaseId) : null;
  const sampleB = cfgB ? getConfigDefaultSample(cfgB.id, activeCaseId) : null;
  const trackIds = [sampleA?.id, sampleB?.id].filter(Boolean).join(',');
  const defaultDur = sampleA?.audio_seconds || sampleB?.audio_seconds || 0;
  const catMeta = activeCase ? CATEGORIES.find((cat) => cat.id === activeCase.category) : null;
  const truncSample = [sampleA, sampleB].find((s) => s && s.completeness_flag === 'hard_truncated_510_phonemes');

  const formatCfgOpt = (cfg) => {
    const modeTag = VOICE_MODE_META[cfg.voiceMode] ? VOICE_MODE_META[cfg.voiceMode].shortLabel : '';
    return `${cfg.name} · ${modeTag}`;
  };

  return `
    <div class="ab-bar-wrap">
      <div class="ab-panel" role="region" aria-label="跨模型同题对比面板">
        <div class="ab-panel-head">
          <div class="ab-mode-switch" role="group" aria-label="选择对比方式">
            <button type="button" class="ab-mode-btn" data-ab-mode="models" aria-pressed="true">跨模型对比</button>
            ${
              voiceModeAvailable
                ? '<button type="button" class="ab-mode-btn" data-ab-mode="voices" aria-pressed="false">同模型多音色</button>'
                : ''
            }
          </div>
          <div class="ab-panel-player">
            ${
              sampleA
                ? `<button
                    type="button"
                    class="ab-play-pill"
                    data-play-track="${escapeHtml(sampleA.id)}"
                    data-play-url="${escapeHtml(sampleA.mp3_rel_path)}"
                    data-play-label="模型 A ${escapeHtml(cfgA.name)}"
                    aria-pressed="false"
                  ><span data-play-icon>${PLAY_SVG}</span>听 A (${formatDurationShort(sampleA.audio_seconds)})</button>`
                : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} 模型 A 未生成</button>`
            }
            ${
              sampleB
                ? `<button
                    type="button"
                    class="ab-play-pill"
                    data-play-track="${escapeHtml(sampleB.id)}"
                    data-play-url="${escapeHtml(sampleB.mp3_rel_path)}"
                    data-play-label="模型 B ${escapeHtml(cfgB.name)}"
                    aria-pressed="false"
                  ><span data-play-icon>${PLAY_SVG}</span>听 B (${formatDurationShort(sampleB.audio_seconds)})</button>`
                : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} 模型 B 未生成</button>`
            }
            <span class="time-code tabular" data-audio-time-tracks="${escapeHtml(trackIds)}" data-audio-default-dur="${defaultDur}">${defaultDur > 0 ? `0:00 / ${formatClock(defaultDur)}` : '--:--'}</span>
          </div>
        </div>

        <div class="ab-controls-grid ab-controls-grid--models">
          <div class="ab-field">
            <label class="ab-field-label" for="${idPrefix}-case-select">文本</label>
            <select id="${idPrefix}-case-select" class="glass-select" data-ab-case>
              ${state.nonCloneCases
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.id)}" ${c.id === activeCaseId ? 'selected' : ''}>${escapeHtml(formatCaseOptionLabel(c, 18))}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="ab-field">
            <label class="ab-field-label" for="${idPrefix}-model-a">模型 A</label>
            <select id="${idPrefix}-model-a" class="glass-select" data-ab-model="a">
              ${selectableConfigs
                .map(
                  (cfg) =>
                    `<option value="${escapeHtml(cfg.id)}" ${cfg.id === state.compareModelA ? 'selected' : ''}>${escapeHtml(formatCfgOpt(cfg))}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="ab-swap-col">
            <button type="button" class="ab-swap-btn" data-ab-swap aria-label="交换模型 A 与模型 B" title="交换模型 A / B">⇄</button>
          </div>

          <div class="ab-field">
            <label class="ab-field-label" for="${idPrefix}-model-b">模型 B</label>
            <select id="${idPrefix}-model-b" class="glass-select" data-ab-model="b">
              ${selectableConfigs
                .map(
                  (cfg) =>
                    `<option value="${escapeHtml(cfg.id)}" ${cfg.id === state.compareModelB ? 'selected' : ''}>${escapeHtml(formatCfgOpt(cfg))}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>

        <p class="audio-error-inline" data-audio-error-slot hidden></p>

        ${
          activeCase
            ? `
              <div class="ab-prompt-box">
                <div class="ab-prompt-head">
                  <span><strong>当前朗读原句</strong> · ${escapeHtml(catMeta ? catMeta.label : activeCase.category)}</span>
                  <span>A（${escapeHtml(cfgA ? `${cfgA.name} · ${cfgA.defaultVoice}` : '—')}）vs B（${escapeHtml(cfgB ? `${cfgB.name} · ${cfgB.defaultVoice}` : '—')}）</span>
                </div>
                <p class="ab-prompt-text">${escapeHtml(activeCase.text)}</p>
                ${truncSample ? renderCompletenessAlert(truncSample) : ''}
                ${renderAsr(sampleA, 'A')}${renderAsr(sampleB, 'B')}
                <div class="ab-prompt-meta">
                  <span>同句对比（具名试听，非人工盲听；双 ASR 仅作诊断）</span>
                  <span>证据编号：<code>${escapeHtml(activeCase.id)}</code></span>
                </div>
              </div>
            `
            : state.casesError
              ? `<p class="ab-status-caption">${escapeHtml(state.casesError)}</p>`
              : ''
        }
      </div>
    </div>
  `;
}

/* ==========================================================================
   View 1: Home (探索) — 选文本 → 选模型/音色 → 听 A/B
   ========================================================================== */

function renderHome() {
  document.title = 'Chinese TTS Bench — 听见模型的不同';
  const activeScene = HOME_SCENES.find((s) => s.id === state.homeSceneId) || HOME_SCENES[0];
  const sceneCases = state.nonCloneCases.filter((c) => activeScene.categories.includes(c.category));
  const previewCase = getNonCloneCaseById(activeScene.defaultCaseId) || sceneCases[0];

  const featuredConfigIds = [
    'qwen3-tts-1.7b-customvoice-gpu0',
    'cosyvoice-300m-sft-gpu2',
    'libra-tts-0.3b-gpu2',
    'kokoro-82m-gpu2',
    'voxcpm2-voicedesign-gpu3',
    'vibevoice-1.5b-native-gpu3',
  ];
  const featuredConfigs = featuredConfigIds
    .map((cid) => (state.snapshot ? state.snapshot.configs.find((c) => c.id === cid) : null))
    .filter(Boolean);

  appRoot.innerHTML = `
    <section class="hero-section">
      <div class="container hero-copy">
        <p class="eyebrow">中文开源语音模型横评 · 选文本 · 选模型或音色 · 直接听 A/B</p>
        <h1 class="hero-title">听见模型的不同。</h1>
        <p class="hero-subtitle">同一段文字。官方预设、无参考设计与随机声线分列试听。每个结论，都有依据。</p>
        <div class="hero-cta-row">
          <a href="#/leaderboard" class="btn-primary-pill">
            ${PLAY_SVG}
            浏览横评与 169 个官方音色
          </a>
          <a href="#/methodology" class="btn-text-link">了解评测方法 <span aria-hidden="true">›</span></a>
        </div>
      </div>

      <div class="wave-stage" aria-hidden="true">
        <div class="wave-canvas-wrap">
          <canvas id="hero-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
        </div>
      </div>

      <div class="container">
        ${renderCompareBar({ idPrefix: 'home-ab' })}
      </div>
    </section>

    <section class="wash-section" aria-labelledby="home-scene-heading">
      <div class="container">
        <div class="section-header-row">
          <h2 id="home-scene-heading" class="section-title">选一个场景，直接听。</h2>
          <a href="#/models" class="btn-text-link">全部 ${getCatalogModels().length || 26} 个项目 <span aria-hidden="true">↗</span></a>
        </div>

        <div class="scene-tablist" role="tablist" aria-label="无克隆评测场景切换" data-roving-tabs>
          ${HOME_SCENES.map(
            (scene) => `
              <button
                type="button"
                role="tab"
                class="scene-tab"
                id="scene-tab-${scene.id}"
                aria-selected="${scene.id === activeScene.id}"
                tabindex="${scene.id === activeScene.id ? '0' : '-1'}"
                data-home-scene="${scene.id}"
              >${escapeHtml(scene.label)}</button>
            `
          ).join('')}
        </div>

        <div role="tabpanel" aria-labelledby="scene-tab-${activeScene.id}">
          <div class="scene-summary-bar">
            <span>${escapeHtml(activeScene.description)}</span>
            ${
              previewCase
                ? `<span>当前试听句：「${escapeHtml(summarizePromptText(previewCase.text, 22))}」（本类 ${sceneCases.length} 句）</span>`
                : ''
            }
          </div>

          <div class="home-model-grid">
            ${featuredConfigs
              .map((cfg) => {
                const sample = previewCase ? getConfigDefaultSample(cfg.id, previewCase.id) : null;
                const modeMeta = VOICE_MODE_META[cfg.voiceMode] || VOICE_MODE_META.official_preset;
                return `
                  <article class="home-model-card">
                    <a href="#/models/${escapeHtml(cfg.modelSlug)}" class="home-model-left">
                      <span class="model-monogram" aria-hidden="true">${escapeHtml(cfg.monogram)}</span>
                      <div class="home-model-meta">
                        <h3>${escapeHtml(cfg.name)}</h3>
                        <p>${escapeHtml(modeMeta.shortLabel)} · ${escapeHtml(cfg.defaultVoice)}</p>
                        <p class="home-model-sub">${
                          sample
                            ? `${formatDurationShort(sample.audio_seconds)} · RTF ${sample.rtf}× · 查看双 ASR 对照`
                            : escapeHtml(cfg.generatedLabel)
                        }</p>
                      </div>
                    </a>
                    ${
                      sample
                        ? `<button
                            type="button"
                            class="play-btn-circle play-btn-circle--playable"
                            data-play-track="${escapeHtml(sample.id)}"
                            data-play-url="${escapeHtml(sample.mp3_rel_path)}"
                            data-play-label="${escapeHtml(cfg.name)} ${escapeHtml(sample.voice_id)}"
                            aria-pressed="false"
                            aria-label="播放 ${escapeHtml(cfg.name)} 试听样本"
                          >
                            <span data-play-icon>${PLAY_SVG}</span>
                          </button>`
                        : `<button type="button" class="play-btn-circle" disabled aria-label="音频未生成">${PLAY_SVG}</button>`
                    }
                  </article>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    </section>
  `;

  mountWaveEngine('hero-wave-canvas', 'hero');
  bindCompareBarEvents();
  bindHomeEvents();
}

function bindHomeEvents() {
  document.querySelectorAll('[data-home-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSceneId = btn.dataset.homeScene;
      state.homeSceneId = nextSceneId;
      const scene = HOME_SCENES.find((s) => s.id === nextSceneId);
      if (scene && scene.defaultCaseId) {
        state.selectedCaseId = scene.defaultCaseId;
      }
      renderCurrentRoute({ keepScroll: true });
      announce(`已切换至${scene ? scene.label : ''}场景`);
    });
  });

  bindRovingTabs();
}

/* ==========================================================================
   View 2: Model Catalog (#/models)
   ========================================================================== */

function renderCatalog() {
  document.title = '模型目录 | Chinese TTS Bench';
  const allModels = getCatalogModels();
  const playableCount = allModels.filter((m) => getModelTotalMp3Count(m.slug) > 0).length;
  const presetCount = allModels.filter((m) => m.non_clone_mode === 'official_preset').length;
  const designRandomCount = allModels.filter(
    (m) => m.non_clone_mode === 'reference_free_design' || m.non_clone_mode === 'reference_free_random'
  ).length;
  const holdPendingCount = allModels.filter((m) => m.hold_record || m.pending_record).length;
  const cloneToolCount = allModels.filter(
    (m) => m.non_clone_mode === 'clone_only' || m.non_clone_mode === 'tool_excluded'
  ).length;

  const q = state.catalogQuery.trim().toLowerCase();
  const filtered = allModels.filter((model) => {
    let matchFilter = true;
    if (state.catalogFilter === 'playable') {
      matchFilter = getModelTotalMp3Count(model.slug) > 0;
    } else if (state.catalogFilter === 'official_preset') {
      matchFilter = model.non_clone_mode === 'official_preset';
    } else if (state.catalogFilter === 'design_random') {
      matchFilter =
        model.non_clone_mode === 'reference_free_design' ||
        model.non_clone_mode === 'reference_free_random';
    } else if (state.catalogFilter === 'hold_pending') {
      matchFilter = Boolean(model.hold_record || model.pending_record);
    } else if (state.catalogFilter === 'clone_tool') {
      matchFilter = model.non_clone_mode === 'clone_only' || model.non_clone_mode === 'tool_excluded';
    }

    const matchQuery =
      !q ||
      model.name.toLowerCase().includes(q) ||
      (model.repo || '').toLowerCase().includes(q) ||
      (model.summary || '').toLowerCase().includes(q) ||
      (model.non_clone_label || '').toLowerCase().includes(q) ||
      (model.capability_labels || []).some((c) => c.toLowerCase().includes(q));
    return matchFilter && matchQuery;
  });

  const filters = [
    { id: 'all', label: `全部项目 (${allModels.length})` },
    { id: 'playable', label: `已有可听样本 (${playableCount})` },
    { id: 'official_preset', label: `官方预设音色 (${presetCount})` },
    { id: 'design_random', label: `无参考设计/随机 (${designRandomCount})` },
    { id: 'hold_pending', label: `隔离/暂缓/待测 (${holdPendingCount})` },
    { id: 'clone_tool', label: `仅克隆与工具 (${cloneToolCount})` },
  ];

  const fetchedDate = (state.catalog && state.catalog.fetched_at) || '2026-12-16';

  appRoot.innerHTML = `
    <section class="page-hero-band">
      <div class="accent-bg-canvas-wrap">
        <canvas id="catalog-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
      </div>
      <div class="container catalog-hero-inner">
        <p class="eyebrow">OPEN VOICE MODELS · NON-CLONE MATRIX ${escapeHtml(fetchedDate)}</p>
        <h1 class="page-title">找到适合你的声音模型。</h1>
        <p class="page-subtitle">区分官方预设音色、无参考设计/随机声线、隔离/暂缓/待测与仅克隆项目；进入详情直接试听样本与查看 AI 抽检。</p>

        <div class="search-box-wrap">
          <svg class="search-icon" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.8" />
            <path d="M13.6 13.6L17.2 17.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          <label class="visually-hidden" for="catalog-search-input">搜索模型或项目</label>
          <input
            id="catalog-search-input"
            type="search"
            class="search-input"
            placeholder="搜索模型、仓库或模式（如 Qwen、Libra、VoxCPM、VibeVoice、MOSS、OmniVoice）"
            value="${escapeHtml(state.catalogQuery)}"
          />
        </div>

        <div class="filter-pills" role="group" aria-label="按无克隆支持模式筛选">
          ${filters
            .map(
              (f) => `
                <button
                  type="button"
                  class="filter-pill"
                  data-catalog-filter="${f.id}"
                  aria-pressed="${state.catalogFilter === f.id}"
                >${escapeHtml(f.label)}</button>
              `
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="wash-section">
      <div class="container">
        <div class="section-header-row">
          <h2 class="section-title">开源项目目录</h2>
          <span class="tag-chip tag-chip--blue tabular">当前显示 ${filtered.length} / ${allModels.length} 个项目</span>
        </div>

        ${
          filtered.length === 0
            ? `
              <div class="surface-card" style="margin-top:20px;text-align:center;">
                <p style="margin:0;color:var(--ink-secondary);">没有匹配“${escapeHtml(state.catalogQuery)}”的项目。</p>
                <button type="button" class="btn-subtle-pill" id="reset-catalog-filter" style="margin-top:14px;">重置筛选条件</button>
              </div>
            `
            : `
              <div class="catalog-grid">
                ${filtered
                  .map((model) => {
                    const batches = getBatchesForSlug(model.slug);
                    const totalMp3s = getModelTotalMp3Count(model.slug);
                    const voices = getVoicesForSlug(model.slug);
                    const isTool = model.non_clone_mode === 'tool_excluded';
                    const isCloneOnly = model.non_clone_mode === 'clone_only';
                    const isPreset = model.non_clone_mode === 'official_preset';

                    let statusText = '待测';
                    let statusCls = '';
                    if (totalMp3s > 0) {
                      statusText = `可试听（${totalMp3s} 条 · 已转写）`;
                      statusCls = 'tag-chip--green';
                    } else if (model.quarantine_record) {
                      statusText = '当前不可用（缺陷隔离）';
                      statusCls = 'tag-chip--danger';
                    } else if (model.hold_record) {
                      statusText = '暂缓公开（许可待核）';
                      statusCls = 'tag-chip--warn';
                    } else if (model.pending_record) {
                      statusText = model.status_tag || '待测';
                      statusCls = 'tag-chip--warn';
                    } else if (isTool) {
                      statusText = '工具参考';
                    } else if (isCloneOnly) {
                      statusText = '本轮不支持';
                    }

                    let rowStatusHtml = '';
                    if (totalMp3s > 0) {
                      rowStatusHtml = `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ ${batches.length} 批共 ${totalMp3s} 条样本（含转写）</a>`;
                    } else if (model.quarantine_record) {
                      rowStatusHtml = `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ 缺陷隔离（零公开音频）</a>`;
                    } else if (model.hold_record) {
                      rowStatusHtml = `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ 许可复核暂缓（零音频）</a>`;
                    } else if (model.pending_record) {
                      rowStatusHtml = `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ 查看待测原因</a>`;
                    } else if (voices.length > 0) {
                      rowStatusHtml = `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ ${voices.length} 官方音色（未生成）</a>`;
                    } else if (isTool) {
                      rowStatusHtml = '<span class="catalog-row-val">→ 工具参考（不入榜）</span>';
                    } else if (isCloneOnly) {
                      rowStatusHtml = '<span class="catalog-row-val">→ 仅克隆（本轮不支持）</span>';
                    } else {
                      rowStatusHtml = '<span class="catalog-row-val">→ 无固定命名音色（待测）</span>';
                    }

                    return `
                      <article class="catalog-card" data-model-slug="${escapeHtml(model.slug)}">
                        <div class="catalog-card-top">
                          <span class="model-monogram" aria-hidden="true">${escapeHtml(model.monogram)}</span>
                          ${renderModelCardWaveSvg(model.slug)}
                        </div>
                        <div class="catalog-card-title-row">
                          <h3>${escapeHtml(model.name)}</h3>
                          <span class="tag-chip ${isTool || isCloneOnly ? 'tag-chip--tool' : isPreset ? 'tag-chip--green' : 'tag-chip--blue'}">${escapeHtml(model.non_clone_label)}</span>
                        </div>
                        <p class="catalog-card-desc">${escapeHtml(model.summary)}</p>
                        <div class="catalog-meta-strip tabular">
                          <span>GitHub ★ ${escapeHtml(formatStars(model.stars))}</span>
                          <span>·</span>
                          <span>最近推送 ${escapeHtml(model.pushed_at || '—')}</span>
                        </div>
                        <div class="catalog-rows">
                          <div class="catalog-row">
                            <span class="catalog-row-label">许可与来源</span>
                            <a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ ${escapeHtml(model.licenses && model.licenses.code ? model.licenses.code.split('（')[0] : '查看详情')}</a>
                          </div>
                          <div class="catalog-row">
                            <span class="catalog-row-label">试听状态</span>
                            ${rowStatusHtml}
                          </div>
                        </div>
                        <div class="catalog-card-footer">
                          <a href="#/models/${escapeHtml(model.slug)}" class="btn-text-link" style="min-height:36px;padding:0;">
                            进入试听 <span aria-hidden="true">›</span>
                          </a>
                          <span class="tag-chip ${statusCls}">${escapeHtml(statusText)}</span>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>
            `
        }

        <div class="catalog-notice-bar">
          <div class="catalog-notice-left">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="10" width="2.4" height="4" rx="1.2" fill="#0066FF" opacity="0.55" />
              <rect x="6.4" y="6" width="2.4" height="12" rx="1.2" fill="#0066FF" opacity="0.85" />
              <rect x="10.8" y="3" width="2.4" height="18" rx="1.2" fill="#0066FF" />
              <rect x="15.2" y="7" width="2.4" height="10" rx="1.2" fill="#0066FF" opacity="0.82" />
              <rect x="19.6" y="10" width="2.4" height="4" rx="1.2" fill="#0066FF" opacity="0.55" />
            </svg>
            <span><strong>目录收录与实测榜严格分开。</strong> 已完成双 ASR 转写，待人工复核，暂不排名。</span>
          </div>
          <a href="#/leaderboard" class="btn-text-link">前往横评榜 <span aria-hidden="true">›</span></a>
        </div>
      </div>
    </section>
  `;

  mountWaveEngine('catalog-wave-canvas', 'accent');

  const input = document.getElementById('catalog-search-input');
  if (input) {
    input.addEventListener('input', (e) => {
      state.catalogQuery = e.target.value;
      renderCatalog();
      const restored = document.getElementById('catalog-search-input');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });
  }

  document.querySelectorAll('[data-catalog-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catalogFilter = btn.dataset.catalogFilter;
      renderCatalog();
      announce(`已筛选：${btn.textContent}`);
    });
  });

  const resetBtn = document.getElementById('reset-catalog-filter');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.catalogQuery = '';
      state.catalogFilter = 'all';
      renderCatalog();
    });
  }
}

/* ==========================================================================
   View 3: Model Detail (#/models/:slug) — 先试听样本/音色，再看 AI 抽检与次级「测试与来源」
   ========================================================================== */

function renderModelDetail(slug) {
  const model = getCatalogModelBySlug(slug);
  if (!model) {
    appRoot.innerHTML = `<section class="wash-section"><div class="container"><div class="surface-card"><p>目录数据尚未加载完成。</p></div></div></section>`;
    return;
  }

  document.title = `${model.name} | Chinese TTS Bench`;
  const isTool = model.non_clone_mode === 'tool_excluded';
  const isCloneOnly = model.non_clone_mode === 'clone_only';

  const modelBatches = getBatchesForSlug(model.slug);
  const selectedConfigId =
    state.detailConfigBySlug[model.slug] || (modelBatches[0] && modelBatches[0].config_id) || null;
  const activeBatch = modelBatches.find((b) => b.config_id === selectedConfigId) || modelBatches[0] || null;

  const catCases = getCasesByCategory(state.detailCategory);
  let activeCase = catCases.find((c) => c.id === state.detailCaseId) || catCases[0] || state.nonCloneCases[0];
  if (activeCase) state.detailCaseId = activeCase.id;

  const activeSample = activeBatch && activeCase ? getConfigDefaultSample(activeBatch.config_id, activeCase.id) : null;
  const allModelVoices = getVoicesForSlug(model.slug);
  const generatedVoiceCount = allModelVoices.filter((v) => v.audio_status === 'generated').length;
  const activeVoiceLang =
    state.detailVoiceLangBySlug[model.slug] ||
    (generatedVoiceCount > 0 && generatedVoiceCount < allModelVoices.length ? 'zh' : 'all');
  const filteredModelVoices = allModelVoices.filter((v) => {
    if (activeVoiceLang === 'zh') return v.zh_applicable;
    if (activeVoiceLang === 'other') return !v.zh_applicable;
    return true;
  });

  const sharedVoiceCases = ['clarity-01', 'prosody-01'];

  // Concise availability / provenance notices (NO big yellow internal archival logs!)
  let statusNoticeHtml = '';
  if (model.quarantine_record) {
    statusNoticeHtml += `
      <div class="quarantine-banner" role="alert">
        <h3>已修复声道拼接问题，旧批次仍隔离</h3>
        <p>旧脚本把左右声道首尾相接，造成重复。下方 25 题均为声道均值下混后重新生成的样本。</p>
      </div>
    `;
  } else if (model.hold_record) {
    statusNoticeHtml += `
      <div class="hold-banner" role="note">
        <h3>当前暂缓公开音频：内置 Codec 许可条款待核</h3>
        <p>模型主干为 Apache-2.0，但内置声学编解码器采用 Boson Higgs Audio 2 Community License（Meta Llama 3 衍生），完成条款复核前不公开试听音频。</p>
      </div>
    `;
  } else if (model.pending_record) {
    statusNoticeHtml += `
      <div class="hold-banner" role="note">
        <h3>尚未运行（${escapeHtml(model.status_tag || '待测')}）</h3>
        <p>${escapeHtml(model.pending_record.reason)}</p>
      </div>
    `;
  }
  if (model.slug === 'vibevoice') {
    statusNoticeHtml += `
      <div class="provenance-banner" role="note">
        <h3>来源提示：Transformers 社区转换版 Checkpoint</h3>
        <p>本页实测权重为社区转换版 <code>vibevoice/VibeVoice-1.5B-hf</code>（MIT），采用无参考纯文本生成，不代表上游原作者官方中文能力宣称。</p>
      </div>
    `;
  }

  const prov = (activeBatch && activeBatch.provenance) || model.provenance || null;
  const rtfShort =
    activeBatch && activeBatch.summary
      ? `${activeBatch.summary.base25_rtf_median ?? activeBatch.summary.base25_rtf_median_cpu}×${activeBatch.model_slug === 'kokoro' ? '（含截断影响）' : ''}`
      : model.quarantine_record
        ? '已隔离'
        : '—';
  const vramShort =
    activeBatch && activeBatch.device !== 'cpu' && activeBatch.summary && activeBatch.summary.peak_allocated_gb != null
      ? `${activeBatch.summary.peak_allocated_gb} GB`
      : activeBatch && activeBatch.device === 'cpu'
        ? 'CPU（无显存占用）'
        : '—';
  const currentOneLineStatus = activeBatch
    ? `25/25 题可试听 · 双 ASR 已完成 · 待人工听审`
    : model.quarantine_record
      ? '旧批次已隔离，重测数据未载入'
      : model.hold_record
        ? '内置 Codec 许可待核 · 暂缓公开音频'
        : model.pending_record
          ? `${model.status_tag || '待测'} · 尚未生成音频`
          : isTool
            ? '工具参考 · 不参与模型排行'
            : isCloneOnly
              ? '仅克隆模式 · 本轮不支持'
              : '待测';

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:18px;">
      <div class="container">
        <nav class="breadcrumb" aria-label="面包屑导航">
          <a href="#/models">模型目录</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">${escapeHtml(model.name)}</span>
        </nav>

        <div class="detail-hero">
          <div>
            <p class="eyebrow">${escapeHtml(model.non_clone_label)}${model.stars ? ` · ★ ${escapeHtml(formatStars(model.stars))}` : ''}</p>
            <h1 class="page-title">${escapeHtml(model.name)}</h1>
            <p class="page-subtitle" style="margin-inline:0;">${escapeHtml(model.summary)}</p>

            ${
              modelBatches.length > 1
                ? `<div class="variant-switcher" role="group" aria-label="切换实测版本">
                    ${modelBatches
                      .map(
                        (b) => `
                          <button
                            type="button"
                            class="variant-btn"
                            data-detail-config="${escapeHtml(b.config_id)}"
                            aria-pressed="${activeBatch && b.config_id === activeBatch.config_id}"
                          >${escapeHtml(b.model_label)}${b.device === 'cpu' ? ' (CPU)' : ''}</button>
                        `
                      )
                      .join('')}
                  </div>`
                : ''
            }

            <div class="detail-actions">
              ${
                activeBatch
                  ? `<button type="button" class="btn-primary-pill" id="detail-add-compare">
                      ${PLAY_SVG}
                      加入同题 A/B 对比
                    </button>`
                  : ''
              }
              <a href="${escapeHtml(model.repo_url)}" target="_blank" rel="noopener noreferrer" class="btn-subtle-pill">
                上游仓库 <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>

          <div class="detail-accent-wrap">
            <canvas id="detail-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
          </div>
        </div>
      </div>
    </section>

    <section class="wash-section">
      <div class="container detail-grid">
        <div>
          ${statusNoticeHtml}

          <article class="surface-card" style="margin-bottom:20px;">
            <div class="section-header-row" style="margin-bottom:14px;">
              <h2 style="margin:0;">25 题文本试听</h2>
              <span class="tag-chip ${activeBatch ? 'tag-chip--green' : ''} tabular">
                ${activeBatch ? '25/25 可试听 · 待人工听审' : '暂无公开音频'}
              </span>
            </div>

            ${
              isTool || isCloneOnly
                ? `<p style="margin:0;font-size:14px;color:var(--ink-secondary);">${escapeHtml(model.non_clone_note)}</p>`
                : `
                  <div class="category-pills" role="group" aria-label="按文本类型筛选">
                    ${ACTIVE_NON_CLONE_CATEGORIES.map((cat) => {
                      const hasTruncInCat =
                        activeBatch &&
                        getCasesByCategory(cat.id).some((c) => {
                          const s = getConfigDefaultSample(activeBatch.config_id, c.id);
                          return s && s.completeness_flag === 'hard_truncated_510_phonemes';
                        });
                      return `
                        <button
                          type="button"
                          class="cat-pill"
                          data-detail-cat="${cat.id}"
                          aria-pressed="${cat.id === state.detailCategory}"
                        >${escapeHtml(cat.shortLabel)} (${cat.expectedCount})${hasTruncInCat ? ' ⚠' : ''}</button>
                      `;
                    }).join('')}
                  </div>

                  <div class="evidence-box">
                    <div class="evidence-top-row">
                      <div class="ab-field" style="flex:1;min-width:220px;">
                        <label class="ab-field-label" for="detail-case-select">选择朗读文本</label>
                        <select id="detail-case-select" class="glass-select">
                          ${catCases
                            .map((c) => {
                              const s = activeBatch ? getConfigDefaultSample(activeBatch.config_id, c.id) : null;
                              const suffix =
                                s && s.completeness_flag === 'hard_truncated_510_phonemes'
                                  ? ' ⚠ 510音素截断'
                                  : '';
                              return `<option value="${escapeHtml(c.id)}" ${activeCase && c.id === activeCase.id ? 'selected' : ''}>${escapeHtml(formatCaseOptionLabel(c, 22))}${suffix}</option>`;
                            })
                            .join('')}
                        </select>
                      </div>
                      ${
                        activeSample && activeSample.completeness_flag === 'hard_truncated_510_phonemes'
                          ? '<span class="truncation-badge">⚠ 510 音素硬截断</span>'
                          : ''
                      }
                    </div>

                    <div class="prompt-well prompt-well--scrollable">${escapeHtml(activeCase ? activeCase.text : '题库加载中…')}</div>

                    ${renderCompletenessAlert(activeSample)}

                    <div class="audio-disabled-bar ${activeSample ? 'audio-playable-bar' : ''}">
                      ${
                        activeSample
                          ? `<button
                              type="button"
                              class="play-btn-circle play-btn-circle--blue play-btn-circle--playable"
                              data-play-track="${escapeHtml(activeSample.id)}"
                              data-play-url="${escapeHtml(activeSample.mp3_rel_path)}"
                              data-play-label="${escapeHtml(activeBatch.model_label)} · ${escapeHtml(activeSample.voice_id)}"
                              aria-pressed="false"
                              aria-label="播放当前文本试听"
                            >
                              <span data-play-icon>${PLAY_SVG}</span>
                            </button>`
                          : `<button
                              type="button"
                              class="play-btn-circle play-btn-circle--blue"
                              disabled
                              aria-label="当前文本无公开音频"
                            >
                              ${PLAY_SVG}
                            </button>`
                      }
                      ${renderStaticBars(WIDE_BAR_HEIGHTS, true)}
                      <span
                        class="time-code tabular"
                        ${
                          activeSample
                            ? `data-audio-time-tracks="${escapeHtml(activeSample.id)}" data-audio-default-dur="${activeSample.audio_seconds}"`
                            : ''
                        }
                      >${activeSample ? `0:00 / ${formatClock(activeSample.audio_seconds)}` : '--:--'}</span>
                    </div>
                    <p class="audio-error-inline" data-audio-error-slot hidden></p>
                    <div class="ab-prompt-meta">
                      <span>${
                        activeSample
                          ? `当前声线：<code>${escapeHtml(activeSample.voice_id)}</code> · 时长 ${activeSample.audio_seconds}s · RTF ${activeSample.rtf}×`
                          : '当前配置暂无公开试听音频。'
                      }</span>
                      <span>${activeCase ? `证据编号：<code>${escapeHtml(activeCase.id)}</code>` : ''}</span>
                    </div>

                    ${renderAsr(activeSample)}
                    ${
                      activeSample
                        ? `<details class="audit-secondary-details">
                            <summary>本题观察点与样本哈希</summary>
                            <div class="audit-evidence-foot tabular" style="margin-top:6px;">
                              观察点：${escapeHtml((activeCase && activeCase.notes) || '—')}<br />
                              MP3 SHA256：<code>${escapeHtml(activeSample.mp3_sha256.slice(0, 16))}</code>${activeSample.wav_sha256 ? ` · WAV：<code>${escapeHtml(activeSample.wav_sha256.slice(0, 16))}</code>` : ''} · seed <code>${escapeHtml(activeSample.seed)}</code>
                            </div>
                          </details>`
                        : ''
                    }
                  </div>
                `
            }
          </article>

          ${
            allModelVoices.length > 0
              ? `
                <article class="surface-card detail-history-card">
                  <div class="section-header-row" style="margin-bottom:8px;">
                    <h2 style="margin:0;">官方预设音色（${allModelVoices.length} 个）</h2>
                    <span class="tag-chip ${generatedVoiceCount > 0 ? 'tag-chip--green' : ''}">
                      ${
                        generatedVoiceCount > 0
                          ? `已测 ${generatedVoiceCount} 个可听 · 其余 ${allModelVoices.length - generatedVoiceCount} 个未生成`
                          : '音频未生成'
                      }
                    </span>
                  </div>
                  <div class="category-pills" role="group" aria-label="按语言筛选官方音色" style="margin-top:10px;">
                    <button type="button" class="cat-pill" data-detail-vlang="zh" aria-pressed="${activeVoiceLang === 'zh'}">中文/方言适用 (${allModelVoices.filter((v) => v.zh_applicable).length})</button>
                    <button type="button" class="cat-pill" data-detail-vlang="all" aria-pressed="${activeVoiceLang === 'all'}">全部 (${allModelVoices.length})</button>
                    <button type="button" class="cat-pill" data-detail-vlang="other" aria-pressed="${activeVoiceLang === 'other'}">其他语言 (${allModelVoices.filter((v) => !v.zh_applicable).length})</button>
                  </div>
                  <div class="detail-history-list">
                    ${filteredModelVoices
                      .map((v) => {
                        const voiceSamples = sharedVoiceCases
                          .map((cid) =>
                            activeBatch
                              ? getConfigVoiceSample(activeBatch.config_id, v.voice_id, cid)
                              : getModelVoiceSample(model.slug, v.voice_id, cid)
                          )
                          .filter(Boolean);
                        return `
                          <div class="detail-history-item">
                            <div class="detail-history-top">
                              <div>
                                <strong><code>${escapeHtml(v.voice_id)}</code></strong>
                                <span class="tag-chip ${v.dialect_excluded_from_mandarin ? 'tag-chip--warn' : v.zh_applicable ? 'tag-chip--green' : ''}" style="margin-left:6px;">${escapeHtml(v.language)}</span>
                              </div>
                              ${
                                voiceSamples.length > 0
                                  ? `<div class="voice-play-group">
                                      ${voiceSamples
                                        .map(
                                          (vs) => `
                                            <button
                                              type="button"
                                              class="lb-audio-playable lb-audio-playable--compact"
                                              data-play-track="${escapeHtml(vs.id)}"
                                              data-play-url="${escapeHtml(vs.mp3_rel_path)}"
                                              data-play-label="${escapeHtml(activeBatch ? activeBatch.model_label : model.name)} ${escapeHtml(v.voice_id)}"
                                              aria-pressed="false"
                                            >
                                              <span data-play-icon>${PLAY_SVG}</span>
                                              ${escapeHtml(formatShortVoiceCaseLabel(vs.case_id))} (${formatDurationShort(vs.audio_seconds)})
                                            </button>
                                          `
                                        )
                                        .join('')}
                                    </div>`
                                  : `<button type="button" class="lb-audio-disabled" disabled aria-label="${escapeHtml(v.voice_id)} 未生成">
                                      ${PLAY_SVG}
                                      未生成
                                    </button>`
                              }
                            </div>
                            <p style="margin:0;font-size:13px;color:var(--ink-secondary);">${escapeHtml(v.description)}</p>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </article>
              `
              : `
                <article class="surface-card" style="margin-bottom:20px;">
                  <div class="section-header-row" style="margin-bottom:6px;">
                    <h2 style="margin:0;font-size:18px;">声线模式说明</h2>
                    <span class="tag-chip tag-chip--blue">${escapeHtml(model.non_clone_label)}</span>
                  </div>
                  <p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">
                    ${
                      activeBatch && activeBatch.voice_design_descriptor
                        ? `无固定官方音色名；采用固定文本描述 <code>${escapeHtml(activeBatch.voice_design_descriptor)}</code> 生成。`
                        : activeBatch && activeBatch.voice_mode === 'reference_free_random'
                          ? `无固定官方音色名；采用无参考原生随机声线（冻结 seed）生成。`
                          : escapeHtml(model.non_clone_note)
                    }
                  </p>
                </article>
              `
          }

          ${renderControls(activeBatch)}
          ${activeBatch ? renderAiAuditCard(activeBatch) : ''}
        </div>

        <aside class="surface-card">
          <h2>概览与关键指标</h2>
          <ul class="kv-list tabular">
            <li class="kv-row"><span class="kv-key">生成模式</span><span class="kv-val">${escapeHtml(model.non_clone_label)}</span></li>
            <li class="kv-row"><span class="kv-key">默认声线</span><span class="kv-val"><code>${escapeHtml(activeBatch ? activeBatch.default_voice : allModelVoices[0] ? allModelVoices[0].voice_id : '—')}</code></span></li>
            <li class="kv-row"><span class="kv-key">中位速度 (RTF)</span><span class="kv-val">${escapeHtml(rtfShort)}</span></li>
            <li class="kv-row"><span class="kv-key">峰值显存</span><span class="kv-val">${escapeHtml(vramShort)}</span></li>
            <li class="kv-row"><span class="kv-key">双 ASR / 人工盲听</span><span class="kv-val">${activeBatch ? "已完成 / 待听审" : "—"}</span></li>
          </ul>

          <div class="info-callout" style="margin-top:14px;">
            ${escapeHtml(currentOneLineStatus)}
          </div>

          <details class="source-details">
            <summary>测试与来源（许可 · 版本 · 硬件 · 哈希）</summary>
            <ul class="provenance-kv">
              <li><strong>代码许可</strong><span>${escapeHtml((model.licenses && model.licenses.code) || '待核')}</span></li>
              <li><strong>权重与 Codec 许可</strong><span>${escapeHtml((model.licenses && model.licenses.weights) || '待核')}${prov && (prov.codec_source || prov.codec_license) ? `；Codec：${escapeHtml(prov.codec_source || prov.codec_license)}` : ''}</span></li>
              <li><strong>衍生音频边界</strong><span>${escapeHtml((model.licenses && model.licenses.output) || '待核')}</span></li>
              ${
                activeBatch
                  ? `<li><strong>测试硬件与批次</strong><span>${escapeHtml(activeBatch.hardware_label)} · <code>${escapeHtml(activeBatch.batch_id)}</code> · seed <code>${escapeHtml(activeBatch.seed)}</code></span></li>`
                  : ''
              }
              ${
                prov && (prov.weights_revision || prov.weights_checkpoints)
                  ? `<li><strong>固定 Revision / 权重哈希</strong><span>${escapeHtml(prov.weights_revision || (Array.isArray(prov.weights_checkpoints) ? prov.weights_checkpoints.join('；') : ''))}</span></li>`
                  : ''
              }
              ${
                model.preserved_cpu_status
                  ? `<li><strong>CPU 批次记录</strong><span>23/25 · 2 项超时（narration-02 / narration-03）</span></li>`
                  : ''
              }
              ${
                model.quarantine_record
                  ? `<li><strong>隔离记录详情</strong><span>GPU2 ${escapeHtml(model.quarantine_record.generated_count)}；${escapeHtml(model.quarantine_record.secondary_model_note || '')}</span></li>`
                  : ''
              }
              <li>
                <strong>上游链接</strong>
                <span>
                  <a href="${escapeHtml(model.repo_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);">代码仓库 ↗</a> ·
                  <a href="${escapeHtml(model.weights_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);">权重页 ↗</a> ·
                  <a href="#/methodology" style="color:var(--accent);">评测方法 ↗</a>
                </span>
              </li>
            </ul>
          </details>
        </aside>
      </div>
    </section>
  `;

  mountWaveEngine('detail-wave-canvas', 'accent', model.slug);

  document.querySelectorAll('[data-detail-config]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.detailConfigBySlug[model.slug] = btn.dataset.detailConfig;
      renderModelDetail(model.slug);
    });
  });

  document.querySelectorAll('[data-detail-vlang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.detailVoiceLangBySlug[model.slug] = btn.dataset.detailVlang;
      renderModelDetail(model.slug);
    });
  });

  const addCompareBtn = document.getElementById('detail-add-compare');
  if (addCompareBtn && activeBatch) {
    addCompareBtn.addEventListener('click', () => {
      state.compareModelA = activeBatch.config_id;
      state.abMode = 'models';
      window.location.hash = '#/leaderboard';
    });
  }

  document.querySelectorAll('[data-detail-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.detailCategory = btn.dataset.detailCat;
      const list = getCasesByCategory(state.detailCategory);
      if (list[0]) state.detailCaseId = list[0].id;
      renderModelDetail(model.slug);
    });
  });

  const caseSel = document.getElementById('detail-case-select');
  if (caseSel) {
    caseSel.addEventListener('change', (e) => {
      state.detailCaseId = e.target.value;
      renderModelDetail(model.slug);
    });
  }

  bindRovingTabs();
  syncAudioDomState();
}

/* ==========================================================================
   View 4: Leaderboard & Official Voices (#/leaderboard)
   ========================================================================== */

function renderOfficialVoicesSection() {
  const allVoices = getAllOfficialVoices();
  const zhCount = allVoices.filter((v) => v.zh_applicable).length;
  const otherCount = allVoices.length - zhCount;
  const generatedCount = allVoices.filter((v) => v.audio_status === 'generated').length;
  const sharedCases = ['clarity-01', 'prosody-01'];
  const activeVoiceCase = sharedCases.includes(state.voiceDirCaseId) ? state.voiceDirCaseId : sharedCases[0];
  state.voiceDirCaseId = activeVoiceCase;
  const activeCaseObj = getNonCloneCaseById(activeVoiceCase);

  const modelGroups = [
    { slug: 'all', label: `全部模型 (${allVoices.length})` },
    ...Array.from(new Set(allVoices.map((v) => v.model_slug)), (slug) => ({
      slug,
      label: `${getCatalogModelBySlug(slug)?.name || slug} (${allVoices.filter((v) => v.model_slug === slug).length})`,
    })),
  ];

  const filtered = allVoices.filter((v) => {
    if (state.voiceModelFilter !== 'all' && v.model_slug !== state.voiceModelFilter) return false;
    if (state.voiceLangFilter === 'zh') return v.zh_applicable;
    if (state.voiceLangFilter === 'other') return !v.zh_applicable;
    return true;
  });

  return `
    <section class="history-archive-section" aria-labelledby="official-voices-heading">
      <div class="container">
        <div class="section-header-row">
          <h2 id="official-voices-heading" class="section-title">官方预设音色目录（已核实）</h2>
          <span class="tag-chip tag-chip--blue tabular">共 ${allVoices.length} 个官方预设 · ${generatedCount} 个可听（其余 ${allVoices.length - generatedCount} 个外语未生成）</span>
        </div>

        <div class="history-case-bar" style="flex-direction:column;align-items:stretch;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div class="filter-pills" role="group" aria-label="按模型筛选官方预设音色" style="margin-top:0;justify-content:flex-start;">
              ${modelGroups
                .map(
                  (mg) =>
                    `<button type="button" class="filter-pill" data-voice-model="${mg.slug}" aria-pressed="${state.voiceModelFilter === mg.slug}">${escapeHtml(mg.label)}</button>`
                )
                .join('')}
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <label for="voice-dir-case-select" style="font-size:13px;color:var(--ink-secondary);font-weight:700;">文本：</label>
              <select id="voice-dir-case-select" class="glass-select">
                ${sharedCases
                  .map((cid) => {
                    const c = getNonCloneCaseById(cid);
                    return `<option value="${escapeHtml(cid)}" ${cid === activeVoiceCase ? 'selected' : ''}>${escapeHtml(formatCaseOptionLabel(c, 16))}</option>`;
                  })
                  .join('')}
              </select>
            </div>
          </div>

          <div class="filter-pills" role="group" aria-label="按语言筛选官方预设音色" style="margin-top:0;justify-content:flex-start;">
            <button type="button" class="filter-pill" data-voice-lang="zh" aria-pressed="${state.voiceLangFilter === 'zh'}">中文/方言适用 (${zhCount})</button>
            <button type="button" class="filter-pill" data-voice-lang="all" aria-pressed="${state.voiceLangFilter === 'all'}">全部语言 (${allVoices.length})</button>
            <button type="button" class="filter-pill" data-voice-lang="other" aria-pressed="${state.voiceLangFilter === 'other'}">其他语言 (${otherCount})</button>
          </div>
        </div>

        ${
          activeCaseObj
            ? `<p class="history-text-quote"><strong>当前原句</strong>（<code>${escapeHtml(activeCaseObj.id)}</code>）：${escapeHtml(activeCaseObj.text)}</p>`
            : ''
        }

        <div class="lb-table-shell" role="region" aria-label="已核实官方预设音色列表" tabindex="0">
          <table class="lb-table">
            <caption class="visually-hidden">已核实官方预设音色列表</caption>
            <thead>
              <tr>
                <th scope="col">音色 ID</th>
                <th scope="col">所属模型</th>
                <th scope="col">语言 / 适用性</th>
                <th scope="col">同句试听</th>
                <th scope="col" style="text-align:center;">来源</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map((v) => {
                  const matchingBatches = getBatchesForSlug(v.model_slug);
                  const playableList = matchingBatches
                    .map((b) => {
                      const s = getConfigVoiceSample(b.config_id, v.voice_id, activeVoiceCase);
                      if (!s) return null;
                      const shortTag =
                        b.config_id.includes('0.6b')
                          ? '0.6B GPU'
                          : b.config_id.includes('1.7b')
                            ? '1.7B GPU'
                            : b.device === 'cpu'
                              ? 'CPU'
                              : 'GPU';
                      return { sample: s, shortTag, batchLabel: b.model_label };
                    })
                    .filter(Boolean);

                  return `
                    <tr>
                      <th scope="row">
                        <div class="lb-model-name"><code>${escapeHtml(v.voice_id)}</code></div>
                        <span class="lb-model-lic">${escapeHtml(v.description)}</span>
                      </th>
                      <td data-label="所属模型">
                        <a href="#/models/${escapeHtml(v.model_slug)}" style="font-weight:600;color:var(--accent);">${escapeHtml(v.model_name)} ↗</a>
                      </td>
                      <td data-label="语言">
                        <span class="tag-chip ${v.dialect_excluded_from_mandarin ? 'tag-chip--warn' : v.zh_applicable ? 'tag-chip--green' : ''}">${escapeHtml(v.language)}</span>
                      </td>
                      <td data-label="同句试听">
                        ${
                          playableList.length > 0
                            ? `<div class="voice-play-group">
                                ${playableList
                                  .map(
                                    ({ sample, shortTag, batchLabel }) => `
                                      <button
                                        type="button"
                                        class="lb-audio-playable lb-audio-playable--compact"
                                        data-play-track="${escapeHtml(sample.id)}"
                                        data-play-url="${escapeHtml(sample.mp3_rel_path)}"
                                        data-play-label="${escapeHtml(batchLabel)} ${escapeHtml(v.voice_id)}"
                                        aria-pressed="false"
                                      >
                                        <span data-play-icon>${PLAY_SVG}</span>
                                        ${escapeHtml(shortTag)} (${formatDurationShort(sample.audio_seconds)})
                                      </button>
                                    `
                                  )
                                  .join('')}
                              </div>`
                            : `<button type="button" class="lb-audio-disabled" disabled aria-label="${escapeHtml(v.voice_id)} 未生成">
                                ${PLAY_SVG}
                                未生成
                              </button>`
                        }
                      </td>
                      <td data-label="上游来源" style="text-align:center;">
                        <a href="${escapeHtml(v.source_url)}" target="_blank" rel="noopener noreferrer" class="lb-detail-link" aria-label="查看 ${escapeHtml(v.voice_id)} 上游文档">↗</a>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function renderLeaderboard() {
  document.title = '无克隆横评榜与官方音色 | Chinese TTS Bench';
  const viewObj = BENCHMARK_VIEWS[state.lbView] || BENCHMARK_VIEWS.resources;
  const activeMetric =
    viewObj.metrics.find((m) => m.id === state.lbMetric) || viewObj.metrics[0];
  state.lbMetric = activeMetric.id;

  const allConfigs = state.snapshot ? state.snapshot.configs : [];
  const visibleConfigs = allConfigs.filter((cfg) => {
    const condOk = state.lbCondition === 'all' || cfg.conditionId === state.lbCondition;
    const modeOk = state.lbVoiceMode === 'all' || cfg.voiceMode === state.lbVoiceMode;
    return condOk && modeOk;
  });

  const comparableCount = getComparableCount(visibleConfigs, viewObj.id, activeMetric.id, state.lbCondition);
  const posterAllowed = comparableCount >= MIN_POSTER_CONFIGS;
  const activeCondObj = PROTOCOL_CONDITIONS.find((c) => c.id === state.lbCondition) || PROTOCOL_CONDITIONS[0];
  const activeCaseObj = getNonCloneCaseById(state.selectedCaseId);

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:28px;">
      <div class="container">
        <div class="lb-hero">
          <div>
            <h1 class="page-title">按你的标准，比较。</h1>
            <p class="page-subtitle" style="margin-inline:0;">已接入 <strong>13 个 RTX 3090 GPU 配置</strong>与 <strong>Kokoro CPU 批</strong>；官方预设、无参考设计与随机声线严格分列，暂不排名。</p>
          </div>
          <div class="lb-accent-wrap">
            <canvas id="lb-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
          </div>
        </div>

        ${renderCompareBar({ idPrefix: 'lb-ab' })}
      </div>
    </section>

    <section class="wash-section">
      <div class="container">
        <div class="lb-controls-header">
          <div>
            <h2 class="section-title">无克隆基础横评榜（14 个配置 · 暂不排名）</h2>
          </div>

          <div class="view-segment" role="tablist" aria-label="指标来源维度切换" data-roving-tabs>
            ${Object.values(BENCHMARK_VIEWS)
              .map(
                (v) => `
                  <button
                    type="button"
                    role="tab"
                    class="view-seg-btn"
                    aria-selected="${v.id === viewObj.id}"
                    tabindex="${v.id === viewObj.id ? '0' : '-1'}"
                    data-lb-view="${v.id}"
                  >${escapeHtml(v.label)}</button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="lb-filter-row">
          <div class="lb-filter-left">
            <label class="visually-hidden" for="lb-metric-select">选择单一对比指标</label>
            <select id="lb-metric-select" class="glass-select">
              ${viewObj.metrics
                .map(
                  (m) =>
                    `<option value="${escapeHtml(m.id)}" ${m.id === activeMetric.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`
                )
                .join('')}
            </select>

            <label class="visually-hidden" for="lb-cond-select">按硬件条件筛选</label>
            <select id="lb-cond-select" class="glass-select">
              ${PROTOCOL_CONDITIONS.map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${c.id === state.lbCondition ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
              ).join('')}
            </select>

            <label class="visually-hidden" for="lb-mode-select">按无克隆模式筛选</label>
            <select id="lb-mode-select" class="glass-select">
              ${VOICE_MODE_FILTERS.map(
                (f) =>
                  `<option value="${escapeHtml(f.id)}" ${f.id === state.lbVoiceMode ? 'selected' : ''}>${escapeHtml(f.label)}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <p style="margin:12px 0 0;font-size:13px;color:var(--ink-secondary);">
          <span class="source-badge" style="margin-left:0;margin-right:6px;">${escapeHtml(viewObj.sourceTag)}</span>
          ${escapeHtml(activeMetric.note)}
          · 当前筛选「${escapeHtml(activeCondObj.label)}」共显示 <strong>${visibleConfigs.length}</strong> 项配置。
        </p>

        <div class="lb-table-shell" role="region" aria-label="无克隆基础横评榜主表" tabindex="0">
          <table class="lb-table">
            <caption class="visually-hidden">
              ${escapeHtml(activeMetric.label)} 无克隆基础横评表
            </caption>
            <thead>
              <tr>
                <th scope="col" style="width:52px;"><span class="visually-hidden">选择对比</span></th>
                <th scope="col">配置与无克隆模式</th>
                <th scope="col">默认声线 / 描述</th>
                <th scope="col">生成状态与硬件</th>
                <th scope="col">
                  ${escapeHtml(activeMetric.label)}
                </th>
                <th scope="col">同句试听（${escapeHtml(activeCaseObj ? getCategoryShortLabel(activeCaseObj.category) : state.selectedCaseId)}）</th>
                <th scope="col" style="width:68px;text-align:center;">详情</th>
              </tr>
            </thead>
            <tbody>
              ${visibleConfigs
                .map((cfg) => {
                  const statusInfo = STATUS_META[cfg.status] || STATUS_META.not_run;
                  const modeMeta = VOICE_MODE_META[cfg.voiceMode] || VOICE_MODE_META.official_preset;
                  const isChecked =
                    cfg.hasAudio && (cfg.id === state.compareModelA || cfg.id === state.compareModelB);
                  const val =
                    cfg.metrics &&
                    cfg.metrics[viewObj.id] &&
                    cfg.metrics[viewObj.id][activeMetric.id];
                  const rowSample = cfg.hasAudio ? getConfigDefaultSample(cfg.id, state.selectedCaseId) : null;

                  let metricCellHtml = '—';
                  if (cfg.status === 'quarantined') {
                    metricCellHtml = '已隔离<span class="rtf-caveat-inline">声道拼接缺陷，不计排名</span>';
                  } else if (cfg.status === 'held_license') {
                    metricCellHtml = '暂缓公开<span class="rtf-caveat-inline">Codec 条款待核</span>';
                  } else if (val !== null && val !== undefined) {
                    const counts = cfg.batch?.diagnostics?.counts?.[activeMetric.id];
                    let caveat = counts ? `<span class="rtf-caveat-inline">${counts.join(' / ')}</span>` : '';
                    if (viewObj.id === 'resources' && activeMetric.id === 'rtf_median') {
                      if (cfg.modelSlug === 'kokoro') {
                        caveat = `<span class="rtf-caveat-inline">${cfg.device === 'cpu' ? 'CPU 8 线程' : 'RTX 3090'} · 受 510 音素硬截断影响</span>`;
                      } else {
                        caveat = `<span class="rtf-caveat-inline">${escapeHtml(cfg.conditionLabel)}</span>`;
                      }
                    } else if (viewObj.id === 'resources' && activeMetric.id === 'peak_vram_gb') {
                      caveat = '<span class="rtf-caveat-inline">PyTorch 峰值分配</span>';
                    }
                    metricCellHtml = `${escapeHtml(`${val}${activeMetric.unit}`)}${caveat}`;
                  } else if (cfg.hasAudio && viewObj.id === 'resources' && activeMetric.id === 'peak_vram_gb' && cfg.device === 'cpu') {
                    metricCellHtml = '—<span class="rtf-caveat-inline">CPU 实跑</span>';
                  } else if (cfg.hasAudio && viewObj.id === 'resources' && activeMetric.id === 'ttfa_median') {
                    metricCellHtml = '不支持<span class="rtf-caveat-inline">非流式</span>';
                  } else if (cfg.hasAudio) {
                    metricCellHtml = '—<span class="rtf-caveat-inline">待人工复核</span>';
                  }

                  return `
                    <tr class="${isChecked ? 'is-selected' : ''}">
                      <td data-label="加入 A/B">
                        <input
                          type="checkbox"
                          class="lb-check"
                          data-lb-pick="${escapeHtml(cfg.id)}"
                          ${isChecked ? 'checked' : ''}
                          ${cfg.hasAudio ? '' : 'disabled'}
                          aria-label="勾选 ${escapeHtml(cfg.name)} 参与同题 A/B 对比"
                        />
                      </td>
                      <th scope="row">
                        <div class="lb-model-cell">
                          <span class="model-monogram model-monogram--sm" aria-hidden="true">${escapeHtml(cfg.monogram)}</span>
                          <div>
                            <div class="lb-model-name">${escapeHtml(cfg.name)}</div>
                            <span class="lb-model-lic">
                              <span class="tag-chip ${cfg.voiceMode === 'official_preset' ? 'tag-chip--green' : 'tag-chip--blue'}" style="font-size:11px;padding:1px 7px;">${escapeHtml(modeMeta.shortLabel)}</span>
                              · <a href="#/models/${escapeHtml(cfg.modelSlug)}">${escapeHtml(cfg.licenseShort)} ↗</a>
                            </span>
                            ${cfg.judgeShortAlert ? `<span class="lb-judge-inline">${escapeHtml(cfg.judgeShortAlert)}</span>` : ''}
                          </div>
                        </div>
                      </th>
                      <td data-label="默认声线">
                        <code>${escapeHtml(cfg.defaultVoice)}</code>
                        <span class="lb-model-lic">${escapeHtml(cfg.voiceCountNote || '')}</span>
                      </td>
                      <td data-label="记录状态">
                        <span class="status-pill ${getStatusPillClass(cfg.status)}" title="${escapeHtml(statusInfo.description)}">${escapeHtml(statusInfo.label)}</span>
                        <span class="lb-model-lic">${escapeHtml(cfg.generatedLabel)}</span>
                        <span class="lb-model-lic">${escapeHtml(cfg.conditionLabel)}</span>
                      </td>
                      <td data-label="${escapeHtml(activeMetric.label)}" class="tabular" style="font-weight:600;">
                        ${metricCellHtml}
                      </td>
                      <td data-label="同句试听">
                        ${
                          rowSample
                            ? `<div class="voice-play-group">
                                <button
                                  type="button"
                                  class="lb-audio-playable"
                                  data-play-track="${escapeHtml(rowSample.id)}"
                                  data-play-url="${escapeHtml(rowSample.mp3_rel_path)}"
                                  data-play-label="${escapeHtml(cfg.name)} ${escapeHtml(rowSample.voice_id)}"
                                  aria-pressed="false"
                                  aria-label="播放 ${escapeHtml(cfg.name)} 试听"
                                >
                                  <span data-play-icon>${PLAY_SVG}</span>
                                  试听 (${formatDurationShort(rowSample.audio_seconds)})
                                </button>
                                ${
                                  rowSample.completeness_flag === 'hard_truncated_510_phonemes'
                                    ? '<span class="truncation-badge" title="510 音素硬截断">⚠ 硬截断</span>'
                                    : ''
                                }
                              </div>`
                            : `<button
                                type="button"
                                class="lb-audio-disabled"
                                disabled
                                aria-label="${escapeHtml(cfg.name)} 无公开音频"
                              >
                                ${PLAY_SVG}
                                ${cfg.status === 'quarantined' ? '缺陷隔离' : cfg.status === 'held_license' ? '许可暂缓' : '未生成'}
                              </button>`
                        }
                      </td>
                      <td data-label="模型详情" style="text-align:center;">
                        <a href="#/models/${escapeHtml(cfg.modelSlug)}" class="lb-detail-link" aria-label="查看 ${escapeHtml(cfg.name)} 详情">›</a>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="lb-bottom-gate">
          <div class="lb-gate-copy">
            <h3>完成自动转写与人工盲听复核后，才开放同条件正式排名与单维海报。</h3>
            <p>594 条原始 WAV 已分别由 SenseVoiceSmall 和 Qwen3-ASR 转写。AI 抽检与自动诊断各自展示。<a href="#/blind">参加本地盲听</a></p>
          </div>
          <div class="poster-btn-stack">
            <button
              type="button"
              class="poster-btn"
              ${posterAllowed ? '' : 'disabled'}
              aria-describedby="poster-gate-hint"
            >生成单维海报</button>
            <span id="poster-gate-hint" class="poster-btn-hint tabular">
              需至少 ${MIN_POSTER_CONFIGS} 个已完成正式评分的配置（当前 ${comparableCount} 个）
            </span>
          </div>
        </div>
      </div>
    </section>

    ${renderOfficialVoicesSection()}
  `;

  mountWaveEngine('lb-wave-canvas', 'accent');
  bindCompareBarEvents();

  document.querySelectorAll('[data-lb-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lbView = btn.dataset.lbView;
      const nextView = BENCHMARK_VIEWS[state.lbView];
      if (nextView && nextView.metrics[0]) state.lbMetric = nextView.metrics[0].id;
      renderLeaderboard();
      announce(`已切换至${nextView.label}维度`);
    });
  });

  const metricSel = document.getElementById('lb-metric-select');
  if (metricSel) {
    metricSel.addEventListener('change', (e) => {
      state.lbMetric = e.target.value;
      renderLeaderboard();
    });
  }

  const condSel = document.getElementById('lb-cond-select');
  if (condSel) {
    condSel.addEventListener('change', (e) => {
      state.lbCondition = e.target.value;
      renderLeaderboard();
      const chosen = PROTOCOL_CONDITIONS.find((c) => c.id === state.lbCondition);
      announce(`已切换硬件条件筛选：${chosen ? chosen.label : state.lbCondition}`);
    });
  }

  const modeSel = document.getElementById('lb-mode-select');
  if (modeSel) {
    modeSel.addEventListener('change', (e) => {
      state.lbVoiceMode = e.target.value;
      renderLeaderboard();
      announce(`已切换无克隆模式筛选`);
    });
  }

  document.querySelectorAll('[data-lb-pick]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.lbPick;
      if (chk.checked && id !== state.compareModelA && id !== state.compareModelB) {
        state.compareModelB = state.compareModelA;
        state.compareModelA = id;
        state.abMode = 'models';
      }
      renderLeaderboard();
    });
  });

  document.querySelectorAll('[data-voice-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.voiceModelFilter = btn.dataset.voiceModel;
      renderLeaderboard();
    });
  });

  document.querySelectorAll('[data-voice-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.voiceLangFilter = btn.dataset.voiceLang;
      renderLeaderboard();
    });
  });

  const voiceDirCaseSel = document.getElementById('voice-dir-case-select');
  if (voiceDirCaseSel) {
    voiceDirCaseSel.addEventListener('change', (e) => {
      state.voiceDirCaseId = e.target.value;
      renderLeaderboard();
      announce(`已切换官方音色目录试听文本`);
    });
  }

  bindRovingTabs();
  syncAudioDomState();
}

/* ==========================================================================
   View 5: Methodology (#/methodology) — 清晰说明 AI 抽检 / 自动转写 / 人工盲听实际进度
   ========================================================================== */

function renderMethodology() {
  document.title = '评测方法与题库 | Chinese TTS Bench';
  const filteredCases = getCasesByCategory(state.methodCategory);

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:24px;">
      <div class="container">
        <p class="eyebrow">BENCHMARK PROTOCOL · NON-CLONE BASE SUITE</p>
        <h1 class="page-title">评测方法与当前进度。</h1>
        <p class="page-subtitle" style="margin-inline:0;max-width:760px;">
          本轮聚焦严格无克隆（<code>reference_audio=null</code>）基础测试。不做黑盒综合总分；将试听样本、AI 抽检诊断、自动转写评分与人工盲听严格分列。
        </p>

        <div class="method-grid">
          <article class="method-card">
            <h2>1. 评测三轨道实际进度</h2>
            <ul>
              <li><strong>自动转写</strong> 对 594 条原始 WAV 各跑一次 SenseVoiceSmall 和 Qwen3-ASR-1.7B。默认声线每配置 25 题，共 350 条。其余 244 条仅供音色比较。</li>
              <li><strong>自动诊断</strong> 两套转写单列。按类别汇总编辑数除以参考字词数。CER 只看汉字，WER 只看英文，合并 API、SLA、CDN、LLM、AI 的逐字母写法和 TypeScript、GitHub、ChatGPT 的分词变体。数字和公式仅按有序候选读法筛查，书写差异和识别纠错都会影响命中。</li>
              <li><strong>AI 抽检</strong> gemini-4-neon 直接听取部分录音。抽检数量与范围见各配置，不据此推算整体错误率。</li>
              <li><strong>人工复核待完成</strong> 人工核听多音字、韵律、漏读、公式、转写分歧和部分匹配项。<a href="#/blind">匿名 A/B 试听</a> 仅保存在本机，导出后可供汇总，目前没有公开人工评分。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>2. 三种无克隆模式与硬件分列</h2>
            <ul>
              <li><strong>官方预设音色（<code>official_preset</code>）</strong>：使用官方固定命名 speaker（Ming、M5、Qwen3-TTS 0.6B/1.7B、CosyVoice-300M-SFT、Kokoro-82M、Libra-TTS 0.3B）；CosyVoice <code>粤语女</code>单标 <code>zh-yue</code>，不纳入普通话横排。</li>
              <li><strong>无参考音色设计（<code>reference_free_design</code>）</strong>：如 MOSS-VoiceGenerator、Qwen3 VoiceDesign 和 VoxCPM2 VoiceDesign，使用固定文本描述 + 冻结 <code>seed=20261215</code>，不编造官方音色名。</li>
              <li><strong>无参考随机声线（<code>reference_free_random</code>）</strong>：如 LongCat、MOSS Local 和 VibeVoice-1.5B（实测为社区 Transformers 转换版 <code>vibevoice/VibeVoice-1.5B-hf</code>），源码核实无隐藏参考音，冻结 seed 单列。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>3. 缺陷隔离、许可暂缓与待测透明</h2>
            <ul>
              <li><strong>MOSS-TTS Local v1.5</strong> 旧批次因声道首尾拼接隔离，修复后已在 GPU 重跑。VoiceGenerator 首次失败 3 题，修复多段解码后补齐，保留首轮失败记录。</li>
              <li><strong>OmniVoice（许可暂缓）</strong>：主干 Apache-2.0，但内置声学编解码器采用 Boson Higgs Audio 2 Community License（Meta Llama 3 衍生），条款复核完成前暂缓公开音频。</li>
              <li><strong>待测与阻断如实记录</strong>：BlueMagpie-TTS-v2（HF 受限）、Step-Audio-TTS-3B（内置参考条件预设独立协议）均如实标注未运行原因。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>4. 许可来源与 Top N 海报门槛</h2>
            <ul>
              <li>代码、权重与内置 Codec 许可均按核查结果分列记录于各模型详情的「测试与来源」中；本站不为第三方生成音频附加统一再授权许可。</li>
              <li>推理框架（Sherpa-ONNX）、闭源在线接口（Edge-TTS）与仅克隆模型明确不进入无克隆开放权重模型榜。</li>
              <li>单维 Top N 海报仅在同协议下已完成正式评分的有效配置 <strong>≥ 3</strong> 时开放（当前为 0，保持禁用）。</li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <section class="wash-section">
      <div class="container suite-browser">
        <div class="section-header-row">
          <h2 class="section-title">v1-mini 公开题库预览</h2>
          <span class="tag-chip tag-chip--blue tabular">无克隆基础集 ${state.nonCloneCases.length || 25} 题 · SHA256 ${V1_MINI_CASES_SHA256.slice(0, 12)}</span>
        </div>

        <div class="category-pills" role="group" aria-label="按分类浏览公开题库" style="margin-top:16px;">
          <button type="button" class="cat-pill" data-method-cat="active25" aria-pressed="${state.methodCategory === 'active25'}">无克隆基础集 (${state.nonCloneCases.length || 25})</button>
          ${CATEGORIES.map(
            (cat) => `
              <button
                type="button"
                class="cat-pill"
                data-method-cat="${cat.id}"
                aria-pressed="${state.methodCategory === cat.id}"
              >${escapeHtml(cat.label)} (${cat.expectedCount})</button>
            `
          ).join('')}
        </div>

        <div class="case-list">
          ${
            filteredCases.length
              ? filteredCases
                  .map(
                    (c) => `
                      <article class="case-item">
                        <div class="case-item-head">
                          <span class="case-id-code">${escapeHtml(getCategoryShortLabel(c.category))}</span>
                          <span class="tag-chip ${c.category === 'clone' ? 'tag-chip--tool' : ''}">${escapeHtml(c.id)}${c.category === 'clone' ? ' · 旧方案暂不评分' : ''}</span>
                        </div>
                        <p class="case-item-text">${escapeHtml(c.text)}</p>
                        ${c.notes ? `<p class="case-item-notes">观察点：${escapeHtml(c.notes)}</p>` : ''}
                      </article>
                    `
                  )
                  .join('')
              : `<div class="surface-card"><p style="margin:0;color:var(--ink-secondary);">${escapeHtml(state.casesError || '暂无题目可显示。')}</p></div>`
          }
        </div>
      </div>
    </section>
  `;

  document.querySelectorAll('[data-method-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.methodCategory = btn.dataset.methodCat;
      renderMethodology();
    });
  });
}

/* ==========================================================================
   Shared Event Bindings & Wave Engine Lifecycle
   ========================================================================== */

function bindCompareBarEvents() {
  document.querySelectorAll('[data-ab-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.abMode;
      if (next !== state.abMode) {
        state.abMode = next;
        renderCurrentRoute({ keepScroll: true });
        announce(next === 'voices' ? '已切换至同模型多音色对比' : '已切换至跨模型同题对比');
      }
    });
  });

  document.querySelectorAll('[data-ab-voice-batch]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      state.compareVoiceConfigId = e.target.value;
      const validCases = getMultiVoiceCasesForConfig(state.compareVoiceConfigId);
      if (validCases.length > 0 && !validCases.includes(state.compareVoiceCaseId)) {
        state.compareVoiceCaseId = validCases[0];
      }
      const voices = getPlayableVoicesForConfigCase(state.compareVoiceConfigId, state.compareVoiceCaseId);
      state.compareVoiceA = voices[0] || '';
      state.compareVoiceB = voices[1] || voices[0] || '';
      renderCurrentRoute({ keepScroll: true });
    });
  });

  document.querySelectorAll('[data-ab-voice-case]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      state.compareVoiceCaseId = e.target.value;
      const voices = getPlayableVoicesForConfigCase(state.compareVoiceConfigId, state.compareVoiceCaseId);
      if (!voices.includes(state.compareVoiceA)) state.compareVoiceA = voices[0] || '';
      if (!voices.includes(state.compareVoiceB) || state.compareVoiceB === state.compareVoiceA) {
        state.compareVoiceB = voices.find((v) => v !== state.compareVoiceA) || voices[0] || '';
      }
      renderCurrentRoute({ keepScroll: true });
      announce('已切换同模型多音色对比文本');
    });
  });

  document.querySelectorAll('[data-ab-voice]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      if (sel.dataset.abVoice === 'a') state.compareVoiceA = e.target.value;
      else state.compareVoiceB = e.target.value;
      renderCurrentRoute({ keepScroll: true });
    });
  });

  document.querySelectorAll('[data-ab-swap-voice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tmp = state.compareVoiceA;
      state.compareVoiceA = state.compareVoiceB;
      state.compareVoiceB = tmp;
      renderCurrentRoute({ keepScroll: true });
      announce('已交换音色 A 与音色 B');
    });
  });

  document.querySelectorAll('[data-ab-case]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      state.selectedCaseId = e.target.value;
      renderCurrentRoute({ keepScroll: true });
      announce('已切换对比文本');
    });
  });

  document.querySelectorAll('[data-ab-model]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      if (sel.dataset.abModel === 'a') state.compareModelA = e.target.value;
      else state.compareModelB = e.target.value;
      renderCurrentRoute({ keepScroll: true });
    });
  });

  document.querySelectorAll('[data-ab-swap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tmp = state.compareModelA;
      state.compareModelA = state.compareModelB;
      state.compareModelB = tmp;
      renderCurrentRoute({ keepScroll: true });
      announce('已交换模型 A 与模型 B');
    });
  });
}

function bindRovingTabs() {
  document.querySelectorAll('[data-roving-tabs]').forEach((tablist) => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    tablist.addEventListener('keydown', (e) => {
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      let nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      else return;
      e.preventDefault();
      tabs[nextIdx].focus();
      tabs[nextIdx].click();
    });
  });
}

function mountWaveEngine(canvasId, mode, modelSlug = null) {
  destroyActiveWave();
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const urlParams = new URLSearchParams(window.location.search);
  const forceFallback2D = urlParams.get('fallback2d') === '1';

  activeWaveEngine = new OpticalSoundwaveEngine(canvas, {
    mode,
    modelSlug,
    forceFallback2D,
  });
}

function renderControls(batch) {
  if (!batch?.contrast) return '';
  const rows = batch.diagnostics.long_text_control;
  return `<article class="surface-card transcription">
    <h2>补测对照 · 不计入横评</h2>
    ${rows ? `<p>同一篇长文，单次生成。分段合成后，两套转写都更接近原文。分段识别的边界也有变化，衔接和音色一致性仍待听辨。</p>
      <div class="lb-table-shell"><table class="lb-table">
        <caption>长文汉字 CER · 850 字</caption>
        <thead><tr><th>条件</th><th>音频秒数</th><th>SenseVoiceSmall</th><th>Qwen3-ASR</th></tr></thead>
        <tbody>${rows.map((row) => `<tr><th>${escapeHtml(row.condition)}</th>
          <td>${row.seconds.toFixed(2)}</td><td>${row.cer[0]}%</td><td>${row.cer[1]}%</td></tr>`).join('')}</tbody>
      </table></div>
      <p>固定种子 20261215，BF16。切换注意力实现后，公式题和长文的 WAV 哈希均与原始结果相同。</p>` : ''}
    <details class="audit-secondary-details"><summary>数字和数学 · 8 题口语化输入对照</summary>
      <p>把数值、单位和符号改写为读法，再重新生成。下列转写仅用于定位问题，不能证明发音正确。</p>
      ${Object.entries(batch.contrast).map(([id, x]) => `<div class="audit-diff-block">
        <strong>${escapeHtml(getNonCloneCaseById(id)?.text)}</strong>
        <p>改写 · ${escapeHtml(x.input)}</p>
        <p>SenseVoiceSmall · ${escapeHtml(x.asr['sensevoice-small'])}</p>
        <p>Qwen3-ASR · ${escapeHtml(x.asr['qwen3-asr-1.7b'])}</p>
        <small>WAV SHA256 · ${escapeHtml(x.wav_sha256.slice(0, 16))}</small>
      </div>`).join('')}
    </details>
  </article>`;
}

function renderAsr(sample, side = '') {
  if (!sample?.asr) return '';
  const transcript = (label, result) => {
    const matches = Object.entries(result.slots || {}).map(([k, hit]) =>
      escapeHtml(k) + (hit ? ' 命中' : ' 待核'));
    const ratios = result.slots ? matches : [
      '汉字编辑数 / 参考字数 ' + result.han.join(' / '),
      ...(result.en ? ['英文编辑数 / 参考词数 ' + result.en.join(' / ')] : []),
    ];
    return `<div class="audit-diff-block"><strong>${label}</strong>
      <p>${escapeHtml(result.text || '（空转写）')}</p>
      <small>${ratios.join(' · ')}</small></div>`;
  };
  return `<details class="audit-secondary-details transcription">
    <summary>${side} 双 ASR 对照 · 仅作诊断</summary>
    ${sample.voice_design_descriptor ? `<p>声音描述 · ${escapeHtml(sample.voice_design_descriptor)}</p>` : ''}
    <div class="audit-diff-box">
      ${transcript('SenseVoiceSmall', sample.asr.sv)}
      ${transcript('Qwen3-ASR-1.7B', sample.asr.qw)}
    </div>
    <small>转写可能自动纠错，数字和公式的候选读法仍需人工核对。</small>
  </details>`;
}

const blindKey = 'tts-bench:blind:v1';
let blindSession;
let blindCleanup;

function renderBlind() {
  document.title = '匿名盲听 | Chinese TTS Bench';
  stopActiveAudio();
  destroyActiveWave();
  let local = true;
  if (!blindSession) {
    try {
      const saved = JSON.parse(localStorage.getItem(blindKey));
      if (saved?.version === 1 && Array.isArray(saved.votes)) blindSession = saved;
    } catch { local = false; }
    blindSession ||= { version: 1, session: crypto.randomUUID(), votes: [] };
  }
  const { votes } = blindSession;
  const question = '对照原句，哪一段的停顿和语气更自然？';
  const configs = getPlayableConfigs().filter((cfg) => cfg.device !== 'cpu');
  const used = new Set(votes.map((vote) => vote.pair));
  const pool = [];
  // Compare like modes on the same hardware. Keep one vote per unordered pair and text.
  for (const prompt of state.nonCloneCases.filter((c) => c.category === 'prosody')) {
    for (const [i, first] of configs.entries()) {
      for (const second of configs.slice(i + 1)) {
        if (first.voiceMode !== second.voiceMode || first.conditionId !== second.conditionId) continue;
        const samples = [first, second].map((cfg) => getConfigDefaultSample(cfg.id, prompt.id));
        if (!samples.every((s) => s?.wav_sha256)) continue;
        const pair = [prompt.id, ...samples.map((s) => s.wav_sha256).sort()].join('|');
        if (!used.has(pair)) pool.push({ prompt, samples, pair });
      }
    }
  }
  const trial = pool[Math.floor(Math.random() * pool.length)];
  if (trial && Math.random() < 0.5) trial.samples.reverse();
  appRoot.innerHTML = `<section class="page-hero-band"><div class="container blind-shell">
    <p class="eyebrow">A / B · 匿名试听</p>
    <h1 class="page-title">听一听，哪段更自然？</h1>
    <p class="page-subtitle">同一句话、同类生成方式。请完整听完两段再选，可以重播。提交后揭晓模型。</p>
    <article class="surface-card">
      ${trial ? `<p class="blind-prompt">${escapeHtml(trial.prompt.text)}</p>
        <div class="blind-players">${['A', 'B'].map((side) =>
          `<div><strong>${side}</strong><audio aria-label="片段 ${side}" controls controlslist="nodownload" preload="auto"></audio></div>`
        ).join('')}</div>
        <h2>${question}</h2><div class="blind-actions">
        ${['A', 'B', '相近', '无法判断'].map((v) =>
          `<button class="cat-pill" data-vote="${v}" disabled>${v}</button>`).join('')}</div>` :
        '<p>当前没有待听配对。</p>'}
      <p role="status" id="blind-status"></p>
      <button class="cat-pill" id="blind-next" ${trial ? 'hidden' : ''}>下一组</button>
    </article>
    <div class="blind-actions"><span id="blind-count"></span>
      <button class="cat-pill" id="blind-export">导出 JSON</button></div>
    <p id="blind-storage">记录仅存在本浏览器，不上传。清理浏览器数据前请先导出。</p>
  </div></section>`;
  const get = (id) => document.getElementById('blind-' + id);
  const save = () => {
    try { localStorage.setItem(blindKey, JSON.stringify(blindSession)); }
    catch { local = false; }
    if (!local) get('storage').textContent = '浏览器存储不可用，请在关闭页面前导出结果。';
    get('count').textContent = '本机已记录 ' + votes.length + ' 组';
    get('export').disabled = !votes.length;
  };
  save();
  get('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(blindSession, null, 2)], { type: 'application/json' }));
    a.download = 'tts-blind-' + votes.length + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  get('next').onclick = () => renderCurrentRoute();
  if (!trial) return;
  const players = [...appRoot.querySelectorAll('audio')];
  const buttons = [...appRoot.querySelectorAll('[data-vote]')];
  const finished = new Set();
  const urls = [];
  const controller = new AbortController();
  const { signal } = controller;
  blindCleanup = () => {
    controller.abort();
    players.forEach((el) => el.pause());
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
  const failed = () => {
    if (signal.aborted) return;
    get('status').textContent = '音频无法加载，可切换下一组。本组不计入结果。';
    get('next').hidden = false;
  };
  players.forEach(async (audio, i) => {
    audio.onplay = () => players.forEach((el) => { if (audio !== el) el.pause(); });
    audio.onerror = failed;
    audio.onended = () => {
      if (used.has(trial.pair) || signal.aborted) return;
      let heard = 0;
      for (let j = 0; j < audio.played.length; j++) {
        heard += audio.played.end(j) - audio.played.start(j);
      }
      if (heard + 0.15 < audio.duration) {
        get('status').textContent = '有一段未完整播放，请从头重听。';
        return;
      }
      finished.add(i);
      get('status').textContent = finished.size === 2 ? '两段均已听完，请选择。' : '还需听完另一段。';
      if (finished.size === 2) buttons.forEach((b) => { b.disabled = false; });
    };
    try {
      const resp = await fetch(trial.samples[i].mp3_rel_path, { signal });
      if (!resp.ok) throw new Error('audio unavailable');
      const blob = await resp.blob();
      if (signal.aborted) return;
      audio.src = URL.createObjectURL(blob);
      urls.push(audio.src);
    } catch { failed(); }
  });
  buttons.forEach((btn) => {
    btn.onclick = () => {
      if (finished.size !== 2 || used.has(trial.pair)) return;
      used.add(trial.pair);
      buttons.forEach((b) => { b.disabled = true; });
      const order = trial.samples.map((s) => ({
        config_id: s.config_id, voice_id: s.voice_id, wav_sha256: s.wav_sha256, mp3_sha256: s.mp3_sha256,
      }));
      votes.push({ pair: trial.pair, case_id: trial.prompt.id, question, order,
        choice: btn.dataset.vote, time: new Date().toISOString() });
      save();
      get('status').textContent = '已选 ' + btn.dataset.vote + '。' +
        trial.samples.map((s, i) => (i ? 'B · ' : 'A · ') + getBatchByConfigId(s.config_id).model_label).join(' / ');
      get('next').hidden = false;
    };
  });
}


function renderCurrentRoute({ keepScroll = false } = {}) {
  blindCleanup?.();
  blindCleanup = null;
  const route = parseRoute();
  state.route = route;
  updateNavActive(route.name);

  if (navList && navList.classList.contains('is-open')) {
    navList.classList.remove('is-open');
    if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
  }

  if (route.name === 'models') {
    renderCatalog();
  } else if (route.name === 'model-detail') {
    renderModelDetail(route.param);
  } else if (route.name === 'leaderboard') {
    renderLeaderboard();
  } else if (route.name === 'blind') {
    renderBlind();
  } else if (route.name === 'methodology') {
    renderMethodology();
  } else {
    renderHome();
  }

  syncAudioDomState();

  if (!keepScroll) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

/* Single delegated mutual-exclusion audio click handler */
if (appRoot) {
  appRoot.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-play-track]');
    if (!btn || btn.disabled) return;
    playExclusiveTrack(btn.dataset.playTrack, btn.dataset.playUrl, btn.dataset.playLabel || '');
  });
}

/* Mobile Nav Toggle */
if (navToggle && navList) {
  navToggle.addEventListener('click', () => {
    const isOpen = navList.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(isOpen));
  });
}

/* Read-only diagnostic surface for automated browser verification */
window.__TTS_BENCH_DEBUG__ = {
  getState: () => ({
    route: state.route,
    totalCasesCount: state.cases.length,
    nonCloneCasesCount: state.nonCloneCases.length,
    catalogCount: getCatalogModels().length,
    officialVoicesCount: getAllOfficialVoices().length,
    loadedBatchesCount: state.runs ? state.runs.batches.length : 0,
    nonCloneSamplesCount: state.runs ? state.runs.samples.length : 0,
    playableConfigsCount: getPlayableConfigs().length,
    abMode: state.abMode,
    selectedCaseId: state.selectedCaseId,
    compareVoiceConfigId: state.compareVoiceConfigId,
    compareVoiceCaseId: state.compareVoiceCaseId,
    compareVoiceA: state.compareVoiceA,
    compareVoiceB: state.compareVoiceB,
    compareModelA: state.compareModelA,
    compareModelB: state.compareModelB,
    lbView: state.lbView,
    lbMetric: state.lbMetric,
    lbCondition: state.lbCondition,
    lbVoiceMode: state.lbVoiceMode,
    hasWavePauseBtn: Boolean(document.getElementById('wave-pause-btn')),
    hasWaveInfoBtn: Boolean(document.getElementById('wave-info-btn')),
    lbVisibleConfigIds: (state.snapshot ? state.snapshot.configs : [])
      .filter(
        (cfg) =>
          (state.lbCondition === 'all' || cfg.conditionId === state.lbCondition) &&
          (state.lbVoiceMode === 'all' || cfg.voiceMode === state.lbVoiceMode)
      )
      .map((cfg) => cfg.id),
    audio: {
      trackId: audioCtrl.trackId,
      url: audioCtrl.url,
      isPlaying: audioCtrl.isPlaying,
      paused: audioCtrl.el ? audioCtrl.el.paused : true,
      readyState: audioCtrl.el ? audioCtrl.el.readyState : 0,
      currentTime: audioCtrl.currentTime,
      duration: audioCtrl.duration,
      error: audioCtrl.error,
      audioElementsInDom: document.querySelectorAll('audio').length,
    },
    wave: activeWaveEngine ? activeWaveEngine.getDiagnostics() : null,
  }),
};

async function bootstrap() {
  const [bank, catalog, voices, runs] = await Promise.all([
    loadPromptBank(),
    loadCatalog(),
    loadOfficialVoices(),
    loadNonCloneRuns(),
  ]);
  const snapshot = await loadPublishedRunSnapshot(runs);

  state.cases = bank.cases;
  state.nonCloneCases = bank.cases.filter((c) => c.category !== 'clone');
  state.casesLoaded = bank.loaded;
  state.casesError = bank.error || null;
  state.catalog = catalog;
  state.officialVoices = voices;
  state.runs = runs;
  state.snapshot = snapshot;

  if (state.nonCloneCases.length > 0 && !state.nonCloneCases.some((c) => c.id === state.selectedCaseId)) {
    state.selectedCaseId = state.nonCloneCases[0].id;
  }

  renderCurrentRoute();
  window.addEventListener('hashchange', () => {
    stopActiveAudio();
    renderCurrentRoute();
  });
}

bootstrap();
