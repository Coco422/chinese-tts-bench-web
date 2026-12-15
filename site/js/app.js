/**
 * Chinese TTS Bench — v3 Static SPA Application (Non-Clone Official Voice Ready State)
 *
 * Pure native ES Modules (zero npm runtime dependencies; subpath-safe relative paths
 * for `https://bench.fxjzai.com/tts/` as well as local `/site/` repository preview).
 *
 * Routes:
 *   #/                -> Home (探索): Autonomous 3D blue-silver optical-glass wave,
 *                        25-item non-clone 同题 A/B bar, 4 non-clone scene tabs
 *   #/models          -> Model Catalog (模型): 16 verified Chinese TTS projects & tools,
 *                        real GitHub Stars, non-clone capability matrix, deterministic waves
 *   #/models/<slug>   -> Model Profile (模型详情): Variants, 3-col licenses,
 *                        verified official preset voice list (honest not_generated) + 25-item review panel
 *   #/leaderboard     -> Leaderboard & Compare (试听): Honest empty non-clone v1-mini-base board +
 *                        filterable official preset voice registry (language filter, honest not_generated)
 *   #/methodology     -> Methodology (评测方法): 25-item non-clone protocol + legacy 4-clone boundary + prompt bank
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
  formatStars,
  getComparableCount,
  loadCatalog,
  loadNonCloneRuns,
  loadOfficialVoices,
  loadPromptBank,
  loadPublishedRunSnapshot,
  resolveAssetUrl,
} from './data-adapter.js';

const V1_MINI_CASES_SHA256 = '59b49e5b8262d6b2f097026e5629835dc6b6283b742fdace62db98e894330421';
const STATIC_BAR_HEIGHTS = [7, 12, 18, 10, 22, 15, 9, 20, 14, 24, 12, 17, 9, 19, 13, 8, 16, 11];
const WIDE_BAR_HEIGHTS = [
  6, 10, 16, 9, 21, 14, 8, 24, 17, 11, 26, 19, 12, 22, 15, 9, 18, 25, 13, 10,
  20, 14, 8, 16, 23, 12, 9, 18, 13, 7, 15, 20, 11, 8, 14, 10, 6, 9, 7, 5,
];

const PLAY_SVG =
  '<svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3.2 2.2L11.6 7L3.2 11.8V2.2Z" /></svg>';
const PAUSE_SVG =
  '<svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><rect x="3" y="2.2" width="3" height="9.6" rx="0.8" /><rect x="8" y="2.2" width="3" height="9.6" rx="0.8" /></svg>';

const state = {
  route: { name: 'home', param: null },
  cases: [], // all 29 cases in cases.jsonl
  nonCloneCases: [], // 25 active non-clone foundation cases
  casesLoaded: false,
  casesError: null,
  catalog: { fetched_at: null, source_note: '', models: [], loaded: false },
  officialVoices: { fetched_at: null, source_note: '', voices: [], loaded: false },
  runs: {
    loaded: false,
    batches: [],
    samples: [],
    byModelVoiceCase: new Map(),
    byModelDefaultCase: new Map(),
    batchByModelSlug: new Map(),
    voicesByModel: new Map(),
    sharedVoiceCasesByModel: new Map(),
  },
  snapshot: null,

  // Autonomous decorative soundwave state (strictly independent of audio)
  wavePaused: null, // null -> follows prefers-reduced-motion until user toggles
  waveInfoOpen: false,

  // 25-item non-clone comparison state
  abMode: 'voices', // 'voices' (same-case official voice A/B on Kokoro) | 'models' (25-case cross-model)
  selectedCaseId: 'clarity-01',
  compareVoiceCaseId: 'clarity-01',
  compareVoiceA: 'zf_xiaoxiao',
  compareVoiceB: 'zm_yunxi',
  compareModelA: 'kokoro-82m',
  compareModelB: 'qwen3-tts-0.6b-customvoice',
  caseTextExpanded: false,
  homePreviewOpen: false,

  // Home scene tab
  homeSceneId: 'clarity-narration',

  // Catalog filters
  catalogQuery: '',
  catalogFilter: 'all',

  // Model detail state
  detailVariantBySlug: {},
  detailCategory: 'clarity',
  detailCaseId: 'clarity-01',
  detailEvidenceTab: 'prompt',
  detailVoiceLangBySlug: {},

  // Leaderboard & official voice directory state
  lbView: 'objective',
  lbMetric: 'clarity_cer',
  lbCondition: PROTOCOL_CONDITIONS[0].id,
  lbSuite: SUITE_VERSIONS[0].id,
  voiceLangFilter: 'zh',
  voiceDirCaseId: 'clarity-01',

  // Methodology prompt bank filter
  methodCategory: 'active25',
};

let activeWaveEngine = null;

/** Mutual-exclusion HTML5 audio controller (ready for future official-voice audio; never fakes playback) */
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

function getRunBatch(modelSlug) {
  return (state.runs && state.runs.batchByModelSlug && state.runs.batchByModelSlug.get(modelSlug)) || null;
}

function getDefaultSample(modelSlug, caseId) {
  return (state.runs && state.runs.byModelDefaultCase && state.runs.byModelDefaultCase.get(`${modelSlug}|${caseId}`)) || null;
}

function getVoiceSample(modelSlug, voiceId, caseId) {
  return (state.runs && state.runs.byModelVoiceCase && state.runs.byModelVoiceCase.get(`${modelSlug}|${voiceId}|${caseId}`)) || null;
}

function getSharedVoiceCases(modelSlug = 'kokoro') {
  const list = state.runs && state.runs.sharedVoiceCasesByModel && state.runs.sharedVoiceCasesByModel.get(modelSlug);
  return list && list.length ? list : ['clarity-01', 'prosody-01'];
}

function getPlayableVoicesForModel(modelSlug = 'kokoro') {
  const playableSet = state.runs && state.runs.voicesByModel && state.runs.voicesByModel.get(modelSlug);
  if (!playableSet || playableSet.size === 0) return [];
  return getVoicesForSlug(modelSlug).filter((v) => playableSet.has(v.voice_id));
}

function getModelGeneratedCount(modelSlug) {
  const batch = getRunBatch(modelSlug);
  if (!batch || !batch.summary) return 0;
  return batch.summary.unique_mp3_count || (batch.samples ? batch.samples.length : 0);
}

function renderCompletenessAlert(sample) {
  if (!sample || !sample.completeness_flag) return '';
  if (sample.completeness_flag === 'hard_truncated_510_phonemes') {
    return `
      <div class="truncation-alert" role="note">
        <strong>⚠ 已核实默认 pipeline 510 音素硬截断（非完整读完）：</strong>
        ${escapeHtml(sample.completeness_detail || 'kokoro/pipeline.py L429 在 len(ps) > 510 时截断音素。')}
        本页保留原始默认输出，未私自切句替换；25 文件生成成功不代表 25 题内容完整或质量通过。
      </div>
    `;
  }
  return `
    <div class="truncation-alert truncation-alert--info" role="note">
      <strong>ⓘ 前端转音待核验：</strong>
      ${escapeHtml(sample.completeness_detail || '部分拉丁或数学符号保留原字符未转中文音素，待双 ASR 与人工复核。')}
    </div>
  `;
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

function renderCompareBar({ showCaseSelect = true, showPreview = true, collapsiblePreview = false, idPrefix = 'ab' } = {}) {
  const configs = state.snapshot ? state.snapshot.configs : [];
  const kokoroVoices = getPlayableVoicesForModel('kokoro');
  const sharedCases = getSharedVoiceCases('kokoro');
  const voiceModeAvailable = kokoroVoices.length >= 2 && sharedCases.length > 0;
  const activeMode = voiceModeAvailable ? state.abMode : 'models';

  if (activeMode === 'voices') {
    const activeCaseId = sharedCases.includes(state.compareVoiceCaseId) ? state.compareVoiceCaseId : sharedCases[0];
    state.compareVoiceCaseId = activeCaseId;
    const activeCase = getNonCloneCaseById(activeCaseId);
    const sampleA = getVoiceSample('kokoro', state.compareVoiceA, activeCaseId);
    const sampleB = getVoiceSample('kokoro', state.compareVoiceB, activeCaseId);
    const trackIds = [sampleA?.id, sampleB?.id].filter(Boolean).join(',');
    const defaultDur = sampleA?.audio_seconds || sampleB?.audio_seconds || 0;

    const caseOptions = sharedCases
      .map((cid) => `<option value="${escapeHtml(cid)}" ${cid === activeCaseId ? 'selected' : ''}>${escapeHtml(cid)}</option>`)
      .join('');
    const voiceOptionsA = kokoroVoices
      .map((v) => `<option value="${escapeHtml(v.voice_id)}" ${v.voice_id === state.compareVoiceA ? 'selected' : ''}>${escapeHtml(v.voice_id)}</option>`)
      .join('');
    const voiceOptionsB = kokoroVoices
      .map((v) => `<option value="${escapeHtml(v.voice_id)}" ${v.voice_id === state.compareVoiceB ? 'selected' : ''}>${escapeHtml(v.voice_id)}</option>`)
      .join('');

    const isLongText = activeCase && activeCase.text.length > 140;
    const catMeta = activeCase ? CATEGORIES.find((cat) => cat.id === activeCase.category) : null;
    const previewVisible = showPreview && (!collapsiblePreview || state.homePreviewOpen);

    return `
      <div class="ab-bar-wrap">
        <div class="ab-pill" role="region" aria-label="同题官方音色 A/B 对听条">
          <div class="ab-mode-switch" role="group" aria-label="切换同题比较维度">
            <button type="button" class="ab-mode-btn" data-ab-mode="voices" aria-pressed="true">官方音色对听</button>
            <button type="button" class="ab-mode-btn" data-ab-mode="models" aria-pressed="false">跨模型 (25 题)</button>
          </div>
          <div class="ab-selects">
            ${
              showCaseSelect
                ? `<label class="visually-hidden" for="${idPrefix}-vcase-select">选择同题对听题号</label>
                   <select id="${idPrefix}-vcase-select" class="glass-select" data-ab-voice-case>${caseOptions}</select>`
                : ''
            }
            <label class="visually-hidden" for="${idPrefix}-voice-a">选择官方音色 A</label>
            <select id="${idPrefix}-voice-a" class="glass-select" data-ab-voice="a">${voiceOptionsA}</select>
            <button type="button" class="ab-swap-btn" data-ab-swap-voice aria-label="交换 A 与 B 官方音色">⇄</button>
            <label class="visually-hidden" for="${idPrefix}-voice-b">选择官方音色 B</label>
            <select id="${idPrefix}-voice-b" class="glass-select" data-ab-voice="b">${voiceOptionsB}</select>
          </div>
          <div class="ab-player-cluster">
            ${
              sampleA
                ? `<button
                    type="button"
                    class="ab-play-pill"
                    data-play-track="${escapeHtml(sampleA.id)}"
                    data-play-url="${escapeHtml(sampleA.mp3_rel_path)}"
                    data-play-label="Kokoro-82M ${escapeHtml(sampleA.voice_id)} · ${escapeHtml(activeCaseId)}"
                    aria-pressed="false"
                  ><span data-play-icon>${PLAY_SVG}</span>听 A</button>`
                : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} A 未生成</button>`
            }
            ${
              sampleB
                ? `<button
                    type="button"
                    class="ab-play-pill"
                    data-play-track="${escapeHtml(sampleB.id)}"
                    data-play-url="${escapeHtml(sampleB.mp3_rel_path)}"
                    data-play-label="Kokoro-82M ${escapeHtml(sampleB.voice_id)} · ${escapeHtml(activeCaseId)}"
                    aria-pressed="false"
                  ><span data-play-icon>${PLAY_SVG}</span>听 B</button>`
                : `<button type="button" class="lb-audio-disabled" disabled>${PLAY_SVG} B 未生成</button>`
            }
            <span class="time-code tabular" data-audio-time-tracks="${escapeHtml(trackIds)}" data-audio-default-dur="${defaultDur}">0:00 / ${formatClock(defaultDur)}</span>
          </div>
        </div>
        <p class="audio-error-inline" data-audio-error-slot hidden></p>
        <p class="ab-status-caption">
          Kokoro-82M 官方中文预设同题对听 · 锁定 <code>${escapeHtml(activeCaseId)}</code> · CPU 单 seed 20261215 · 未 ASR/人工评分 · 不排名${
            collapsiblePreview && activeCase
              ? ` · <button type="button" class="text-toggle-btn" style="margin-top:0;font-size:12.5px;" data-toggle-home-preview aria-expanded="${state.homePreviewOpen}">${state.homePreviewOpen ? '收起原句' : '查看原句'}</button>`
              : ''
          }
        </p>
        ${
          previewVisible && activeCase
            ? `
              <div class="ab-case-preview">
                <div class="ab-case-preview-head">
                  <span><strong>${escapeHtml(activeCase.id)}</strong> · ${escapeHtml(catMeta ? catMeta.label : activeCase.category)}</span>
                  <span>同题比较边界：相同文本 / 相同 CPU 单 seed 20261215 / 8 个 Kokoro 官方中文预设</span>
                </div>
                <p class="ab-case-text ${isLongText && !state.caseTextExpanded ? 'ab-case-text--clamped' : ''}">${escapeHtml(activeCase.text)}</p>
                ${
                  isLongText
                    ? `<button type="button" class="text-toggle-btn" data-toggle-case-text>${state.caseTextExpanded ? '收起全文' : '展开全文'}</button>`
                    : ''
                }
              </div>
            `
            : ''
        }
      </div>
    `;
  }

  const activeCase = getNonCloneCaseById(state.selectedCaseId);
  const activeCaseId = activeCase ? activeCase.id : state.selectedCaseId;
  const caseOptions = state.nonCloneCases.length
    ? state.nonCloneCases
        .map(
          (c) =>
            `<option value="${escapeHtml(c.id)}" ${c.id === activeCaseId ? 'selected' : ''}>${escapeHtml(c.id)}</option>`
        )
        .join('')
    : '<option value="clarity-01">clarity-01</option>';

  const cfgA = configs.find((c) => c.id === state.compareModelA) || configs[0];
  const cfgB = configs.find((c) => c.id === state.compareModelB) || configs[1];
  const sampleA = cfgA ? getDefaultSample(cfgA.modelSlug, activeCaseId) : null;
  const sampleB = cfgB ? getDefaultSample(cfgB.modelSlug, activeCaseId) : null;
  const trackIds = [sampleA?.id, sampleB?.id].filter(Boolean).join(',');
  const defaultDur = sampleA?.audio_seconds || sampleB?.audio_seconds || 0;

  const modelOptionsA = configs
    .map(
      (cfg) =>
        `<option value="${escapeHtml(cfg.id)}" ${cfg.id === state.compareModelA ? 'selected' : ''}>${escapeHtml(cfg.name)}</option>`
    )
    .join('');

  const modelOptionsB = configs
    .map(
      (cfg) =>
        `<option value="${escapeHtml(cfg.id)}" ${cfg.id === state.compareModelB ? 'selected' : ''}>${escapeHtml(cfg.name)}</option>`
    )
    .join('');

  const isLongText = activeCase && activeCase.text.length > 140;
  const catMeta = activeCase ? CATEGORIES.find((cat) => cat.id === activeCase.category) : null;
  const previewVisible = showPreview && (!collapsiblePreview || state.homePreviewOpen);
  const truncSample = [sampleA, sampleB].find((s) => s && s.completeness_flag === 'hard_truncated_510_phonemes');

  return `
    <div class="ab-bar-wrap">
      <div class="ab-pill" role="region" aria-label="无克隆官方音色跨模型同题比较条">
        ${
          voiceModeAvailable
            ? `<div class="ab-mode-switch" role="group" aria-label="切换同题比较维度">
                <button type="button" class="ab-mode-btn" data-ab-mode="voices" aria-pressed="false">官方音色对听</button>
                <button type="button" class="ab-mode-btn" data-ab-mode="models" aria-pressed="true">跨模型 (25 题)</button>
              </div>`
            : '<span class="ab-label">同题 A/B</span>'
        }
        <div class="ab-selects">
          ${
            showCaseSelect
              ? `<label class="visually-hidden" for="${idPrefix}-case-select">选择无克隆基础评测题号</label>
                 <select id="${idPrefix}-case-select" class="glass-select" data-ab-case>${caseOptions}</select>`
              : ''
          }
          <label class="visually-hidden" for="${idPrefix}-model-a">选择对比模型 A</label>
          <select id="${idPrefix}-model-a" class="glass-select" data-ab-model="a">${modelOptionsA}</select>
          <button type="button" class="ab-swap-btn" data-ab-swap aria-label="交换 A 与 B 对比模型">⇄</button>
          <label class="visually-hidden" for="${idPrefix}-model-b">选择对比模型 B</label>
          <select id="${idPrefix}-model-b" class="glass-select" data-ab-model="b">${modelOptionsB}</select>
        </div>
        <div class="ab-player-cluster">
          ${
            sampleA
              ? `<button
                  type="button"
                  class="ab-play-pill"
                  data-play-track="${escapeHtml(sampleA.id)}"
                  data-play-url="${escapeHtml(sampleA.mp3_rel_path)}"
                  data-play-label="${escapeHtml(cfgA.name)} · ${escapeHtml(activeCaseId)}"
                  aria-pressed="false"
                ><span data-play-icon>${PLAY_SVG}</span>听 A</button>`
              : `<button type="button" class="lb-audio-disabled" disabled title="${escapeHtml(cfgA ? cfgA.name : 'A')} 音频未生成">${PLAY_SVG} A 未生成</button>`
          }
          ${
            sampleB
              ? `<button
                  type="button"
                  class="ab-play-pill"
                  data-play-track="${escapeHtml(sampleB.id)}"
                  data-play-url="${escapeHtml(sampleB.mp3_rel_path)}"
                  data-play-label="${escapeHtml(cfgB.name)} · ${escapeHtml(activeCaseId)}"
                  aria-pressed="false"
                ><span data-play-icon>${PLAY_SVG}</span>听 B</button>`
              : `<button type="button" class="lb-audio-disabled" disabled title="${escapeHtml(cfgB ? cfgB.name : 'B')} 音频未生成">${PLAY_SVG} B 未生成</button>`
          }
          <span class="time-code tabular" data-audio-time-tracks="${escapeHtml(trackIds)}" data-audio-default-dur="${defaultDur}">${defaultDur > 0 ? `0:00 / ${formatClock(defaultDur)}` : '--:--'}</span>
        </div>
      </div>
      <p class="audio-error-inline" data-audio-error-slot hidden></p>
      <p class="ab-status-caption">
        锁定 <code>${escapeHtml(activeCaseId)}</code>（25 题无克隆基础集）· 当前仅 Kokoro-82M 有 CPU 单 seed 试听，其余模型待 GPU 空闲后生成${
          truncSample ? ' · <span class="truncation-badge">⚠ 本题触发 Kokoro 510 音素硬截断</span>' : ''
        }${
          collapsiblePreview && activeCase
            ? ` · <button type="button" class="text-toggle-btn" style="margin-top:0;font-size:12.5px;" data-toggle-home-preview aria-expanded="${state.homePreviewOpen}">${state.homePreviewOpen ? '收起原句' : '查看原句'}</button>`
            : ''
        }
      </p>
      ${
        previewVisible && activeCase
          ? `
            <div class="ab-case-preview">
              <div class="ab-case-preview-head">
                <span><strong>${escapeHtml(activeCase.id)}</strong> · ${escapeHtml(catMeta ? catMeta.label : activeCase.category)}</span>
                <span>来源：v1-mini 无克隆 25 题基础集（不混入不同题号或待生成模型）</span>
              </div>
              <p class="ab-case-text ${isLongText && !state.caseTextExpanded ? 'ab-case-text--clamped' : ''}">${escapeHtml(activeCase.text)}</p>
              ${
                isLongText
                  ? `<button type="button" class="text-toggle-btn" data-toggle-case-text>${state.caseTextExpanded ? '收起全文' : '展开全文'}</button>`
                  : ''
              }
              ${truncSample ? renderCompletenessAlert(truncSample) : ''}
            </div>
          `
          : state.casesError
            ? `<p class="ab-status-caption">${escapeHtml(state.casesError)}</p>`
            : ''
      }
    </div>
  `;
}

/* ==========================================================================
   View 1: Home (探索)
   ========================================================================== */

function renderHome() {
  document.title = 'Chinese TTS Bench — 听见模型的不同';
  const activeScene = HOME_SCENES.find((s) => s.id === state.homeSceneId) || HOME_SCENES[0];
  const sceneCases = state.nonCloneCases.filter((c) => activeScene.categories.includes(c.category));
  const previewCase = getNonCloneCaseById(activeScene.defaultCaseId) || sceneCases[0];
  const featuredModels = getCatalogModels()
    .filter((m) => m.non_clone_mode === 'official_preset')
    .slice(0, 3);

  appRoot.innerHTML = `
    <section class="hero-section">
      <div class="container hero-copy">
        <p class="eyebrow">中文开源语音模型横评 · 无克隆官方音色基础测</p>
        <h1 class="hero-title">听见模型的不同。</h1>
        <p class="hero-subtitle">同一段文字。官方预设音色。每个结果，都有依据。</p>
        <div class="hero-cta-row">
          <a href="#/leaderboard" class="btn-primary-pill">
            ${PLAY_SVG}
            查看官方音色与横评
          </a>
          <a href="#/methodology" class="btn-text-link">了解评测方法 <span aria-hidden="true">›</span></a>
        </div>
      </div>

      <div class="wave-stage" aria-label="蓝银光学玻璃装饰声波">
        <div class="wave-canvas-wrap">
          <canvas id="hero-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
        </div>

        <div class="wave-floating-dock">
          <div class="wave-info-popover" id="wave-info-popover" ${state.waveInfoOpen ? '' : 'hidden'}>
            <span id="wave-status-note">装饰性声波视觉，非模型真实音频输出。</span>
          </div>
          <div class="wave-dock-pill" role="group" aria-label="声波动效控制">
            <button type="button" class="wave-pause-btn" id="wave-pause-btn">暂停动效</button>
            <button
              type="button"
              class="wave-info-btn"
              id="wave-info-btn"
              aria-expanded="${state.waveInfoOpen}"
              aria-controls="wave-info-popover"
              aria-label="查看声波视觉说明"
              title="装饰视觉说明"
            >ⓘ</button>
          </div>
        </div>
      </div>

      <div class="container">
        ${renderCompareBar({ showCaseSelect: true, showPreview: true, collapsiblePreview: true, idPrefix: 'home-ab' })}
      </div>
    </section>

    <section class="wash-section" aria-labelledby="home-scene-heading">
      <div class="container">
        <div class="section-header-row">
          <h2 id="home-scene-heading" class="section-title">选一个场景，直接听。</h2>
          <a href="#/models" class="btn-text-link">全部 ${getCatalogModels().length || 16} 个项目 <span aria-hidden="true">↗</span></a>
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
                ? `<span>代表题：<code>${escapeHtml(previewCase.id)}</code>（本类共 ${sceneCases.length} 题 · 无克隆基础集共 25 题）</span>`
                : ''
            }
          </div>

          <div class="home-model-grid">
            ${featuredModels
              .map((model) => {
                const zhVoiceCount = getVoicesForSlug(model.slug).filter((v) => v.zh_applicable).length;
                const sample = previewCase ? getDefaultSample(model.slug, previewCase.id) : null;
                return `
                  <article class="home-model-card">
                    <a href="#/models/${escapeHtml(model.slug)}" class="home-model-left">
                      <span class="model-monogram" aria-hidden="true">${escapeHtml(model.monogram)}</span>
                      <div class="home-model-meta">
                        <h3>${escapeHtml(model.name)}</h3>
                        <p>${escapeHtml(model.non_clone_label)} · ★ ${escapeHtml(formatStars(model.stars))}</p>
                        <p class="home-model-sub">${
                          sample
                            ? `已生成 ${zhVoiceCount} 个中文音色（${escapeHtml(sample.voice_id)} · CPU 单 seed · 未评分）`
                            : `已核实 ${zhVoiceCount} 个中文官方音色 · 音频未生成`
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
                            data-play-label="${escapeHtml(model.name)} ${escapeHtml(sample.voice_id)} · ${escapeHtml(sample.case_id)}"
                            aria-pressed="false"
                            aria-label="播放 ${escapeHtml(model.name)} ${escapeHtml(sample.case_id)}（${escapeHtml(sample.voice_id)}）"
                            title="播放 ${escapeHtml(sample.case_id)}（${escapeHtml(sample.voice_id)}，CPU 单 seed，未评分）"
                          >
                            <span data-play-icon>${PLAY_SVG}</span>
                          </button>`
                        : `<button
                            type="button"
                            class="play-btn-circle"
                            disabled
                            aria-label="${escapeHtml(model.name)} ${escapeHtml(activeScene.label)}官方音色试听（未生成）"
                            title="官方音色音频未生成"
                          >
                            ${PLAY_SVG}
                          </button>`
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
        state.caseTextExpanded = false;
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
  const presetCount = allModels.filter((m) => m.non_clone_mode === 'official_preset').length;
  const designRandomCount = allModels.filter(
    (m) => m.non_clone_mode === 'reference_free_design' || m.non_clone_mode === 'reference_free_random'
  ).length;
  const cloneOnlyCount = allModels.filter((m) => m.non_clone_mode === 'clone_only').length;
  const toolCount = allModels.filter((m) => m.non_clone_mode === 'tool_excluded').length;

  const q = state.catalogQuery.trim().toLowerCase();
  const filtered = allModels.filter((model) => {
    let matchFilter = true;
    if (state.catalogFilter === 'official_preset') {
      matchFilter = model.non_clone_mode === 'official_preset';
    } else if (state.catalogFilter === 'design_random') {
      matchFilter =
        model.non_clone_mode === 'reference_free_design' ||
        model.non_clone_mode === 'reference_free_random';
    } else if (state.catalogFilter === 'clone_only') {
      matchFilter = model.non_clone_mode === 'clone_only';
    } else if (state.catalogFilter === 'tool') {
      matchFilter = model.non_clone_mode === 'tool_excluded';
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
    { id: 'official_preset', label: `官方预设音色 (${presetCount})` },
    { id: 'design_random', label: `无参考设计/随机 (${designRandomCount})` },
    { id: 'clone_only', label: `仅克隆·本轮不支持 (${cloneOnlyCount})` },
    { id: 'tool', label: `工具与接口 (${toolCount})` },
  ];

  const fetchedDate = (state.catalog && state.catalog.fetched_at) || '2026-12-15';

  appRoot.innerHTML = `
    <section class="page-hero-band">
      <div class="accent-bg-canvas-wrap">
        <canvas id="catalog-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
      </div>
      <div class="container catalog-hero-inner">
        <p class="eyebrow">OPEN VOICE MODELS · NON-CLONE MATRIX ${escapeHtml(fetchedDate)}</p>
        <h1 class="page-title">找到适合你的声音模型。</h1>
        <p class="page-subtitle">区分官方预设音色、无参考设计/随机声线与仅克隆模型；代码与权重许可分列，仓库元信息来自公开实查。</p>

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
            placeholder="搜索模型、仓库或模式（如 Qwen、Kokoro、CosyVoice、预设）"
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
          <span class="tag-chip tag-chip--blue tabular">当前显示 ${filtered.length} / ${allModels.length} 个项目 · 实查日期 ${escapeHtml(fetchedDate)}</span>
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
                    const voices = getVoicesForSlug(model.slug);
                    const zhVoices = voices.filter((v) => v.zh_applicable).length;
                    const generatedMp3Count = getModelGeneratedCount(model.slug);
                    const isTool = model.non_clone_mode === 'tool_excluded';
                    const isCloneOnly = model.non_clone_mode === 'clone_only';
                    const isPreset = model.non_clone_mode === 'official_preset';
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
                            <span class="catalog-row-label">代码 / 权重许可</span>
                            <a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ 分列条款</a>
                          </div>
                          <div class="catalog-row">
                            <span class="catalog-row-label">无克隆基础测</span>
                            ${
                              generatedMp3Count > 0
                                ? `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ ${zhVoices} 中文音色可听（${generatedMp3Count} 条）</a>`
                                : voices.length > 0
                                  ? `<a href="#/models/${escapeHtml(model.slug)}" class="catalog-row-val catalog-row-val--link">→ ${zhVoices} 中文音色（未生成）</a>`
                                  : isTool
                                    ? '<span class="catalog-row-val">→ 工具参考（不入榜）</span>'
                                    : isCloneOnly
                                      ? '<span class="catalog-row-val">→ 仅克隆（本轮不支持）</span>'
                                      : '<span class="catalog-row-val">→ 无固定命名音色（单列）</span>'
                            }
                          </div>
                        </div>
                        <div class="catalog-card-footer">
                          <a href="#/models/${escapeHtml(model.slug)}" class="btn-text-link" style="min-height:36px;padding:0;">
                            了解项目 <span aria-hidden="true">›</span>
                          </a>
                          <span class="tag-chip ${generatedMp3Count > 0 ? 'tag-chip--green' : ''}">${escapeHtml(generatedMp3Count > 0 ? 'CPU 部分实测（不排名）' : isTool ? '非开放权重榜' : isCloneOnly ? '本轮不支持' : '音频未生成')}</span>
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
            <span><strong>目录收录与实测榜严格分开。</strong> ${escapeHtml((state.catalog && state.catalog.source_note) || '')}</span>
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
   View 3: Model Detail (#/models/:slug)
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
  const variants = model.variants || [];
  const selectedVariantId = state.detailVariantBySlug[model.slug] || (variants[0] && variants[0].id);
  const activeVariant = variants.find((v) => v.id === selectedVariantId) || variants[0];

  const catCases = getCasesByCategory(state.detailCategory);
  let activeCase = catCases.find((c) => c.id === state.detailCaseId) || catCases[0] || state.nonCloneCases[0];
  if (activeCase) state.detailCaseId = activeCase.id;

  const runBatch = getRunBatch(model.slug);
  const activeSample = activeCase ? getDefaultSample(model.slug, activeCase.id) : null;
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
  const sharedVoiceCases = getSharedVoiceCases(model.slug);

  const evidenceTabs = [
    { id: 'prompt', label: '原句与观察点' },
    { id: 'asr-a', label: 'ASR A（Paraformer-zh）' },
    { id: 'asr-b', label: 'ASR B（Whisper-large-v3）' },
    { id: 'review', label: '完整性与人工复核' },
  ];

  let evidenceBody = '';
  if (state.detailEvidenceTab === 'prompt') {
    evidenceBody = activeCase
      ? `<strong>观察点说明：</strong>${escapeHtml(activeCase.notes || '以冻结评分规范为准')}${
          activeSample && activeSample.completeness_detail
            ? `<br /><span style="color:#92400e;"><strong>本批默认 pipeline 记录：</strong>${escapeHtml(activeSample.completeness_detail)}</span>`
            : ''
        }`
      : '尚无题目数据。';
  } else if (state.detailEvidenceTab === 'asr-a') {
    evidenceBody = runBatch
      ? '本批仅完成 CPU 单 seed 官方音色实跑与试听导出，尚未执行 Paraformer-zh 转写评分；不以文件生成等同读对。'
      : '尚未生成无克隆基础测试音频：Paraformer-zh 原始转写与汉字 CER 将在官方音色实跑完成后呈现。';
  } else if (state.detailEvidenceTab === 'asr-b') {
    evidenceBody = runBatch
      ? '本批尚未执行 Whisper-large-v3 核验转写与英文 WER 评分。'
      : '尚未生成无克隆基础测试音频：Whisper-large-v3 核验转写与英文 WER 将在官方音色实跑完成后呈现。';
  } else if (runBatch && Array.isArray(runBatch.completeness_findings) && runBatch.completeness_findings.length > 0) {
    evidenceBody = `
      <strong>已核实默认 pipeline 完整性发现（尚未完成正式人工盲听）：</strong>
      <ul class="findings-list">
        ${runBatch.completeness_findings.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
      </ul>
    `;
  } else {
    evidenceBody = '尚未进入人工复核：长短口播完整性、多音字与数字数学抽检结果将在跑测完成后呈现。';
  }

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:0;">
      <div class="container">
        <nav class="breadcrumb" aria-label="面包屑导航">
          <a href="#/models">模型目录</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">${escapeHtml(model.name)}</span>
        </nav>

        <div class="detail-hero">
          <div>
            <p class="eyebrow">${escapeHtml(model.non_clone_label)} · ★ ${escapeHtml(formatStars(model.stars))}（${escapeHtml(model.fetched_at || '2026-12-15')} 实查）</p>
            <h1 class="page-title">${escapeHtml(model.name)}</h1>
            <p class="page-subtitle" style="margin-inline:0;">${escapeHtml(model.summary)}</p>

            <div class="variant-switcher" role="group" aria-label="模型规格切换">
              ${variants
                .map(
                  (variant) => `
                    <button
                      type="button"
                      class="variant-btn"
                      data-variant-id="${escapeHtml(variant.id)}"
                      aria-pressed="${activeVariant && variant.id === activeVariant.id}"
                    >${escapeHtml(variant.label)}</button>
                  `
                )
                .join('')}
            </div>

            <p style="margin:10px 0 0;font-size:13px;color:var(--ink-tertiary);">
              当前规格：<strong>${escapeHtml(activeVariant ? activeVariant.full_name : model.name)}</strong> · 上游仓库 <code>${escapeHtml(model.repo)}</code> · 最近推送 ${escapeHtml(model.pushed_at || '—')}
            </p>

            <div class="detail-actions">
              <a href="${escapeHtml(model.repo_url)}" target="_blank" rel="noopener noreferrer" class="btn-subtle-pill">
                查看 GitHub 仓库 <span aria-hidden="true">↗</span>
              </a>
              ${
                !isTool && !isCloneOnly
                  ? `<button type="button" class="btn-primary-pill" id="detail-add-compare">
                      ${PLAY_SVG}
                      前往无克隆横评榜
                    </button>`
                  : ''
              }
            </div>
          </div>

          <div class="detail-accent-wrap">
            <canvas id="detail-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
          </div>
        </div>
      </div>
    </section>

    <div style="background:#fff;border-top:1px solid var(--border-subtle);border-bottom:1px solid var(--border-subtle);">
      <div class="container">
        <div class="license-strip" style="border:none;">
          <div class="license-col">
            <h2>代码许可</h2>
            <p>${escapeHtml(model.licenses.code)}</p>
          </div>
          <div class="license-col">
            <h2>权重许可</h2>
            <p>${escapeHtml(model.licenses.weights)}</p>
          </div>
          <div class="license-col">
            <h2>输出与使用边界</h2>
            <p>${escapeHtml(model.licenses.output)}</p>
          </div>
        </div>
      </div>
    </div>

    <section class="wash-section">
      <div class="container detail-grid">
        <div>
          ${
            allModelVoices.length > 0
              ? `
                <article class="surface-card detail-history-card">
                  <div class="section-header-row" style="margin-bottom:8px;">
                    <h2 style="margin:0;">已核实官方预设音色（${allModelVoices.length} 个）</h2>
                    <span class="tag-chip ${generatedVoiceCount > 0 ? 'tag-chip--green' : ''}">
                      ${
                        generatedVoiceCount > 0
                          ? `中文 ${generatedVoiceCount} 音色可听 · 其余 ${allModelVoices.length - generatedVoiceCount} 个未生成`
                          : '音频状态：未生成'
                      }
                    </span>
                  </div>
                  <p style="margin:0;font-size:13px;color:var(--ink-secondary);">
                    ${escapeHtml(model.non_clone_note)}（后端要求 <code>reference_audio=null</code>，不使用任何克隆参考音。${
                      runBatch ? `当前可听样本来自 CPU 单 seed ${escapeHtml(runBatch.seed)} 实跑，未 ASR/人工评分。` : ''
                    }）
                  </p>
                  <div class="category-pills" role="group" aria-label="按语言筛选官方音色" style="margin-top:12px;">
                    <button type="button" class="cat-pill" data-detail-vlang="zh" aria-pressed="${activeVoiceLang === 'zh'}">中文适用 (${allModelVoices.filter((v) => v.zh_applicable).length})</button>
                    <button type="button" class="cat-pill" data-detail-vlang="all" aria-pressed="${activeVoiceLang === 'all'}">全部 (${allModelVoices.length})</button>
                    <button type="button" class="cat-pill" data-detail-vlang="other" aria-pressed="${activeVoiceLang === 'other'}">其他语言 (${allModelVoices.filter((v) => !v.zh_applicable).length})</button>
                  </div>
                  <div class="detail-history-list">
                    ${filteredModelVoices
                      .map((v) => {
                        const voiceSamples = sharedVoiceCases
                          .map((cid) => getVoiceSample(model.slug, v.voice_id, cid))
                          .filter(Boolean);
                        return `
                          <div class="detail-history-item">
                            <div class="detail-history-top">
                              <div>
                                <strong><code>${escapeHtml(v.voice_id)}</code></strong>
                                <span class="tag-chip ${v.zh_applicable ? 'tag-chip--green' : ''}" style="margin-left:6px;">${escapeHtml(v.language)}</span>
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
                                              data-play-label="${escapeHtml(model.name)} ${escapeHtml(v.voice_id)} · ${escapeHtml(vs.case_id)}"
                                              aria-pressed="false"
                                            >
                                              <span data-play-icon>${PLAY_SVG}</span>
                                              听 ${escapeHtml(vs.case_id)} (${formatDurationShort(vs.audio_seconds)})
                                            </button>
                                          `
                                        )
                                        .join('')}
                                    </div>`
                                  : `<button type="button" class="lb-audio-disabled" disabled aria-label="${escapeHtml(v.voice_id)} 官方音色试听（未生成）">
                                      ${PLAY_SVG}
                                      音频未生成
                                    </button>`
                              }
                            </div>
                            <p style="margin:0;font-size:13px;color:var(--ink-secondary);">${escapeHtml(v.description)}</p>
                            <p class="history-meta-line">
                              权重：<code>${escapeHtml(v.checkpoint)}</code> · 调用：<code>${escapeHtml(v.backend_mode)}</code>${
                                voiceSamples.length > 0
                                  ? ` · 已生成 ${v.sample_count || voiceSamples.length} 条（CPU · seed ${escapeHtml(runBatch ? runBatch.seed : 20261215)}）`
                                  : ''
                              } ·
                              <a href="${escapeHtml(v.source_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);">上游来源 ↗</a>
                            </p>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </article>
              `
              : `
                <article class="surface-card" style="margin-bottom:20px;">
                  <div class="section-header-row" style="margin-bottom:8px;">
                    <h2 style="margin:0;">无克隆能力说明</h2>
                    <span class="tag-chip tag-chip--tool">${escapeHtml(model.non_clone_label)}</span>
                  </div>
                  <p style="margin:0;font-size:14px;color:var(--ink-secondary);">${escapeHtml(model.non_clone_note)}</p>
                </article>
              `
          }

          <article class="surface-card">
            <div class="section-header-row" style="margin-bottom:14px;">
              <h2 style="margin:0;">无克隆基础集复核位（25 题 · ${runBatch ? 'CPU 部分实测，未评分' : '待测'}）</h2>
              <span class="tag-chip ${runBatch ? 'status-pill--partial' : ''} tabular">
                ${runBatch ? '25 文件已生成 ≠ 25 题质量通过（不排名）' : `活跃基础题：${state.nonCloneCases.length || 25} 题（clone 4 题暂不评分）`}
              </span>
            </div>

            ${
              isTool || isCloneOnly
                ? `<p style="margin:0;font-size:14px;color:var(--ink-secondary);">
                    ${
                      isTool
                        ? `该项目属于 <strong>${escapeHtml(model.kind_label)}</strong>，仅作工程与接口对照，不进入开放权重模型质量榜。`
                        : '该项目在当前官方发布版本中属于仅克隆/参考音驱动模型，本轮无克隆基础测试明确标注为「不支持」，绝不使用官方示例录音伪装非克隆。'
                    }
                  </p>`
                : `
                  <div class="category-pills" role="group" aria-label="按无克隆基础题库分类筛选">
                    ${ACTIVE_NON_CLONE_CATEGORIES.map((cat) => {
                      const hasTruncInCat =
                        runBatch &&
                        getCasesByCategory(cat.id).some((c) => {
                          const s = getDefaultSample(model.slug, c.id);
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
                      <div>
                        <label class="visually-hidden" for="detail-case-select">选择复核题号</label>
                        <select id="detail-case-select" class="glass-select">
                          ${catCases
                            .map((c) => {
                              const s = getDefaultSample(model.slug, c.id);
                              const suffix =
                                s && s.completeness_flag === 'hard_truncated_510_phonemes'
                                  ? ' ⚠ 510音素硬截断'
                                  : s && s.completeness_flag
                                    ? ' ⓘ 符号待核'
                                    : '';
                              return `<option value="${escapeHtml(c.id)}" ${activeCase && c.id === activeCase.id ? 'selected' : ''}>${escapeHtml(c.id)}${suffix}</option>`;
                            })
                            .join('')}
                        </select>
                      </div>
                      ${
                        activeSample
                          ? activeSample.completeness_flag === 'hard_truncated_510_phonemes'
                            ? '<span class="truncation-badge">⚠ 510 音素硬截断 · 未评分</span>'
                            : '<span class="tag-chip tag-chip--green">CPU 单 seed 已生成 · 未评分</span>'
                          : '<span class="tag-chip">状态：官方音色音频未生成</span>'
                      }
                    </div>

                    <div class="prompt-well">${escapeHtml(activeCase ? activeCase.text : '题库加载中…')}</div>

                    ${renderCompletenessAlert(activeSample)}

                    <div class="audio-disabled-bar ${activeSample ? 'audio-playable-bar' : ''}">
                      ${
                        activeSample
                          ? `<button
                              type="button"
                              class="play-btn-circle play-btn-circle--blue play-btn-circle--playable"
                              data-play-track="${escapeHtml(activeSample.id)}"
                              data-play-url="${escapeHtml(activeSample.mp3_rel_path)}"
                              data-play-label="${escapeHtml(model.name)} ${escapeHtml(activeSample.voice_id)} · ${escapeHtml(activeSample.case_id)}"
                              aria-pressed="false"
                              aria-label="播放 ${escapeHtml(activeSample.case_id)}（${escapeHtml(activeSample.voice_id)}）"
                            >
                              <span data-play-icon>${PLAY_SVG}</span>
                            </button>`
                          : `<button
                              type="button"
                              class="play-btn-circle play-btn-circle--blue"
                              disabled
                              aria-label="播放当前题目官方音色试听（未生成）"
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
                    <p style="margin:8px 0 0;font-size:12.5px;color:var(--ink-tertiary);">
                      ${
                        activeSample
                          ? `音色 <code>${escapeHtml(activeSample.voice_id)}</code> · seed <code>${escapeHtml(activeSample.seed)}</code> · CPU 8 线程（无参考音）· 音频 ${activeSample.audio_seconds}s · 生成 ${activeSample.generation_seconds}s · RTF ${activeSample.rtf}× · MP3 <code>${escapeHtml(activeSample.mp3_sha256.slice(0, 12))}</code> · WAV <code>${escapeHtml(activeSample.wav_sha256.slice(0, 12))}</code>`
                          : '该模型无克隆基础测试音频尚未生成 · 完成后将提供符合官方权重条款的试听音频与校验哈希'
                      }
                    </p>

                    <div class="evidence-tabs" role="tablist" aria-label="复核证据切换" data-roving-tabs>
                      ${evidenceTabs
                        .map(
                          (t) => `
                            <button
                              type="button"
                              role="tab"
                              class="evidence-tab"
                              id="ev-tab-${t.id}"
                              aria-selected="${t.id === state.detailEvidenceTab}"
                              tabindex="${t.id === state.detailEvidenceTab ? '0' : '-1'}"
                              data-evidence-tab="${t.id}"
                            >${escapeHtml(t.label)}</button>
                          `
                        )
                        .join('')}
                    </div>

                    <div class="evidence-panel-inner" role="tabpanel" aria-labelledby="ev-tab-${state.detailEvidenceTab}">
                      ${evidenceBody}
                    </div>

                    <div class="evidence-actions-row">
                      ${
                        activeSample
                          ? `<span class="tag-chip tabular">批次：${escapeHtml(runBatch ? runBatch.batch_id : '')}</span>
                             <span class="tag-chip">未经过双 ASR / 人工盲听</span>`
                          : `<button type="button" class="btn-disabled-chip" disabled>查看音频信息（未生成）</button>
                             <button type="button" class="btn-disabled-chip" disabled>下载证据包（未生成）</button>`
                      }
                    </div>
                  </div>
                `
            }
          </article>
        </div>

        <aside class="surface-card">
          <h2>项目与测试记录</h2>
          <ul class="kv-list tabular">
            <li class="kv-row"><span class="kv-key">项目类型</span><span class="kv-val">${escapeHtml(model.kind_label)}</span></li>
            <li class="kv-row"><span class="kv-key">无克隆能力</span><span class="kv-val">${escapeHtml(model.non_clone_label)}</span></li>
            <li class="kv-row"><span class="kv-key">测试状态</span><span class="kv-val">${runBatch ? '部分实测（不排名）' : isTool ? '工具参考' : isCloneOnly ? '不支持' : '待测'}</span></li>
            <li class="kv-row"><span class="kv-key">GitHub Stars</span><span class="kv-val">${escapeHtml(formatStars(model.stars))} (${escapeHtml(model.fetched_at || '—')})</span></li>
            <li class="kv-row"><span class="kv-key">仓库最近推送</span><span class="kv-val">${escapeHtml(model.pushed_at || '—')}</span></li>
            <li class="kv-row"><span class="kv-key">已核实官方音色</span><span class="kv-val">${
              allModelVoices.length > 0
                ? generatedVoiceCount > 0
                  ? `${generatedVoiceCount} / ${allModelVoices.length} 已生成（${getModelGeneratedCount(model.slug)} 条 MP3）`
                  : `${allModelVoices.length} 个（未生成）`
                : '无固定命名预设'
            }</span></li>
            <li class="kv-row"><span class="kv-key">运行硬件 / seed</span><span class="kv-val">${
              runBatch ? `CPU (8 线程) · 单 seed ${escapeHtml(runBatch.seed)}` : '—'
            }</span></li>
            <li class="kv-row"><span class="kv-key">25 题 RTF 中位数</span><span class="kv-val">${
              runBatch && runBatch.summary ? `${runBatch.summary.base25_rtf_median_cpu}×（CPU · 含截断影响）` : '—'
            }</span></li>
            <li class="kv-row"><span class="kv-key">评分状态</span><span class="kv-val">${runBatch ? '未 ASR / 未人工评分' : '—'}</span></li>
            <li class="kv-row"><span class="kv-key">首包延迟 TTFA</span><span class="kv-val">${activeVariant && activeVariant.streaming ? '—' : '不支持（非流式）'}</span></li>
          </ul>

          <div class="info-callout">
            ⓘ ${
              runBatch
                ? escapeHtml(runBatch.resource_caveat || runBatch.scoring_note)
                : isTool
                  ? '此条目为工程/接口工具参考，不进入开放权重模型质量榜。'
                  : isCloneOnly
                    ? '仅克隆模型不参与本轮无克隆官方音色基础测试。'
                    : '无克隆官方音色基础测试尚未跑完；所有客观指标与资源数据均在实跑核验后公开。'
            }
          </div>

          <div class="resource-links">
            <h3>原始资料与音色来源</h3>
            <div class="resource-link-row">
              <a href="${escapeHtml(model.repo_url)}" target="_blank" rel="noopener noreferrer">项目仓库 ↗</a>
              <a href="${escapeHtml(model.weights_url)}" target="_blank" rel="noopener noreferrer">模型权重/发布页 ↗</a>
              ${
                runBatch && runBatch.license_info && runBatch.license_info.voices_source_url
                  ? `<a href="${escapeHtml(runBatch.license_info.voices_source_url)}" target="_blank" rel="noopener noreferrer">官方音色表 (VOICES.md) ↗</a>`
                  : ''
              }
              <a href="#/methodology">评测协议 ↗</a>
            </div>
          </div>
        </aside>
      </div>
    </section>
  `;

  mountWaveEngine('detail-wave-canvas', 'accent', model.slug);

  document.querySelectorAll('[data-variant-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.detailVariantBySlug[model.slug] = btn.dataset.variantId;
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
  if (addCompareBtn) {
    addCompareBtn.addEventListener('click', () => {
      const configs = state.snapshot ? state.snapshot.configs : [];
      const matching = configs.find((c) => c.id === (activeVariant && activeVariant.id) || c.modelSlug === model.slug);
      if (matching) state.compareModelA = matching.id;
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

  document.querySelectorAll('[data-evidence-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.detailEvidenceTab = btn.dataset.evidenceTab;
      renderModelDetail(model.slug);
    });
  });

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
  const sharedCases = getSharedVoiceCases('kokoro');
  const activeVoiceCase = sharedCases.includes(state.voiceDirCaseId) ? state.voiceDirCaseId : sharedCases[0];
  state.voiceDirCaseId = activeVoiceCase;
  const activeCaseObj = getNonCloneCaseById(activeVoiceCase);

  const filtered = allVoices.filter((v) => {
    if (state.voiceLangFilter === 'zh') return v.zh_applicable;
    if (state.voiceLangFilter === 'other') return !v.zh_applicable;
    return true;
  });

  return `
    <section class="history-archive-section" aria-labelledby="official-voices-heading">
      <div class="container">
        <div class="section-header-row">
          <h2 id="official-voices-heading" class="section-title">官方预设音色目录（已核实）</h2>
          <span class="tag-chip tag-chip--blue tabular">共 ${allVoices.length} 个已核实音色 · ${generatedCount} 个中文预设可听（中文适用 ${zhCount} · 其他语言 ${otherCount}）</span>
        </div>

        <div class="history-banner">
          <strong>口径说明：</strong>${escapeHtml((state.officialVoices && state.officialVoices.source_note) || '')}
          当前 Kokoro-82M 8 个官方中文预设已完成 CPU 单 seed 20261215 同题样本生成（<code>clarity-01</code> 与 <code>prosody-01</code>），未经过双 ASR / 人工盲听评分；其余 ${allVoices.length - generatedCount} 个音色保持「未生成」。
        </div>

        <div class="history-case-bar">
          <div class="filter-pills" role="group" aria-label="按语言筛选官方预设音色" style="margin-top:0;justify-content:flex-start;">
            <button type="button" class="filter-pill" data-voice-lang="zh" aria-pressed="${state.voiceLangFilter === 'zh'}">中文适用 (${zhCount})</button>
            <button type="button" class="filter-pill" data-voice-lang="all" aria-pressed="${state.voiceLangFilter === 'all'}">全部语言 (${allVoices.length})</button>
            <button type="button" class="filter-pill" data-voice-lang="other" aria-pressed="${state.voiceLangFilter === 'other'}">其他语言 (${otherCount})</button>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <label for="voice-dir-case-select" style="font-size:13px;color:var(--ink-secondary);font-weight:600;">同题对听句：</label>
            <select id="voice-dir-case-select" class="glass-select">
              ${sharedCases
                .map((cid) => `<option value="${escapeHtml(cid)}" ${cid === activeVoiceCase ? 'selected' : ''}>${escapeHtml(cid)}</option>`)
                .join('')}
            </select>
            <span class="tag-chip">核查日期：${escapeHtml((state.officialVoices && state.officialVoices.fetched_at) || '2026-12-15')}</span>
          </div>
        </div>

        ${
          activeCaseObj
            ? `<p class="history-text-quote"><strong>${escapeHtml(activeCaseObj.id)}</strong>：${escapeHtml(activeCaseObj.text)}</p>`
            : ''
        }

        <div class="lb-table-shell" role="region" aria-label="已核实官方预设音色列表" tabindex="0">
          <table class="lb-table">
            <caption class="visually-hidden">已核实官方预设音色列表（同题 ${escapeHtml(activeVoiceCase)} 对听）</caption>
            <thead>
              <tr>
                <th scope="col">音色 ID</th>
                <th scope="col">所属模型与权重</th>
                <th scope="col">语言</th>
                <th scope="col">后端模式</th>
                <th scope="col">同题试听（${escapeHtml(activeVoiceCase)}）</th>
                <th scope="col" style="text-align:center;">来源</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map((v) => {
                  const sample = getVoiceSample(v.model_slug, v.voice_id, activeVoiceCase);
                  return `
                    <tr>
                      <th scope="row">
                        <div class="lb-model-name"><code>${escapeHtml(v.voice_id)}</code></div>
                        <span class="lb-model-lic">${escapeHtml(v.description)}</span>
                      </th>
                      <td data-label="模型与权重">
                        <a href="#/models/${escapeHtml(v.model_slug)}" style="font-weight:600;color:var(--accent);">${escapeHtml(v.model_name)} ↗</a>
                        <span class="lb-model-lic"><code>${escapeHtml(v.checkpoint)}</code></span>
                      </td>
                      <td data-label="语言">
                        <span class="tag-chip ${v.zh_applicable ? 'tag-chip--green' : ''}">${escapeHtml(v.language)}</span>
                      </td>
                      <td data-label="后端模式">
                        <code style="font-size:12px;">${escapeHtml(v.backend_mode)}</code>
                      </td>
                      <td data-label="同题试听">
                        ${
                          sample
                            ? `<button
                                type="button"
                                class="lb-audio-playable"
                                data-play-track="${escapeHtml(sample.id)}"
                                data-play-url="${escapeHtml(sample.mp3_rel_path)}"
                                data-play-label="${escapeHtml(v.model_name)} ${escapeHtml(v.voice_id)} · ${escapeHtml(activeVoiceCase)}"
                                aria-pressed="false"
                                aria-label="播放 ${escapeHtml(v.voice_id)} 在 ${escapeHtml(activeVoiceCase)} 的试听"
                              >
                                <span data-play-icon>${PLAY_SVG}</span>
                                试听 (${formatDurationShort(sample.audio_seconds)})
                              </button>`
                            : `<button type="button" class="lb-audio-disabled" disabled aria-label="${escapeHtml(v.voice_id)} 试听（未生成）">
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
  const viewObj = BENCHMARK_VIEWS[state.lbView] || BENCHMARK_VIEWS.objective;
  const activeMetric =
    viewObj.metrics.find((m) => m.id === state.lbMetric) || viewObj.metrics[0];
  state.lbMetric = activeMetric.id;

  const allConfigs = state.snapshot ? state.snapshot.configs : [];
  const visibleConfigs =
    state.lbCondition === 'all'
      ? allConfigs
      : allConfigs.filter((cfg) => cfg.conditionId === state.lbCondition);
  const comparableCount = getComparableCount(visibleConfigs, viewObj.id, activeMetric.id, state.lbCondition);
  const posterAllowed = comparableCount >= MIN_POSTER_CONFIGS;
  const activeCondObj = PROTOCOL_CONDITIONS.find((c) => c.id === state.lbCondition) || PROTOCOL_CONDITIONS[0];

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:28px;">
      <div class="container">
        <div class="lb-hero">
          <div>
            <h1 class="page-title">按你的标准，比较。</h1>
            <p class="page-subtitle" style="margin-inline:0;">无克隆官方音色基础测试：读字、自然度、资源消耗分列展示，不混入克隆样本或工具接口。</p>
          </div>
          <div class="lb-accent-wrap">
            <canvas id="lb-wave-canvas" class="wave-canvas" aria-hidden="true"></canvas>
          </div>
        </div>

        ${renderCompareBar({ showCaseSelect: true, showPreview: true, idPrefix: 'lb-ab' })}
      </div>
    </section>

    <section class="wash-section">
      <div class="container">
        <div class="lb-controls-header">
          <div>
            <h2 class="section-title">无克隆基础横评榜（部分试听 · 暂不排名）</h2>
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

            <label class="visually-hidden" for="lb-cond-select">测试条件</label>
            <select id="lb-cond-select" class="glass-select">
              ${PROTOCOL_CONDITIONS.map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${c.id === state.lbCondition ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
              ).join('')}
            </select>

            <label class="visually-hidden" for="lb-suite-select">评测版本</label>
            <select id="lb-suite-select" class="glass-select">
              ${SUITE_VERSIONS.map(
                (s) =>
                  `<option value="${escapeHtml(s.id)}" ${s.id === state.lbSuite ? 'selected' : ''}>${escapeHtml(s.label)}</option>`
              ).join('')}
            </select>
          </div>

          <a href="#/methodology" class="btn-text-link">指标说明 <span aria-hidden="true">›</span></a>
        </div>

        <p style="margin:12px 0 0;font-size:13px;color:var(--ink-secondary);">
          <span class="source-badge" style="margin-left:0;margin-right:6px;">${escapeHtml(viewObj.sourceTag)}</span>
          ${escapeHtml(activeMetric.note)}
          ${
            state.lbCondition === 'all'
              ? ' · 当前为全硬件分列视图（CPU 与 RTX 3090 严格标记硬件条件、不混排）。'
              : ` · 已按「${escapeHtml(activeCondObj.label)}」过滤（共 ${visibleConfigs.length} 项配置）。`
          }
        </p>

        <div class="lb-table-shell" role="region" aria-label="无克隆基础横评榜主表" tabindex="0">
          <table class="lb-table">
            <caption class="visually-hidden">
              ${escapeHtml(activeMetric.label)}（来源：${escapeHtml(viewObj.sourceTag)}）无克隆基础横评表
            </caption>
            <thead>
              <tr>
                <th scope="col" style="width:52px;"><span class="visually-hidden">选择对比</span></th>
                <th scope="col">官方预设模型配置</th>
                <th scope="col">默认中文音色</th>
                <th scope="col">记录状态</th>
                <th scope="col">
                  ${escapeHtml(activeMetric.label)}
                  <span class="source-badge">${escapeHtml(viewObj.sourceTag)}</span>
                </th>
                <th scope="col">同题试听（${escapeHtml(state.selectedCaseId)}）</th>
                <th scope="col" style="width:72px;text-align:center;">详情</th>
              </tr>
            </thead>
            <tbody>
              ${visibleConfigs
                .map((cfg) => {
                  const statusInfo = STATUS_META[cfg.status] || STATUS_META.not_run;
                  const isChecked =
                    cfg.id === state.compareModelA || cfg.id === state.compareModelB;
                  const val =
                    cfg.metrics &&
                    cfg.metrics[viewObj.id] &&
                    cfg.metrics[viewObj.id][activeMetric.id];
                  const isPartial = cfg.status === 'partial';
                  const rowSample = getDefaultSample(cfg.modelSlug, state.selectedCaseId);
                  let metricCellHtml = '—';
                  if (val !== null && val !== undefined) {
                    const caveatHtml =
                      viewObj.id === 'resources' && activeMetric.id === 'rtf_median' && cfg.device === 'cpu'
                        ? '<span class="rtf-caveat-inline">CPU 8线程单 seed · 受 narration-02/03 510 音素截断影响 · 不与 GPU 混排</span>'
                        : '';
                    metricCellHtml = `${escapeHtml(`${val}${activeMetric.unit}`)}${caveatHtml}`;
                  } else if (isPartial && viewObj.id === 'resources' && activeMetric.id === 'peak_vram_gb') {
                    metricCellHtml = '—<span class="rtf-caveat-inline">CPU 实跑（未占显存）</span>';
                  } else if (isPartial && viewObj.id === 'resources' && activeMetric.id === 'ttfa_median') {
                    metricCellHtml = '不支持<span class="rtf-caveat-inline">非流式批处理</span>';
                  } else if (isPartial) {
                    metricCellHtml = '—<span class="rtf-caveat-inline">未 ASR / 人工评分</span>';
                  }

                  return `
                    <tr class="${isChecked ? 'is-selected' : ''}">
                      <td data-label="加入 A/B">
                        <input
                          type="checkbox"
                          class="lb-check"
                          data-lb-pick="${escapeHtml(cfg.id)}"
                          ${isChecked ? 'checked' : ''}
                          aria-label="勾选 ${escapeHtml(cfg.name)} 参与同题 A/B 对比"
                        />
                      </td>
                      <th scope="row">
                        <div class="lb-model-cell">
                          <span class="model-monogram model-monogram--sm" aria-hidden="true">${escapeHtml(cfg.monogram)}</span>
                          <div>
                            <div class="lb-model-name">${escapeHtml(cfg.name)}</div>
                            <span class="lb-model-lic">
                              <a href="#/models/${escapeHtml(cfg.modelSlug)}">${escapeHtml(cfg.licenseShort)} ↗</a>
                            </span>
                          </div>
                        </div>
                      </th>
                      <td data-label="默认中文音色"><code>${escapeHtml(cfg.defaultVoice)}</code></td>
                      <td data-label="记录状态">
                        <span class="status-pill ${isPartial ? 'status-pill--partial' : ''}" title="${escapeHtml(statusInfo.description)}">${escapeHtml(statusInfo.label)}</span>
                        <span class="lb-model-lic">${escapeHtml(cfg.conditionLabel || (cfg.device === 'cpu' ? 'CPU 8 线程' : 'RTX 3090 24GB'))}</span>
                      </td>
                      <td data-label="${escapeHtml(activeMetric.label)}" class="tabular" style="font-weight:600;">
                        ${metricCellHtml}
                      </td>
                      <td data-label="同题试听">
                        ${
                          rowSample
                            ? `<div class="voice-play-group">
                                <button
                                  type="button"
                                  class="lb-audio-playable"
                                  data-play-track="${escapeHtml(rowSample.id)}"
                                  data-play-url="${escapeHtml(rowSample.mp3_rel_path)}"
                                  data-play-label="${escapeHtml(cfg.name)} ${escapeHtml(rowSample.voice_id)} · ${escapeHtml(state.selectedCaseId)}"
                                  aria-pressed="false"
                                  aria-label="播放 ${escapeHtml(cfg.name)} 在 ${escapeHtml(state.selectedCaseId)} 的试听"
                                >
                                  <span data-play-icon>${PLAY_SVG}</span>
                                  试听 (${formatDurationShort(rowSample.audio_seconds)})
                                </button>
                                ${
                                  rowSample.completeness_flag === 'hard_truncated_510_phonemes'
                                    ? '<span class="truncation-badge" title="kokoro/pipeline.py L429 510 音素硬截断">⚠ 硬截断</span>'
                                    : ''
                                }
                              </div>`
                            : `<button
                                type="button"
                                class="lb-audio-disabled"
                                disabled
                                aria-label="播放 ${escapeHtml(cfg.name)} 在 ${escapeHtml(state.selectedCaseId)} 的音频（未生成）"
                              >
                                ${PLAY_SVG}
                                音频未生成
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
            <h3>无克隆官方音色基础测试完成后，按同一条件排序。</h3>
            <p>当前仅 Kokoro-82M 接入 CPU 单 seed 试听（未 ASR / 人工评分、narration-02/03 存在默认 510 音素硬截断），保持 <code>partial</code> 不排名；25 文件生成不等于 25 题质量通过。仅克隆模型标「不支持」，GPU 外部争抢受扰记录不入榜。</p>
          </div>
          <div class="poster-btn-stack">
            <button
              type="button"
              class="poster-btn"
              ${posterAllowed ? '' : 'disabled'}
              aria-describedby="poster-gate-hint"
            >生成单维海报</button>
            <span id="poster-gate-hint" class="poster-btn-hint tabular">
              需至少 ${MIN_POSTER_CONFIGS} 个同条件有效配置（当前 ${comparableCount} 个）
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

  document.querySelectorAll('[data-lb-pick]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.lbPick;
      if (chk.checked && id !== state.compareModelA && id !== state.compareModelB) {
        state.compareModelB = state.compareModelA;
        state.compareModelA = id;
      }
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
      announce(`已切换官方音色目录对听题号为 ${state.voiceDirCaseId}`);
    });
  }

  bindRovingTabs();
  syncAudioDomState();
}

/* ==========================================================================
   View 5: Methodology (#/methodology)
   ========================================================================== */

function renderMethodology() {
  document.title = '评测方法与题库 | Chinese TTS Bench';
  const filteredCases = getCasesByCategory(state.methodCategory);

  appRoot.innerHTML = `
    <section class="page-hero-band" style="padding-bottom:24px;">
      <div class="container">
        <p class="eyebrow">BENCHMARK PROTOCOL · NON-CLONE BASE SUITE</p>
        <h1 class="page-title">评测方法与边界。</h1>
        <p class="page-subtitle" style="margin-inline:0;max-width:740px;">
          本轮全面切换为无克隆官方音色基础测试。不做黑盒综合总分；每项指标严格区分来源、条件、样本分母与复核状态，确保可独立回听与复核。
        </p>

        <div class="method-grid">
          <article class="method-card">
            <h2>1. 无克隆基础测试（25 题主方向）</h2>
            <ul>
              <li><strong>无参考音调用</strong>：全程 <code>reference_audio=null</code>，不采集、不上传、不展示任何个人克隆声音。</li>
              <li><strong>25 题基础集</strong>：取自冻结题库 <code>cases.jsonl</code> 中无需参考音的 6 类共 25 题（清晰度 5、断句情绪 5、口播 3、数字 4、数学 4、中英混合 4）。</li>
              <li><strong>旧方案边界</strong>：题库中的 4 条 <code>clone</code> 题仅作为旧方案记录保留，本轮无克隆基础测<strong>暂不评分</strong>。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>2. 官方音色、随机声线与仅克隆严格分列</h2>
            <ul>
              <li><strong>官方预设音色</strong>：使用各项目官方发布的固定命名预设音色（如 Qwen3-TTS CustomVoice、Kokoro-82M、CosyVoice-300M-SFT），按语言标注中文适用范围。</li>
              <li><strong>无参考设计/随机声线</strong>：如 VoxCPM2 Voice Design、ChatTTS 随机声线等，冻结 seed 单列展示，不冒充官方命名 speaker。</li>
              <li><strong>仅克隆模型</strong>：如 IndexTTS、F5-TTS、GLM-TTS 等明确标「不支持」，绝不使用官方 <code>example.wav</code> 伪装非克隆。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>3. 完整性、双 ASR 与资源防污染</h2>
            <ul>
              <li><strong>生成成功 ≠ 读对</strong>：长短口播须经转写核查与人工听审确认无漏句、复读或截断；未完成评分核验时仅提供试听与运行事实。</li>
              <li><strong>双 ASR 与槽位</strong>：中文主值 Paraformer-zh、核验与英文 WER 采用 Whisper-large-v3；数字/数学按顺序敏感槽位白名单 + 20% 确定性抽检。</li>
              <li><strong>单题保护与 GPU 监控</strong>：单题超时保护 + 跑前/跑中持续监控 GPU0 外部进程；检测到外部争抢的受扰题单独标注，不作为干净资源值入榜。</li>
            </ul>
          </article>

          <article class="method-card">
            <h2>4. 缺失口径与 Top N 海报门槛</h2>
            <ul>
              <li><code>未测</code>、<code>不支持</code>、<code>运行失败</code>、<code>拒答</code> 四类状态严格分开，绝不统一写 N/A 或按 0 分排序。</li>
              <li>仓库元信息、官方音色列表与实测得分分离展示；推理框架（Sherpa-ONNX）与在线闭源接口（Edge-TTS）不进入开放权重模型榜。</li>
              <li>单维 Top N 海报仅在同协议下有效可比较配置 <strong>≥ 3</strong> 时开放导出。</li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <section class="wash-section">
      <div class="container suite-browser">
        <div class="section-header-row">
          <h2 class="section-title">v1-mini 公开题库预览</h2>
          <span class="tag-chip tag-chip--blue tabular">本轮无克隆基础集 ${state.nonCloneCases.length || 25} 题 · 题库 SHA256 ${V1_MINI_CASES_SHA256.slice(0, 12)}</span>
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
                          <span class="case-id-code">${escapeHtml(c.id)}</span>
                          <span class="tag-chip ${c.category === 'clone' ? 'tag-chip--tool' : ''}">${escapeHtml(c.category === 'clone' ? 'clone · 旧方案暂不评分' : c.category)}</span>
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
        announce(next === 'voices' ? '已切换至官方音色同题对听' : '已切换至跨模型 25 题视图');
      }
    });
  });

  document.querySelectorAll('[data-ab-voice-case]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      state.compareVoiceCaseId = e.target.value;
      state.caseTextExpanded = false;
      renderCurrentRoute({ keepScroll: true });
      announce(`已切换官方音色对听题号为 ${state.compareVoiceCaseId}`);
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
      announce('已交换 A 与 B 官方音色');
    });
  });

  document.querySelectorAll('[data-ab-case]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      state.selectedCaseId = e.target.value;
      state.caseTextExpanded = false;
      renderCurrentRoute({ keepScroll: true });
      announce(`已切换同题比较题目为 ${state.selectedCaseId}`);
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
      announce('已交换 A 与 B 对比模型');
    });
  });

  document.querySelectorAll('[data-toggle-case-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.caseTextExpanded = !state.caseTextExpanded;
      renderCurrentRoute({ keepScroll: true });
    });
  });

  document.querySelectorAll('[data-toggle-home-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.homePreviewOpen = !state.homePreviewOpen;
      renderCurrentRoute({ keepScroll: true });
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

function syncHeroWaveControls(diag) {
  const pauseBtn = document.getElementById('wave-pause-btn');
  const noteEl = document.getElementById('wave-status-note');

  if (pauseBtn) {
    pauseBtn.textContent = diag.paused ? '继续动效' : '暂停动效';
    pauseBtn.setAttribute('aria-label', diag.paused ? '继续装饰声波动效' : '暂停装饰声波动效');
  }

  if (noteEl) {
    const modeNote = diag.reducedMotion && diag.paused
      ? '已遵循系统减弱动态设置（静止态），可点击「继续动效」开启；装饰视觉，非真实音频输出。'
      : diag.paused
        ? '装饰声波已暂停；仅作视觉装饰，非真实音频输出。'
        : '装饰性光学声波视觉，非模型真实音频输出。';
    const fallbackBadge =
      diag.backend === 'canvas2d'
        ? '<span class="wave-fallback-badge">兼容渲染</span>'
        : diag.backend === 'unavailable'
          ? '<span class="wave-fallback-badge">画布不可用</span>'
          : '';
    noteEl.innerHTML = `${modeNote}${fallbackBadge}`;
  }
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
    onStateChange: (diag) => {
      if (mode === 'hero') syncHeroWaveControls(diag);
    },
  });

  if (state.wavePaused === true && !activeWaveEngine.userPaused) {
    activeWaveEngine.pause();
  } else if (state.wavePaused === false && activeWaveEngine.userPaused) {
    activeWaveEngine.resume();
  }

  if (mode === 'hero') {
    syncHeroWaveControls(activeWaveEngine.getDiagnostics());

    const pauseBtn = document.getElementById('wave-pause-btn');
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        if (!activeWaveEngine) return;
        activeWaveEngine.togglePause();
        state.wavePaused = activeWaveEngine.userPaused;
        announce(state.wavePaused ? '声波动效已暂停' : '声波动效已继续');
      });
    }

    const infoBtn = document.getElementById('wave-info-btn');
    const infoPopover = document.getElementById('wave-info-popover');
    if (infoBtn && infoPopover) {
      infoBtn.addEventListener('click', () => {
        state.waveInfoOpen = !state.waveInfoOpen;
        infoPopover.hidden = !state.waveInfoOpen;
        infoBtn.setAttribute('aria-expanded', String(state.waveInfoOpen));
      });
    }
  }
}

function renderCurrentRoute({ keepScroll = false } = {}) {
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
    nonCloneSamplesCount: state.runs ? state.runs.samples.length : 0,
    abMode: state.abMode,
    selectedCaseId: state.selectedCaseId,
    compareVoiceCaseId: state.compareVoiceCaseId,
    compareVoiceA: state.compareVoiceA,
    compareVoiceB: state.compareVoiceB,
    compareModelA: state.compareModelA,
    compareModelB: state.compareModelB,
    lbView: state.lbView,
    lbMetric: state.lbMetric,
    lbCondition: state.lbCondition,
    lbVisibleConfigIds: (state.snapshot ? state.snapshot.configs : [])
      .filter((cfg) => state.lbCondition === 'all' || cfg.conditionId === state.lbCondition)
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
