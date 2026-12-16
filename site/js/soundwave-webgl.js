/**
 * Real-Time Blue-Silver Optical-Glass Soundwave Engine (v3 · Autonomous Flow & Per-Model Profiles)
 *
 * Pure native WebGL2/WebGL1 procedural 3D optical-glass sculpture with automatic
 * Canvas 2D procedural fallback.
 *
 * Design & Performance Principles:
 *  - Zero pointer/touch deformation, parallax, or mouse-tracking overhead;
 *    canvas is strictly non-interactive (`pointer-events: none`) so page scrolling stays smooth.
 *  - Gentle autonomous time-driven evolution with 3 closed-lenticular 3D optical-glass bodies
 *    (2 in lightweight inner-page `accent` mode) + 10 combed silver-glass wing contour threads
 *    + soft glossy-floor caustic reflection.
 *  - Three decorative geometry families (`flow` | `crest` | `orbit`) paired with deterministic
 *    per-model parameters (`MODEL_WAVE_PROFILES`) so each model keeps a stable, distinct
 *    visual identity across catalog cards and model detail pages. Purely decorative—never
 *    represents quality scores, capabilities, or live audio spectrum analysis.
 *  - Adaptive DPR cap, device tiering, hidden/off-screen auto-pause, prefers-reduced-motion
 *    static default, and Canvas 2D procedural fallback.
 */

const FORM_INDEX = Object.freeze({
  flow: 0,
  crest: 1,
  orbit: 2,
});

/**
 * Deterministic decorative wave profiles keyed by model slug.
 * Purely visual differentiation across models (not mapped to scores or capabilities).
 */
export const MODEL_WAVE_PROFILES = Object.freeze({
  'qwen3-tts': Object.freeze({
    form: 'flow', freqScale: 1.00, phaseOffset: 0.15, crestBias: 0.04, widthScale: 1.00, twistScale: 1.00, ampScale: 1.00, paletteBias: 0.0,
  }),
  indextts: Object.freeze({
    form: 'crest', freqScale: 0.92, phaseOffset: 0.62, crestBias: 0.00, widthScale: 1.08, twistScale: 1.12, ampScale: 1.06, paletteBias: 0.18,
  }),
  voxcpm2: Object.freeze({
    form: 'orbit', freqScale: 1.00, phaseOffset: 0.28, crestBias: 0.00, widthScale: 0.98, twistScale: 1.00, ampScale: 1.00, paletteBias: -0.10,
  }),
  cosyvoice: Object.freeze({
    form: 'flow', freqScale: 0.78, phaseOffset: 1.95, crestBias: 0.17, widthScale: 0.92, twistScale: 0.84, ampScale: 1.10, paletteBias: 0.25,
  }),
  'f5-tts': Object.freeze({
    form: 'crest', freqScale: 1.42, phaseOffset: 2.35, crestBias: -0.07, widthScale: 0.86, twistScale: 1.32, ampScale: 0.96, paletteBias: -0.18,
  }),
  'fish-speech': Object.freeze({
    form: 'orbit', freqScale: 1.28, phaseOffset: 2.05, crestBias: 0.12, widthScale: 1.06, twistScale: 1.26, ampScale: 0.92, paletteBias: 0.12,
  }),
  'moss-tts': Object.freeze({
    form: 'flow', freqScale: 1.22, phaseOffset: 3.10, crestBias: -0.14, widthScale: 1.04, twistScale: 1.18, ampScale: 0.98, paletteBias: -0.14,
  }),
  'glm-tts': Object.freeze({
    form: 'crest', freqScale: 1.16, phaseOffset: 1.15, crestBias: 0.11, widthScale: 0.94, twistScale: 0.95, ampScale: 1.08, paletteBias: 0.20,
  }),
  'gpt-sovits': Object.freeze({
    form: 'orbit', freqScale: 0.88, phaseOffset: 1.35, crestBias: -0.10, widthScale: 0.90, twistScale: 1.15, ampScale: 1.04, paletteBias: 0.08,
  }),
  'spark-tts': Object.freeze({
    form: 'crest', freqScale: 1.32, phaseOffset: 0.15, crestBias: 0.06, widthScale: 0.82, twistScale: 1.24, ampScale: 0.90, paletteBias: -0.06,
  }),
  kokoro: Object.freeze({
    form: 'flow', freqScale: 1.36, phaseOffset: 0.88, crestBias: -0.06, widthScale: 0.78, twistScale: 0.92, ampScale: 0.86, paletteBias: 0.15,
  }),
  chattts: Object.freeze({
    form: 'orbit', freqScale: 1.18, phaseOffset: 3.40, crestBias: 0.05, widthScale: 0.96, twistScale: 0.88, ampScale: 0.98, paletteBias: -0.20,
  }),
  megatts3: Object.freeze({
    form: 'flow', freqScale: 0.90, phaseOffset: 2.65, crestBias: 0.13, widthScale: 1.12, twistScale: 1.22, ampScale: 1.05, paletteBias: 0.10,
  }),
  fireredtts2: Object.freeze({
    form: 'crest', freqScale: 1.06, phaseOffset: 3.85, crestBias: -0.12, widthScale: 1.02, twistScale: 1.04, ampScale: 1.02, paletteBias: 0.22,
  }),
  'sherpa-onnx': Object.freeze({
    form: 'flow', freqScale: 1.48, phaseOffset: 4.20, crestBias: 0.00, widthScale: 0.80, twistScale: 0.76, ampScale: 0.82, paletteBias: -0.24,
  }),
  'edge-tts': Object.freeze({
    form: 'orbit', freqScale: 0.96, phaseOffset: 4.75, crestBias: -0.05, widthScale: 0.84, twistScale: 0.82, ampScale: 0.88, paletteBias: 0.05,
  }),
  'libra-tts': Object.freeze({
    form: 'crest', freqScale: 1.26, phaseOffset: 1.55, crestBias: 0.08, widthScale: 0.88, twistScale: 1.08, ampScale: 0.96, paletteBias: 0.14,
  }),
  vibevoice: Object.freeze({
    form: 'orbit', freqScale: 1.08, phaseOffset: 2.85, crestBias: -0.09, widthScale: 1.02, twistScale: 1.16, ampScale: 1.02, paletteBias: -0.15,
  }),
  omnivoice: Object.freeze({
    form: 'flow', freqScale: 1.12, phaseOffset: 4.10, crestBias: 0.10, widthScale: 0.96, twistScale: 1.10, ampScale: 0.98, paletteBias: 0.08,
  }),
  'm5-tts': Object.freeze({
    form: 'crest', freqScale: 1.38, phaseOffset: 0.45, crestBias: -0.04, widthScale: 0.80, twistScale: 0.94, ampScale: 0.88, paletteBias: 0.18,
  }),
  'ming-3.0-tts': Object.freeze({
    form: 'flow', freqScale: 0.86, phaseOffset: 5.15, crestBias: -0.11, widthScale: 1.06, twistScale: 1.24, ampScale: 1.04, paletteBias: -0.08,
  }),
  'bluemagpie-tts-v2': Object.freeze({
    form: 'orbit', freqScale: 1.34, phaseOffset: 0.92, crestBias: 0.07, widthScale: 0.92, twistScale: 1.02, ampScale: 0.94, paletteBias: 0.22,
  }),
  'step-audio-tts-3b': Object.freeze({
    form: 'crest', freqScale: 0.98, phaseOffset: 3.30, crestBias: 0.14, widthScale: 1.08, twistScale: 1.18, ampScale: 1.06, paletteBias: -0.12,
  }),
});

export const DEFAULT_WAVE_PROFILE = Object.freeze({
  form: 'flow',
  freqScale: 1.00,
  phaseOffset: 0.00,
  crestBias: 0.00,
  widthScale: 1.00,
  twistScale: 1.00,
  ampScale: 1.00,
  paletteBias: 0.0,
});

export function getModelWaveProfile(slug) {
  if (!slug) return DEFAULT_WAVE_PROFILE;
  if (MODEL_WAVE_PROFILES[slug]) return MODEL_WAVE_PROFILES[slug];
  // Deterministic fallback hash for any future slug
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const forms = ['flow', 'crest', 'orbit'];
  return {
    form: forms[Math.abs(h) % 3],
    freqScale: 0.85 + ((Math.abs(h >> 3) % 60) / 100),
    phaseOffset: ((Math.abs(h >> 9) % 628) / 100),
    crestBias: (((Math.abs(h >> 15) % 32) - 16) / 100),
    widthScale: 0.84 + ((Math.abs(h >> 20) % 28) / 100),
    twistScale: 0.85 + ((Math.abs(h >> 24) % 40) / 100),
    ampScale: 0.90 + ((Math.abs(h >> 27) % 20) / 100),
    paletteBias: 0,
  };
}

const GLASS_BODIES_HERO = [
  {
    phase: 0.15,
    zBase: 0.02,
    width: 0.31,
    thickness: 0.082,
    amp: 1.14,
    twist: 2.35,
    flutes: 18.0,
    tint: 1.00,
    seed: 1.3,
  },
  {
    phase: 1.72,
    zBase: -0.18,
    width: 0.25,
    thickness: 0.068,
    amp: 1.02,
    twist: 2.65,
    flutes: 16.0,
    tint: 0.88,
    seed: 3.7,
  },
  {
    phase: -1.05,
    zBase: 0.24,
    width: 0.19,
    thickness: 0.044,
    amp: 0.96,
    twist: 1.95,
    flutes: 14.0,
    tint: 0.14,
    seed: 6.1,
  },
];

const GLASS_BODIES_ACCENT = [
  {
    phase: 0.10,
    zBase: 0.00,
    width: 0.27,
    thickness: 0.064,
    amp: 1.02,
    twist: 2.05,
    flutes: 16.0,
    tint: 0.96,
    seed: 1.5,
  },
  {
    phase: 1.52,
    zBase: -0.15,
    width: 0.20,
    thickness: 0.046,
    amp: 0.88,
    twist: 2.15,
    flutes: 14.0,
    tint: 0.42,
    seed: 4.2,
  },
];

// Shared GLSL parametric geometry (zero pointer/mouse uniforms)
const PARAMETRIC_GLSL = `
float envelopeFlow(float u, float bias) {
  float ub = clamp(u - bias, 0.0, 1.0);
  float farLeft   = exp(-pow((ub - 0.08) / 0.085, 2.0)) * 0.36;
  float leftCrest = exp(-pow((ub - 0.30) / 0.115, 2.0)) * 1.04;
  float mainCrest = exp(-pow((ub - 0.57) / 0.145, 2.0)) * 1.28;
  float rightCurl = exp(-pow((ub - 0.79) / 0.095, 2.0)) * 0.66;
  float subtleBase = 0.14 * sin(u * 3.14159265);
  float ends = smoothstep(0.0, 0.045, u) * smoothstep(1.0, 0.955, u);
  return (farLeft + leftCrest + mainCrest + rightCurl + subtleBase) * (0.14 + 0.86 * ends);
}

float envelopeCrest(float u, float bias, float freqScale) {
  float ub = clamp(u - bias, 0.0, 1.0);
  float singlePeak = exp(-pow((ub - 0.50) / 0.140, 2.0)) * 1.48;
  float twinPeak = (exp(-pow((ub - 0.36) / 0.105, 2.0)) + exp(-pow((ub - 0.64) / 0.105, 2.0))) * 1.08;
  float twinMix = smoothstep(1.05, 1.40, freqScale);
  float core = mix(singlePeak, twinPeak, twinMix);
  float shL  = exp(-pow((ub - 0.23) / 0.090, 2.0)) * 0.40;
  float shR  = exp(-pow((ub - 0.77) / 0.090, 2.0)) * 0.44;
  float ends = smoothstep(0.0, 0.09, u) * smoothstep(1.0, 0.91, u);
  return (core + shL + shR) * ends;
}

vec3 evalCenterline(
  float u,
  float t,
  float phase,
  float zBase,
  float ampScale,
  float seed,
  vec3 morphW,
  vec4 prof,     // freqScale, phaseOffset, crestBias, widthScale
  vec2 twistAmp  // twistScale, ampScaleMul
) {
  float xNorm = (u - 0.5) * 2.0;
  float freq = prof.x;
  float pOff = prof.y;
  float bias = prof.z;
  float aMul = twistAmp.y;
  float ph = phase + pOff;

  // --- FORM 0: flow (sweeping asymmetric crests + thin silver wings) ---
  float envF = envelopeFlow(u, bias);
  float w1 = sin(u * 13.4 * freq - t * 0.62 + ph * 0.96);
  float w2 = cos(u * 6.4 * freq - t * 0.34 + ph * 0.68) * 0.44;
  float w3 = sin(u * 19.2 * freq + t * 0.42 + seed) * 0.14;
  vec3 pFlow;
  pFlow.x = xNorm * 2.98;
  pFlow.y = (w1 * 0.46 + w2 * 0.28 + w3 * 0.12) * envF * ampScale * aMul + 0.04 * sin(u * 8.0 + ph - t * 0.24);
  pFlow.z = zBase + cos(u * 9.8 * freq - t * 0.48 + ph * 1.25) * 0.30 * envF;

  // --- FORM 1: crest (concentrated central or harmonic twin peaks) ---
  float envC = envelopeCrest(u, bias, freq);
  float c1 = sin(u * 11.4 * freq - t * 0.76 + ph * 0.95);
  float c2 = cos((u - 0.5 - bias) * 9.2 * freq - t * 0.48 + ph * 0.68) * 0.52;
  vec3 pCrest;
  pCrest.x = xNorm * 2.20 + 0.05 * sin(u * 8.0 - t * 0.48 + ph) * envC;
  pCrest.y = (c1 * 0.38 + c2 * 0.46) * envC * ampScale * aMul * 1.12;
  pCrest.z = zBase * 1.05 + sin(u * 9.0 * freq - t * 0.62 + ph * 1.35) * 0.30 * envC;

  // --- FORM 2: orbit (open-center 3D tilted orbital optical torus / figure-8) ---
  float alpha = (u - 0.5) * 6.2831853 + ph * 0.34 + t * 0.26;
  float breath = 1.0 + 0.075 * sin(t * 1.20 - ph + u * 6.28318 * 2.0);
  float majorR = (1.14 + zBase * 0.36) * breath;
  float minorR = (0.52 + 0.08 * sin(3.0 * alpha - t * 0.80 + seed)) * ampScale * aMul * breath;
  float fig8Mix = smoothstep(1.05, 1.30, freq);
  vec3 pOrbit;
  pOrbit.x = majorR * cos(alpha) * 1.32 + 0.14 * sin(2.0 * alpha + ph);
  pOrbit.y = mix(minorR * sin(alpha), minorR * 1.08 * sin(2.0 * alpha + 0.4), fig8Mix * 0.65)
           + 0.09 * cos(3.0 * alpha - t * 0.72 + ph);
  pOrbit.z = zBase * 0.65 + 0.44 * sin(alpha + 0.55) + 0.14 * cos(2.0 * alpha + t * 0.46);

  return pFlow * morphW.x + pCrest * morphW.y + pOrbit * morphW.z;
}

float evalTwist(float u, float t, float phase, float twistRate, vec3 morphW, vec4 prof, float twistScale) {
  float ph = phase + prof.y;
  float tr = twistRate * twistScale;
  float twFlow  = u * tr * 3.14159 + t * 0.24 + ph * 1.10 + sin(u * 5.8 - t * 0.34) * 0.52;
  float twCrest = u * tr * 3.15    + t * 0.36 + ph * 1.38 + cos(u * 7.8 + t * 0.46) * 0.58;
  float twOrbit = u * 6.2831853 * 1.5 + t * 0.38 + ph * 1.35;
  return twFlow * morphW.x + twCrest * morphW.y + twOrbit * morphW.z;
}

float evalBodyScale(float u, vec3 morphW, vec4 prof) {
  float sFlow  = 0.16 + 0.94 * envelopeFlow(u, prof.z);
  float sCrest = 0.12 + 1.00 * envelopeCrest(u, prof.z, prof.x);
  float sOrbit = 0.66 + 0.24 * sin(u * 6.2831853 * 2.0 + 0.4);
  float endPinch = smoothstep(0.0, 0.07, u) * smoothstep(1.0, 0.93, u);
  float s = sFlow * morphW.x + sCrest * morphW.y + sOrbit * morphW.z;
  float tip = mix(endPinch, 1.0, morphW.z);
  return s * (0.12 + 0.88 * tip) * prof.w;
}

vec3 evalGlassSurface(
  float u,
  float theta,
  float t,
  float phase,
  float zBase,
  float baseWidth,
  float baseThickness,
  float ampScale,
  float twistRate,
  float seed,
  vec3 morphW,
  vec4 prof,
  vec2 twistAmp
) {
  vec3 c = evalCenterline(u, t, phase, zBase, ampScale, seed, morphW, prof, twistAmp);
  float du = 0.005;
  vec3 cNext = evalCenterline(min(1.0, u + du), t, phase, zBase, ampScale, seed, morphW, prof, twistAmp);
  vec3 cPrev = evalCenterline(max(0.0, u - du), t, phase, zBase, ampScale, seed, morphW, prof, twistAmp);
  vec3 tang = normalize(cNext - cPrev + vec3(1e-5, 0.0, 0.0));

  vec3 side = normalize(cross(tang, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 1e-4, 0.0));
  vec3 norm = normalize(cross(side, tang));

  float tw = evalTwist(u, t, phase, twistRate, morphW, prof, twistAmp.x);
  vec3 spanDir = side * cos(tw) + norm * sin(tw);
  vec3 thickDir = -side * sin(tw) + norm * cos(tw);

  float scale = evalBodyScale(u, morphW, prof);
  float w = baseWidth * scale;
  float h = baseThickness * (0.35 + 0.65 * scale);

  float cosT = cos(theta);
  float sinT = sin(theta);
  float lensProfile = sinT * (0.52 + 0.48 * (1.0 - cosT * cosT));
  float camber = (1.0 - cosT * cosT) * w * 0.16 * sin(u * 7.6 + phase + prof.y - t * 0.30);

  return c + spanDir * (cosT * w) + thickDir * (lensProfile * h + camber);
}
`;

const GLASS_VERT_SRC = `
#ifdef GL_ES
precision highp float;
#endif

attribute vec2 aUV;

uniform float uTime;
uniform float uAspect;
uniform vec3 uMorph;
uniform vec4 uProfile;   // freqScale, phaseOffset, crestBias, widthScale
uniform vec2 uTwistAmp;  // twistScale, ampScaleMul
uniform vec4 uBodyA;     // phase, zBase, width, thickness
uniform vec4 uBodyB;     // ampScale, twistRate, flutes, seed

varying vec2 vUV;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vSpanDir;
varying float vEnergy;
varying float vLocalThickness;

${PARAMETRIC_GLSL}

void main() {
  float u = aUV.x;
  float theta = aUV.y;

  vec3 pos = evalGlassSurface(
    u, theta, uTime,
    uBodyA.x, uBodyA.y, uBodyA.z, uBodyA.w,
    uBodyB.x, uBodyB.y, uBodyB.w,
    uMorph, uProfile, uTwistAmp
  );

  float epsU = 0.005;
  float epsT = 0.045;
  vec3 pU = evalGlassSurface(
    min(1.0, u + epsU), theta, uTime,
    uBodyA.x, uBodyA.y, uBodyA.z, uBodyA.w,
    uBodyB.x, uBodyB.y, uBodyB.w,
    uMorph, uProfile, uTwistAmp
  );
  vec3 pT = evalGlassSurface(
    u, theta + epsT, uTime,
    uBodyA.x, uBodyA.y, uBodyA.z, uBodyA.w,
    uBodyB.x, uBodyB.y, uBodyB.w,
    uMorph, uProfile, uTwistAmp
  );

  vec3 dU = pU - pos;
  vec3 dT = pT - pos;
  vec3 n = normalize(cross(dT, dU) + vec3(0.0, 0.0, 1e-5));

  vUV = aUV;
  vWorldPos = pos;
  vNormal = n;
  vSpanDir = normalize(dT + vec3(1e-5, 0.0, 0.0));
  vEnergy = clamp(
    envelopeFlow(u, uProfile.z) * uMorph.x +
    envelopeCrest(u, uProfile.z, uProfile.x) * uMorph.y +
    1.12 * uMorph.z,
    0.0,
    1.5
  );
  vLocalThickness = abs(sin(theta)) * (0.45 + 0.55 * vEnergy);

  float camZ = 3.55;
  float zDist = camZ - pos.z;
  float fovScale = 2.24;
  float xScale = fovScale / max(uAspect * 0.44, 0.94);
  float yScale = fovScale * (uAspect < 1.8 ? 0.86 : 1.04);

  vec2 ndc = vec2(pos.x * xScale, (pos.y + 0.05) * yScale) / zDist;
  float ndcZ = clamp(-pos.z * 0.42 + 0.15, -0.95, 0.95);
  gl_Position = vec4(ndc, ndcZ, 1.0);
}
`;

const GLASS_FRAG_SRC = `
#ifdef GL_ES
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#endif

uniform float uTime;
uniform float uFlutes;
uniform float uTint;
uniform float uSeed;
uniform float uPass;
uniform float uIsAccent;
uniform float uCrestBias;

varying vec2 vUV;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vSpanDir;
varying float vEnergy;
varying float vLocalThickness;

vec3 sampleGlassStudioEnv(vec3 dir) {
  vec3 d = normalize(dir);
  float y = d.y;
  float x = d.x;

  vec3 env = mix(vec3(0.68, 0.79, 0.94), vec3(0.98, 0.99, 1.00), smoothstep(-0.2, 0.85, y));

  float darkHorizon = exp(-pow((y + 0.08) / 0.13, 2.0));
  env = mix(env, vec3(0.015, 0.07, 0.34), darkHorizon * 0.92);

  float silverBand = exp(-pow((y - 0.34) / 0.07, 2.0));
  env = mix(env, vec3(0.24, 0.32, 0.48), silverBand * 0.56);

  float blueSoft = exp(-pow((x + 0.36) / 0.34, 2.0)) *
                   exp(-pow((y - 0.18) / 0.28, 2.0));
  env += vec3(0.00, 0.26, 1.00) * blueSoft * 1.25;

  float cyanSoft = exp(-pow((x - 0.38) / 0.34, 2.0)) *
                   exp(-pow((y + 0.24) / 0.24, 2.0));
  env += vec3(0.04, 0.86, 1.00) * cyanSoft * 1.20;

  float keyStrip = smoothstep(0.66, 0.90, dot(d, normalize(vec3(0.14, 0.86, 0.48))));
  env += vec3(1.00, 1.00, 1.00) * keyStrip * 1.45;

  float rimStrip = smoothstep(0.74, 0.96, dot(d, normalize(vec3(-0.58, 0.44, 0.68))));
  env += vec3(0.94, 0.98, 1.00) * rimStrip * 1.10;

  return env;
}

void main() {
  float u = vUV.x;
  float theta = vUV.y;
  float v = cos(theta);

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vec3(0.0, 0.0, 3.55) - vWorldPos);

  float ribWave = sin(v * uFlutes * 3.14159265);
  float ribSlope = cos(v * uFlutes * 3.14159265);
  vec3 Ngloss = normalize(N + normalize(vSpanDir) * (ribSlope * 0.11));

  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float ndvG = clamp(abs(dot(Ngloss, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.2);
  float fresnelStrong = pow(1.0 - ndvG, 3.0);

  float coreFocus = smoothstep(0.14, 0.70, vEnergy);
  float centerBluePool = exp(-pow((u - (0.53 + uCrestBias * 0.7)) / 0.23, 2.0));
  float blueWeight = clamp(centerBluePool * 0.86 + coreFocus * 0.28, 0.0, 1.0) * uTint;
  float chromaFlow = 0.5 + 0.5 * sin(u * 8.4 - uTime * 0.34 + uSeed);
  float opticalDepth = (0.30 + 1.55 * (1.0 - ndv) + 0.65 * vLocalThickness) * (0.48 + 0.98 * coreFocus);

  vec3 absorbSapphire = mix(vec3(4.6, 1.48, 0.05), vec3(3.4, 0.42, 0.03), chromaFlow * 0.52);
  vec3 absorbViolet   = vec3(1.55, 1.75, 0.06);
  vec3 absorbSilver   = vec3(0.72, 0.64, 0.52);

  vec3 absorb = mix(absorbSapphire, absorbViolet, (1.0 - uTint * 0.7) * 0.38 * (1.0 - ndv));
  absorb = mix(absorbSilver, absorb, blueWeight);

  vec3 transmitted = exp(-opticalDepth * absorb);

  float internalCaustic = pow(sin(clamp(ndv * 3.14159, 0.0, 3.14159)), 1.45) * blueWeight;
  transmitted += vec3(0.00, 0.52, 0.76) * internalCaustic * (0.42 + 0.34 * chromaFlow);

  // Pass 0: Inner back wall
  if (uPass < 0.5) {
    vec3 Rinner = reflect(-V, Ngloss);
    vec3 innerEnv = sampleGlassStudioEnv(Rinner);
    vec3 innerTint = mix(vec3(0.72, 0.80, 0.92), vec3(0.18, 0.74, 1.00), blueWeight);
    vec3 innerCol = mix(transmitted * 0.88, innerEnv * innerTint, 0.42 + 0.30 * fresnel);
    innerCol *= (0.94 + 0.08 * ribWave);
    float endFade = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u);
    float innerAlpha = clamp((0.32 + 0.44 * fresnel) * endFade * (0.55 + 0.45 * coreFocus), 0.0, 0.82);
    if (uIsAccent > 0.5) innerAlpha *= 0.74;
    innerCol = clamp(innerCol, 0.0, 1.0);
    gl_FragColor = vec4(innerCol * innerAlpha, innerAlpha);
    return;
  }

  // Pass 1: Front polished glass surface with nonlinear Fresnel reflection curve
  vec3 R = reflect(-V, Ngloss);
  vec3 R_r = normalize(R + N * 0.075);
  vec3 R_g = R;
  vec3 R_b = normalize(R - N * 0.085);

  vec3 envRefl;
  envRefl.r = sampleGlassStudioEnv(R_r).r;
  envRefl.g = sampleGlassStudioEnv(R_g).g;
  envRefl.b = sampleGlassStudioEnv(R_b).b;

  float fresnelSq = fresnel * fresnel;
  float reflMix = clamp(0.12 + 0.84 * fresnelSq, 0.0, 0.94);
  vec3 color = mix(transmitted, envRefl, reflMix);

  float rimZone = smoothstep(0.76, 0.97, abs(v));
  vec3 rimTint = mix(vec3(0.24, 0.30, 0.40), vec3(0.004, 0.095, 0.64), blueWeight);
  color = mix(color, rimTint, rimZone * 0.60);

  vec3 L1 = normalize(vec3(0.16, 0.84, 0.52));
  vec3 L2 = normalize(vec3(-0.62, 0.38, 0.68));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float specMirror = smoothstep(0.85, 0.965, max(dot(N, H1), 0.0));
  float specBroad  = pow(max(dot(N, H1), 0.0), 22.0);
  float specSharp  = pow(max(dot(Ngloss, H1), 0.0), 92.0);
  float specRim    = pow(max(dot(Ngloss, H2), 0.0), 28.0);

  float fineSheen = pow(0.5 + 0.5 * ribWave, 7.0) * (0.22 + 0.78 * fresnelStrong);
  color += vec3(1.00, 1.00, 1.00) * (specMirror * 0.96 + specBroad * 0.24 + specSharp * 0.88 + fineSheen * 0.22);
  color += vec3(0.24, 0.88, 1.00) * specRim * 0.46;

  float edgeGlint = smoothstep(0.85, 0.945, abs(v)) * (1.0 - smoothstep(0.96, 1.0, abs(v)));
  color += vec3(0.98, 0.995, 1.00) * edgeGlint * 0.78;

  float endFade = smoothstep(0.0, 0.045, u) * smoothstep(1.0, 0.955, u);
  float centerBody = mix(0.36, 0.72, blueWeight);
  float baseAlpha = centerBody + 0.28 * fresnel + 0.18 * rimZone + 0.22 * specMirror + 0.12 * specSharp;
  float alpha = clamp(baseAlpha * endFade * (0.58 + 0.42 * coreFocus), 0.0, 0.96);

  if (uIsAccent > 0.5) {
    alpha *= 0.84;
  }

  color = clamp(color, 0.0, 1.0);
  gl_FragColor = vec4(color * alpha, alpha);
}
`;

// 10 orderly combed silver-glass wing contour threads
const FILAMENT_VERT_SRC = `
#ifdef GL_ES
precision highp float;
#endif

attribute vec3 aFilament;
uniform float uTime;
uniform float uAspect;
uniform vec3 uMorph;
uniform vec4 uProfile;
uniform vec2 uTwistAmp;
uniform float uStrandCount;
uniform float uIsAccent;

varying vec2 vStrand;
varying float vNormIdx;
varying float vEnergy;

${PARAMETRIC_GLSL}

void main() {
  float u = aFilament.x;
  float sideSign = aFilament.y;
  float idx = aFilament.z;
  float normIdx = idx / max(1.0, uStrandCount - 1.0);
  float centered = (normIdx - 0.5) * 2.0;

  float phase = -0.18 + centered * 0.26;
  float zBase = -0.34 + normIdx * 0.64;
  float ampScale = 0.88 + 0.18 * (1.0 - abs(centered));
  float seed = 1.3;

  vec3 c = evalCenterline(u, uTime, phase, zBase, ampScale, seed, uMorph, uProfile, uTwistAmp);
  vec3 cNext = evalCenterline(min(1.0, u + 0.008), uTime, phase, zBase, ampScale, seed, uMorph, uProfile, uTwistAmp);

  float wingFan = smoothstep(0.12, 0.46, abs(u - 0.5)) * uMorph.x;
  float spreadY = centered * (0.14 + 0.24 * wingFan) * (0.45 + 0.55 * sin(u * 3.14159265));
  vec3 pos = c + vec3(0.0, spreadY, 0.0);
  vec3 posNext = cNext + vec3(0.0, spreadY, 0.0);

  float camZ = 3.55;
  float fovScale = 2.24;
  float xScale = fovScale / max(uAspect * 0.44, 0.94);
  float yScale = fovScale * (uAspect < 1.8 ? 0.86 : 1.04);

  vec2 ndc = vec2(pos.x * xScale, (pos.y + 0.05) * yScale) / (camZ - pos.z);
  vec2 ndcNext = vec2(posNext.x * xScale, (posNext.y + 0.05) * yScale) / (camZ - posNext.z);

  vec2 seg = ndcNext - ndc;
  vec2 perp = normalize(vec2(-seg.y, seg.x) + vec2(0.0, 1e-5));

  float thickness = (uIsAccent > 0.5 ? 0.0038 : 0.0044);
  vec2 offset = vec2(perp.x / max(uAspect, 0.7), perp.y) * sideSign * thickness;

  vStrand = vec2(u, sideSign);
  vNormIdx = normIdx;
  vEnergy = clamp(
    envelopeFlow(u, uProfile.z) * uMorph.x +
    envelopeCrest(u, uProfile.z, uProfile.x) * uMorph.y +
    1.0 * uMorph.z,
    0.0,
    1.4
  );

  float ndcZ = clamp(-pos.z * 0.42 + 0.16, -0.95, 0.95);
  gl_Position = vec4(ndc + offset, ndcZ, 1.0);
}
`;

const FILAMENT_FRAG_SRC = `
#ifdef GL_ES
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#endif

uniform float uTime;
uniform float uIsAccent;

varying vec2 vStrand;
varying float vNormIdx;
varying float vEnergy;

void main() {
  float u = vStrand.x;
  float s = abs(vStrand.y);

  float core = 1.0 - smoothstep(0.12, 1.0, s);
  float sheen = 0.5 + 0.5 * sin(u * 12.0 - uTime * 0.8 + vNormIdx * 3.14159);

  vec3 silverSlate = vec3(0.46, 0.53, 0.64);
  vec3 cobaltTint  = vec3(0.08, 0.42, 0.96);
  vec3 platinum    = vec3(0.95, 0.98, 1.00);

  vec3 col = mix(silverSlate, cobaltTint, smoothstep(0.28, 0.85, vEnergy) * 0.52);
  col = mix(col, platinum, pow(1.0 - s, 2.2) * (0.35 + 0.35 * sheen));

  float wingEmphasis = mix(1.0, 0.42, smoothstep(0.20, 0.78, vEnergy));
  float endFade = smoothstep(0.0, 0.04, u) * smoothstep(1.0, 0.96, u);
  float alpha = core * endFade * wingEmphasis * (uIsAccent > 0.5 ? 0.24 : 0.36);

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// Real-time glossy studio floor caustic pool & soft ambient contact shadow
const CAUSTIC_VERT_SRC = `
#ifdef GL_ES
precision highp float;
#endif
attribute vec2 aPos;
varying vec2 vPos;
void main() {
  vPos = aPos;
  gl_Position = vec4(aPos, 0.98, 1.0);
}
`;

const CAUSTIC_FRAG_SRC = `
#ifdef GL_ES
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#endif

uniform float uTime;
uniform vec3 uMorph;
uniform float uCrestBias;
uniform float uIsAccent;

varying vec2 vPos;

void main() {
  vec2 p = vPos;
  float yCenter = uIsAccent > 0.5 ? -0.46 : -0.60;
  float yRel = (p.y - yCenter) / (uIsAccent > 0.5 ? 0.30 : 0.28);

  float shift = uCrestBias * 0.9;
  float pFlow1 = exp(-pow((p.x + 0.38 - shift) / 0.30, 2.0));
  float pFlow2 = exp(-pow((p.x - 0.12 - shift) / 0.36, 2.0));
  float pFlow3 = exp(-pow((p.x - 0.56 - shift) / 0.22, 2.0));
  float pFlow  = pFlow1 * 0.78 + pFlow2 * 1.25 + pFlow3 * 0.45;

  float pCrest = exp(-pow((p.x - shift) / 0.30, 2.0)) * 1.50;
  float pOrbit = exp(-pow((p.x + 0.14 * sin(uTime * 0.38) - shift) / 0.44, 2.0)) * 1.18;

  float hProfile = pFlow * uMorph.x + pCrest * uMorph.y + pOrbit * uMorph.z;
  float vProfile = exp(-yRel * yRel * 2.6);

  float r1 = 0.5 + 0.5 * sin(p.x * 12.5 - uTime * 0.78 + p.y * 5.0);
  float r2 = 0.5 + 0.5 * cos(p.x * 19.0 + uTime * 0.56 - p.y * 7.0);
  float spark = pow(r1 * r2, 1.4);

  float shadowBand = exp(-pow((p.y - (yCenter + 0.05)) / 0.14, 2.0)) *
                     exp(-pow(p.x / 0.76, 2.0));

  vec3 causticCobalt = vec3(0.05, 0.36, 1.00);
  vec3 causticCyan   = vec3(0.14, 0.86, 1.00);
  vec3 shadowSlate   = vec3(0.60, 0.68, 0.82);

  vec3 col = mix(causticCobalt, causticCyan, r1 * 0.68);
  float causticAlpha = hProfile * vProfile * (0.45 + 0.55 * spark) * (uIsAccent > 0.5 ? 0.16 : 0.32);
  float shadowAlpha  = shadowBand * (uIsAccent > 0.5 ? 0.08 : 0.16);

  vec3 finalCol = (col * causticAlpha + shadowSlate * shadowAlpha) / max(causticAlpha + shadowAlpha, 1e-4);
  float totalAlpha = clamp(causticAlpha + shadowAlpha, 0.0, 0.40);

  float edgeMask = smoothstep(1.0, 0.78, abs(p.x)) * smoothstep(1.0, 0.72, abs(p.y));
  totalAlpha *= edgeMask;

  gl_FragColor = vec4(finalCol * totalAlpha, totalAlpha);
}
`;

function detectPerformanceTier(mode) {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth < 768;

  if (mode === 'accent') {
    return {
      name: 'accent',
      maxDpr: coarse ? 1.5 : 1.75,
      segU: narrow ? 72 : 104,
      segTheta: narrow ? 16 : 20,
      strands: narrow ? 6 : 8,
      strandSegs: narrow ? 56 : 80,
    };
  }
  if (coarse || narrow || cores <= 4 || mem <= 4) {
    return {
      name: 'balanced',
      maxDpr: 1.5,
      segU: 112,
      segTheta: 20,
      strands: 8,
      strandSegs: 84,
    };
  }
  return {
    name: 'high',
    maxDpr: 2.0,
    segU: 152,
    segTheta: 26,
    strands: 10,
    strandSegs: 104,
  };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${info}`);
  }
  return shader;
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

function buildClosedGlassMesh(segU, segTheta) {
  const verts = [];
  const indices = [];
  const twoPi = Math.PI * 2;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let it = 0; it <= segTheta; it++) {
      const theta = (it / segTheta) * twoPi;
      verts.push(u, theta);
    }
  }
  const stride = segTheta + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let it = 0; it < segTheta; it++) {
      const a = iu * stride + it;
      const b = (iu + 1) * stride + it;
      const c = (iu + 1) * stride + (it + 1);
      const d = iu * stride + (it + 1);
      indices.push(a, d, c, a, c, b);
    }
  }
  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(indices),
  };
}

function buildFilamentsMesh(strandCount, segs) {
  const verts = [];
  const indices = [];
  let vertexBase = 0;
  for (let s = 0; s < strandCount; s++) {
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      verts.push(u, -1, s);
      verts.push(u, 1, s);
    }
    for (let i = 0; i < segs; i++) {
      const a = vertexBase + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    vertexBase += (segs + 1) * 2;
  }
  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(indices),
  };
}

/**
 * Deterministic lightweight SVG optical-glass wave generator for Catalog cards.
 * Uses the exact same per-model profile parameters (`MODEL_WAVE_PROFILES`) so
 * every model has a distinct, recognizable blue-silver sculptural silhouette
 * without spinning up per-card WebGL contexts.
 */
export function renderModelCardWaveSvg(slug) {
  const profile = getModelWaveProfile(slug);
  const safeSlug = String(slug || 'default').replace(/[^a-z0-9_-]/gi, '');
  const W = 216;
  const H = 68;
  const steps = 48;

  const evalCurve = (u, ribbonIdx) => {
    const phase = profile.phaseOffset + (ribbonIdx === 0 ? 0.1 : ribbonIdx === 1 ? 1.65 : -1.1);
    const freq = profile.freqScale;
    const bias = profile.crestBias;
    const ub = Math.max(0, Math.min(1, u - bias));
    const endSin = Math.sin(u * Math.PI);

    if (profile.form === 'orbit') {
      const alpha = (u - 0.5) * Math.PI * 2 + phase * 0.35;
      const isFig8 = freq > 1.1;
      const rx = W * (ribbonIdx === 2 ? 0.39 : 0.42);
      const ry = H * (ribbonIdx === 2 ? 0.28 : 0.32) * profile.ampScale;
      const cx = W * 0.5 + Math.cos(alpha) * rx + Math.sin(alpha * 2 + phase) * 5;
      const cy =
        H * 0.52 +
        (isFig8
          ? Math.sin(alpha * 2 + 0.35) * ry * 0.92 + Math.sin(alpha) * ry * 0.34
          : Math.sin(alpha) * ry + Math.cos(alpha * 3 + phase) * 3.5);
      const halfT = (ribbonIdx === 0 ? 7.8 : ribbonIdx === 1 ? 6.0 : 3.6) * profile.widthScale * (0.55 + 0.45 * Math.abs(Math.sin(alpha)));
      return { x: cx, y: cy, halfT };
    }

    if (profile.form === 'crest') {
      const twinMix = freq > 1.1 ? 1 : 0;
      const env =
        (twinMix
          ? Math.exp(-Math.pow((ub - 0.34) / 0.14, 2)) * 0.95 +
            Math.exp(-Math.pow((ub - 0.68) / 0.14, 2)) * 1.02
          : Math.exp(-Math.pow((ub - 0.50) / 0.17, 2)) * 1.24) * endSin;
      const x = 6 + u * (W - 12);
      const y =
        H * 0.56 -
        (Math.sin(u * 9.5 * freq + phase) * 0.52 + Math.cos((ub - 0.5) * 8.2 * freq + phase * 0.6) * 0.58) *
          H *
          0.34 *
          env *
          profile.ampScale;
      const halfT = (ribbonIdx === 0 ? 9.5 : ribbonIdx === 1 ? 7.0 : 4.0) * profile.widthScale * (0.14 + 0.86 * env);
      return { x, y, halfT };
    }

    // 'flow' family (supports asymmetric right-rising or balanced dual-crest via crestBias & phaseOffset)
    const env =
      (Math.exp(-Math.pow((ub - 0.28) / 0.16, 2)) * (bias > 0.1 ? 0.52 : 0.92) +
        Math.exp(-Math.pow((ub - 0.60) / 0.19, 2)) * 1.18 +
        0.16 * endSin) *
      (0.18 + 0.82 * endSin);
    const x = 4 + u * (W - 8);
    const y =
      H * 0.54 -
      (Math.sin(u * 10.6 * freq + phase) * 0.56 + Math.cos(u * 5.2 * freq + phase * 0.7) * 0.44) *
        H *
        0.34 *
        env *
        profile.ampScale;
    const halfT = (ribbonIdx === 0 ? 8.8 : ribbonIdx === 1 ? 6.6 : 3.8) * profile.widthScale * (0.18 + 0.82 * env);
    return { x, y, halfT };
  };

  const buildRibbonPath = (ribbonIdx) => {
    const top = [];
    const bot = [];
    const ridge = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const pt = evalCurve(u, ribbonIdx);
      top.push(`${pt.x.toFixed(1)},${(pt.y - pt.halfT).toFixed(1)}`);
      bot.push(`${pt.x.toFixed(1)},${(pt.y + pt.halfT).toFixed(1)}`);
      ridge.push(`${pt.x.toFixed(1)},${(pt.y - pt.halfT * 0.48).toFixed(1)}`);
    }
    const closed = `M ${top[0]} L ${top.slice(1).join(' L ')} L ${bot.reverse().join(' L ')} Z`;
    const highlight = `M ${ridge[0]} L ${ridge.slice(1).join(' L ')}`;
    return { closed, highlight };
  };

  const r1 = buildRibbonPath(1);
  const r0 = buildRibbonPath(0);
  const r2 = buildRibbonPath(2);

  // 2 delicate combed silver wing contour arcs
  const wingPath = (offsetY) => {
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const u = i / 36;
      const pt = evalCurve(u, 2);
      pts.push(`${pt.x.toFixed(1)},${(pt.y + offsetY * Math.sin(u * Math.PI)).toFixed(1)}`);
    }
    return `M ${pts[0]} L ${pts.slice(1).join(' L ')}`;
  };

  const gMain = `wg-main-${safeSlug}`;
  const gSub = `wg-sub-${safeSlug}`;
  const gSil = `wg-sil-${safeSlug}`;
  const gGlow = `wg-glow-${safeSlug}`;
  const glowCx = Math.round(W * (0.52 + profile.crestBias * 0.7));

  return `
    <svg class="catalog-card-wave" viewBox="0 0 ${W} ${H}" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="${gGlow}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#1E78FF" stop-opacity="0.22" />
          <stop offset="55%" stop-color="#38D4FF" stop-opacity="0.09" />
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="${gMain}" x1="0" y1="10" x2="${W}" y2="${H - 6}" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9BAAC2" stop-opacity="0.22" />
          <stop offset="28%" stop-color="#063BF0" stop-opacity="0.86" />
          <stop offset="56%" stop-color="#1ECBFF" stop-opacity="0.90" />
          <stop offset="80%" stop-color="#0044FF" stop-opacity="0.80" />
          <stop offset="100%" stop-color="#9BAAC2" stop-opacity="0.18" />
        </linearGradient>
        <linearGradient id="${gSub}" x1="${W}" y1="6" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#8B9EB8" stop-opacity="0.16" />
          <stop offset="35%" stop-color="#2264FF" stop-opacity="0.72" />
          <stop offset="68%" stop-color="#4DE2FF" stop-opacity="0.68" />
          <stop offset="100%" stop-color="#8B9EB8" stop-opacity="0.14" />
        </linearGradient>
        <linearGradient id="${gSil}" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#7F8FA8" stop-opacity="0.14" />
          <stop offset="35%" stop-color="#C8D6EA" stop-opacity="0.82" />
          <stop offset="65%" stop-color="#EEF5FF" stop-opacity="0.90" />
          <stop offset="100%" stop-color="#7F8FA8" stop-opacity="0.14" />
        </linearGradient>
      </defs>
      <ellipse cx="${glowCx}" cy="${H - 8}" rx="${Math.round(W * 0.36)}" ry="11" fill="url(#${gGlow})" />
      <path d="${wingPath(-5.5)}" stroke="#7D8DA6" stroke-width="0.75" stroke-opacity="0.34" />
      <path d="${wingPath(5.5)}" stroke="#5B78A6" stroke-width="0.75" stroke-opacity="0.30" />
      <path d="${r1.closed}" fill="url(#${gSub})" stroke="#1A54E8" stroke-width="0.65" stroke-opacity="0.45" />
      <path d="${r0.closed}" fill="url(#${gMain})" stroke="#062FC4" stroke-width="0.75" stroke-opacity="0.55" />
      <path d="${r0.highlight}" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round" stroke-opacity="0.88" />
      <path d="${r2.closed}" fill="url(#${gSil})" stroke="#6D7F9B" stroke-width="0.65" stroke-opacity="0.48" />
      <path d="${r2.highlight}" stroke="#FFFFFF" stroke-width="1.05" stroke-linecap="round" stroke-opacity="0.92" />
    </svg>
  `;
}

export class OpticalSoundwaveEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{
   *   mode?: 'hero' | 'accent',
   *   modelSlug?: string,
   *   profile?: object,
   *   initialTime?: number,
   *   forceFallback2D?: boolean,
   *   onStateChange?: (state: object) => void
   * }} [options]
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.mode = options.mode === 'accent' ? 'accent' : 'hero';
    this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null;
    this.tier = detectPerformanceTier(this.mode);

    this.profile = options.profile || getModelWaveProfile(options.modelSlug);
    const form = FORM_INDEX[this.profile.form] !== undefined ? this.profile.form : 'flow';
    this.form = form;
    this.morphWeights = [
      form === 'flow' ? 1 : 0,
      form === 'crest' ? 1 : 0,
      form === 'orbit' ? 1 : 0,
    ];
    this.profileVec4 = [
      this.profile.freqScale,
      this.profile.phaseOffset,
      this.profile.crestBias,
      this.profile.widthScale,
    ];
    this.twistAmpVec2 = [this.profile.twistScale, this.profile.ampScale];

    this.reducedMotionQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    this.reducedMotion = Boolean(this.reducedMotionQuery && this.reducedMotionQuery.matches);

    this.userPaused = this.reducedMotion;
    this.tabHidden = document.hidden;
    this.inViewport = true;
    this.destroyed = false;
    this.rafId = 0;

    this.showFilaments = options.showFilaments !== false;
    this.simTime = typeof options.initialTime === 'number' ? options.initialTime : 2.15;
    this.lastFrameMs = 0;
    this.fpsEstimate = 60;
    this.frameCount = 0;
    this.fpsWindowStart = performance.now();

    this.backend = 'none';
    this.gl = null;
    this.ctx2d = null;

    this._initRenderer(Boolean(options.forceFallback2D));
    this._bindEvents();
    this._resize();
    this._renderFrame();
    this._syncLoop();
    this._emitState();
  }

  _initRenderer(forceFallback2D) {
    if (!forceFallback2D) {
      const attrs = {
        alpha: true,
        antialias: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      };
      let gl = null;
      try {
        gl = this.canvas.getContext('webgl2', attrs);
        if (gl) {
          this.backend = 'webgl2';
        } else {
          gl = this.canvas.getContext('webgl', attrs) || this.canvas.getContext('experimental-webgl', attrs);
          if (gl) this.backend = 'webgl1';
        }
      } catch {
        gl = null;
      }

      if (gl) {
        try {
          this._setupWebGL(gl);
          this.gl = gl;
          return;
        } catch (err) {
          console.warn('[OpticalSoundwaveEngine] WebGL init failed, falling back to Canvas 2D:', err);
          this.gl = null;
        }
      }
    }

    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      this.ctx2d = ctx;
      this.backend = 'canvas2d';
    } else {
      this.backend = 'unavailable';
    }
  }

  _setupWebGL(gl) {
    this.progCaustic = createProgram(gl, CAUSTIC_VERT_SRC, CAUSTIC_FRAG_SRC);
    this.progGlass = createProgram(gl, GLASS_VERT_SRC, GLASS_FRAG_SRC);
    this.progFilament = createProgram(gl, FILAMENT_VERT_SRC, FILAMENT_FRAG_SRC);

    this.causticVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.causticVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const glassMesh = buildClosedGlassMesh(this.tier.segU, this.tier.segTheta);
    this.glassIndexCount = glassMesh.indices.length;
    this.glassVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glassVBO);
    gl.bufferData(gl.ARRAY_BUFFER, glassMesh.vertices, gl.STATIC_DRAW);

    this.glassIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.glassIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, glassMesh.indices, gl.STATIC_DRAW);

    const filMesh = buildFilamentsMesh(this.tier.strands, this.tier.strandSegs);
    this.filamentIndexCount = filMesh.indices.length;
    this.filamentVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.filamentVBO);
    gl.bufferData(gl.ARRAY_BUFFER, filMesh.vertices, gl.STATIC_DRAW);

    this.filamentIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.filamentIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, filMesh.indices, gl.STATIC_DRAW);

    this.locCaustic = {
      aPos: gl.getAttribLocation(this.progCaustic, 'aPos'),
      uTime: gl.getUniformLocation(this.progCaustic, 'uTime'),
      uMorph: gl.getUniformLocation(this.progCaustic, 'uMorph'),
      uCrestBias: gl.getUniformLocation(this.progCaustic, 'uCrestBias'),
      uIsAccent: gl.getUniformLocation(this.progCaustic, 'uIsAccent'),
    };
    this.locGlass = {
      aUV: gl.getAttribLocation(this.progGlass, 'aUV'),
      uTime: gl.getUniformLocation(this.progGlass, 'uTime'),
      uAspect: gl.getUniformLocation(this.progGlass, 'uAspect'),
      uMorph: gl.getUniformLocation(this.progGlass, 'uMorph'),
      uProfile: gl.getUniformLocation(this.progGlass, 'uProfile'),
      uTwistAmp: gl.getUniformLocation(this.progGlass, 'uTwistAmp'),
      uBodyA: gl.getUniformLocation(this.progGlass, 'uBodyA'),
      uBodyB: gl.getUniformLocation(this.progGlass, 'uBodyB'),
      uFlutes: gl.getUniformLocation(this.progGlass, 'uFlutes'),
      uTint: gl.getUniformLocation(this.progGlass, 'uTint'),
      uSeed: gl.getUniformLocation(this.progGlass, 'uSeed'),
      uPass: gl.getUniformLocation(this.progGlass, 'uPass'),
      uIsAccent: gl.getUniformLocation(this.progGlass, 'uIsAccent'),
      uCrestBias: gl.getUniformLocation(this.progGlass, 'uCrestBias'),
    };
    this.locFilament = {
      aFilament: gl.getAttribLocation(this.progFilament, 'aFilament'),
      uTime: gl.getUniformLocation(this.progFilament, 'uTime'),
      uAspect: gl.getUniformLocation(this.progFilament, 'uAspect'),
      uMorph: gl.getUniformLocation(this.progFilament, 'uMorph'),
      uProfile: gl.getUniformLocation(this.progFilament, 'uProfile'),
      uTwistAmp: gl.getUniformLocation(this.progFilament, 'uTwistAmp'),
      uStrandCount: gl.getUniformLocation(this.progFilament, 'uStrandCount'),
      uIsAccent: gl.getUniformLocation(this.progFilament, 'uIsAccent'),
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1.0);
  }

  _bindEvents() {
    // Lifecycle & accessibility listeners only — zero pointer/touch soundwave interaction
    this._onResize = () => {
      this._resize();
      this._renderFrame();
    };
    this._onVisibility = () => {
      this.tabHidden = document.hidden;
      this._syncLoop();
    };
    this._onReducedMotion = (event) => {
      this.reducedMotion = event.matches;
      if (this.reducedMotion) {
        this.userPaused = true;
      }
      this._syncLoop();
      this._emitState();
    };
    this._onContextLost = (event) => {
      event.preventDefault();
      this.gl = null;
      this.backend = 'canvas2d';
      this.ctx2d = this.canvas.getContext('2d');
      this._renderFrame();
      this._emitState();
    };

    window.addEventListener('resize', this._onResize, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);
    if (this.reducedMotionQuery && this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', this._onReducedMotion);
    }
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);

    if ('ResizeObserver' in window) {
      this._resizeObserver = new ResizeObserver(() => {
        this._resize();
        this._renderFrame();
      });
      this._resizeObserver.observe(this.canvas);
    }

    if ('IntersectionObserver' in window) {
      this._intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.inViewport = entry ? entry.isIntersecting : true;
          this._syncLoop();
        },
        { threshold: 0.01 }
      );
      this._intersectionObserver.observe(this.canvas);
    }
  }

  _resize() {
    if (this.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, this.tier.maxDpr);
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));

    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    this.cssWidth = cssW;
    this.cssHeight = cssH;
    this.dpr = dpr;
    this.aspect = cssW / Math.max(1, cssH);

    if (this.gl) {
      this.gl.viewport(0, 0, pxW, pxH);
    }
  }

  _shouldAnimate() {
    return !this.destroyed && !this.tabHidden && this.inViewport && !this.userPaused;
  }

  _syncLoop() {
    if (this._shouldAnimate()) {
      if (!this.rafId) {
        this.lastFrameMs = performance.now();
        this.rafId = requestAnimationFrame((now) => this._tick(now));
      }
    } else if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _tick(now) {
    this.rafId = 0;
    if (this.destroyed) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    this.frameCount++;
    if (now - this.fpsWindowStart >= 800) {
      this.fpsEstimate = Math.round((this.frameCount * 1000) / (now - this.fpsWindowStart));
      this.frameCount = 0;
      this.fpsWindowStart = now;
    }

    if (!this.userPaused) {
      this.simTime += dt * (this.mode === 'accent' ? 0.52 : 0.72);
    }

    this._renderFrame();
    this._syncLoop();
  }

  _renderFrame() {
    if (this.destroyed) return;
    if (this.gl) {
      this._renderWebGL();
    } else if (this.ctx2d) {
      this._renderCanvas2D();
    }
  }

  _renderWebGL() {
    const gl = this.gl;
    const isAccent = this.mode === 'accent' ? 1.0 : 0.0;
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Glossy floor caustic reflection & soft contact shadow
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.useProgram(this.progCaustic);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.causticVBO);
    gl.enableVertexAttribArray(this.locCaustic.aPos);
    gl.vertexAttribPointer(this.locCaustic.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(this.locCaustic.uTime, this.simTime);
    gl.uniform3fv(this.locCaustic.uMorph, this.morphWeights);
    gl.uniform1f(this.locCaustic.uCrestBias, this.profile.crestBias);
    gl.uniform1f(this.locCaustic.uIsAccent, isAccent);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 2. Combed parallel silver-glass wing contour threads
    if (this.showFilaments) {
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      this._drawFilaments(gl, isAccent);
    }

    // 3. Thick 3D closed-lenticular glass bodies (per-body depth clear prevents cutout seams)
    const bodies = this.mode === 'accent' ? GLASS_BODIES_ACCENT : GLASS_BODIES_HERO;
    gl.useProgram(this.progGlass);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glassVBO);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.glassIBO);
    gl.enableVertexAttribArray(this.locGlass.aUV);
    gl.vertexAttribPointer(this.locGlass.aUV, 2, gl.FLOAT, false, 0, 0);

    gl.uniform1f(this.locGlass.uTime, this.simTime);
    gl.uniform1f(this.locGlass.uAspect, this.aspect || 2.6);
    gl.uniform3fv(this.locGlass.uMorph, this.morphWeights);
    gl.uniform4fv(this.locGlass.uProfile, this.profileVec4);
    gl.uniform2fv(this.locGlass.uTwistAmp, this.twistAmpVec2);
    gl.uniform1f(this.locGlass.uIsAccent, isAccent);
    gl.uniform1f(this.locGlass.uCrestBias, this.profile.crestBias);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    const ordered = [...bodies].sort((a, b) => a.zBase - b.zBase);
    for (let i = 0; i < ordered.length; i++) {
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const b = ordered[i];
      gl.uniform4f(this.locGlass.uBodyA, b.phase, b.zBase, b.width, b.thickness);
      gl.uniform4f(this.locGlass.uBodyB, b.amp, b.twist, b.flutes, b.seed);
      gl.uniform1f(this.locGlass.uFlutes, b.flutes);
      gl.uniform1f(this.locGlass.uTint, b.tint);
      gl.uniform1f(this.locGlass.uSeed, b.seed);

      // Pass A: Back-face interior refraction
      gl.cullFace(gl.FRONT);
      gl.depthMask(false);
      gl.uniform1f(this.locGlass.uPass, 0.0);
      gl.drawElements(gl.TRIANGLES, this.glassIndexCount, gl.UNSIGNED_SHORT, 0);

      // Pass B: Front-face glossy optical surface + self-depth write
      gl.cullFace(gl.BACK);
      gl.depthMask(true);
      gl.uniform1f(this.locGlass.uPass, 1.0);
      gl.drawElements(gl.TRIANGLES, this.glassIndexCount, gl.UNSIGNED_SHORT, 0);
    }

    gl.disable(gl.CULL_FACE);
    gl.depthMask(true);
  }

  _drawFilaments(gl, isAccent) {
    gl.useProgram(this.progFilament);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.filamentVBO);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.filamentIBO);
    gl.enableVertexAttribArray(this.locFilament.aFilament);
    gl.vertexAttribPointer(this.locFilament.aFilament, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(this.locFilament.uTime, this.simTime);
    gl.uniform1f(this.locFilament.uAspect, this.aspect || 2.6);
    gl.uniform3fv(this.locFilament.uMorph, this.morphWeights);
    gl.uniform4fv(this.locFilament.uProfile, this.profileVec4);
    gl.uniform2fv(this.locFilament.uTwistAmp, this.twistAmpVec2);
    gl.uniform1f(this.locFilament.uStrandCount, this.tier.strands);
    gl.uniform1f(this.locFilament.uIsAccent, isAccent);
    gl.drawElements(gl.TRIANGLES, this.filamentIndexCount, gl.UNSIGNED_SHORT, 0);
  }

  _renderCanvas2D() {
    const ctx = this.ctx2d;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const [wFlow, wCrest, wOrbit] = this.morphWeights;
    const t = this.simTime;
    const freq = this.profile.freqScale;
    const bias = this.profile.crestBias;

    const glow = ctx.createRadialGradient(
      w * (0.52 + bias * 0.4),
      h * 0.78,
      w * 0.02,
      w * (0.52 + bias * 0.4),
      h * 0.78,
      w * 0.40
    );
    glow.addColorStop(0, 'rgba(12, 94, 255, 0.24)');
    glow.addColorStop(0.55, 'rgba(36, 204, 255, 0.10)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const steps = 110;
    const ribbonSpecs = [
      { phase: 1.48 + this.profile.phaseOffset, thickness: 0.11, colA: 'rgba(10, 62, 235, 0.76)', colB: 'rgba(34, 206, 255, 0.72)' },
      { phase: 0.00 + this.profile.phaseOffset, thickness: 0.14, colA: 'rgba(4, 48, 224, 0.85)', colB: 'rgba(20, 198, 255, 0.80)' },
      { phase: -1.18 + this.profile.phaseOffset, thickness: 0.08, colA: 'rgba(118, 136, 166, 0.62)', colB: 'rgba(196, 222, 255, 0.75)' },
    ];

    for (const spec of ribbonSpecs) {
      const topPts = [];
      const botPts = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const ub = Math.max(0, Math.min(1, u - bias));
        const envF =
          (Math.exp(-Math.pow((ub - 0.29) / 0.13, 2)) * 0.90 +
            Math.exp(-Math.pow((ub - 0.56) / 0.16, 2)) * 1.22) *
          Math.sin(u * Math.PI);
        const envC = Math.exp(-Math.pow((ub - 0.50) / 0.14, 2)) * 1.42 * Math.sin(u * Math.PI);

        const fx = u * w;
        const fy = h * 0.48 + Math.sin(u * 9.2 * freq - t * 0.62 + spec.phase) * h * 0.26 * envF * this.profile.ampScale;
        const cx = w * (0.12 + u * 0.76);
        const cy = h * 0.48 + Math.sin(u * 11.4 * freq - t * 0.76 + spec.phase) * h * 0.32 * envC * this.profile.ampScale;
        const alpha = (u - 0.5) * Math.PI * 2 + spec.phase * 0.34 + t * 0.26;
        const ox = w * 0.5 + Math.cos(alpha) * w * 0.27;
        const oy = h * 0.48 + Math.sin(alpha) * h * 0.26 * this.profile.ampScale;

        const x = fx * wFlow + cx * wCrest + ox * wOrbit;
        const y = fy * wFlow + cy * wCrest + oy * wOrbit;
        const halfH = h * spec.thickness * this.profile.widthScale * (0.15 + 0.85 * Math.sin(u * Math.PI));
        topPts.push([x, y - halfH]);
        botPts.push([x, y + halfH]);
      }

      ctx.beginPath();
      topPts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
      grad.addColorStop(0.0, 'rgba(155, 174, 200, 0.10)');
      grad.addColorStop(0.32, spec.colA);
      grad.addColorStop(0.60, spec.colB);
      grad.addColorStop(0.84, spec.colA);
      grad.addColorStop(1.0, 'rgba(155, 174, 200, 0.08)');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      topPts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y + 2) : ctx.lineTo(x, y + 2)));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.6 * (this.dpr || 1);
      ctx.stroke();
    }
  }

  pause() {
    this.userPaused = true;
    this._syncLoop();
    this._emitState();
  }

  resume() {
    this.userPaused = false;
    this._syncLoop();
    this._emitState();
  }

  togglePause() {
    if (this.userPaused) this.resume();
    else this.pause();
  }

  getDiagnostics() {
    return {
      backend: this.backend,
      mode: this.mode,
      tier: this.tier.name,
      dpr: this.dpr || 1,
      form: this.form,
      paused: this.userPaused,
      reducedMotion: this.reducedMotion,
      fps: this.userPaused ? 0 : this.fpsEstimate,
      simTime: Number(this.simTime.toFixed(3)),
      bodies: this.mode === 'accent' ? GLASS_BODIES_ACCENT.length : GLASS_BODIES_HERO.length,
      strands: this.tier.strands,
    };
  }

  _emitState() {
    if (this.onStateChange) {
      this.onStateChange(this.getDiagnostics());
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.reducedMotionQuery && this.reducedMotionQuery.removeEventListener) {
      this.reducedMotionQuery.removeEventListener('change', this._onReducedMotion);
    }
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this._intersectionObserver) this._intersectionObserver.disconnect();

    if (this.gl) {
      const gl = this.gl;
      gl.deleteBuffer(this.causticVBO);
      gl.deleteBuffer(this.glassVBO);
      gl.deleteBuffer(this.glassIBO);
      gl.deleteBuffer(this.filamentVBO);
      gl.deleteBuffer(this.filamentIBO);
      gl.deleteProgram(this.progCaustic);
      gl.deleteProgram(this.progGlass);
      gl.deleteProgram(this.progFilament);
      this.gl = null;
    }
  }
}
