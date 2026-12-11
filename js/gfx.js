// 공용 3D 도구 (Three.js): 렌더러·후처리·텍스처·모델
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export { THREE };
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ── 화질: auto(기본) | high | low ──
// auto는 처음엔 고화질로 시작하고, 실제로 프레임이 떨어지면 해상도를 단계적으로 낮춘 뒤
// 같은 접속 동안 다음 스테이지는 저사양으로 시작한다.
const QKEY = "vl-quality", AUTOLOW = "vl-autolow";
export function qualityPref() { try { return localStorage.getItem(QKEY) || "auto"; } catch { return "auto"; } }
export function isLow() {
  const p = qualityPref();
  if (p === "low") return true;
  if (p === "high") return false;
  try { if (sessionStorage.getItem(AUTOLOW)) return true; } catch {}
  const mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
  return !!((mem && mem <= 2) || (cores && cores <= 2));
}
export const basePixelRatio = () => (isLow() ? 1 : Math.min(devicePixelRatio || 1, 2));
export const shadowSize = (n) => (isLow() ? Math.max(512, n / 2) : n);

// 매 프레임 perf(dt초) 호출 → 2초 평균 FPS가 낮으면 픽셀 비율을 낮춤
export function perfGuard(renderer, composers = []) {
  let acc = 0, n = 0, warm = 2;
  const steps = [1.5, 1.25, 1, 0.8];
  return (dt) => {
    if (qualityPref() === "high" || !(dt > 0) || dt > 0.5) return;
    if (warm > 0) { warm -= dt; return; }
    acc += dt; n++;
    if (acc < 2) return;
    const fps = n / acc; acc = 0; n = 0;
    if (fps >= 38) return;
    if (fps < 30) { try { sessionStorage.setItem(AUTOLOW, "1"); } catch {} }
    const cur = renderer.getPixelRatio(), next = steps.find((s) => s < cur - 0.01);
    if (!next) return;
    renderer.setPixelRatio(next);
    composers.forEach((c) => c.setPixelRatio(next));
    warm = 1;
    console.info(`[화질] ${fps.toFixed(0)}fps → 픽셀 비율 ${next}`);
  };
}

export function makeRenderer(canvas, { alpha = false, shadows = false } = {}) {
  const low = isLow();
  const r = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha, powerPreference: "high-performance" });
  r.setPixelRatio(basePixelRatio());
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  if (shadows) { r.shadowMap.enabled = true; r.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; }
  return r;
}

// ── 실사 에셋 (Poly Haven CC0 HDRI·PBR 텍스처) ──
export const ASSET = (p) => new URL("../assets/" + p, import.meta.url).href;
const _cache = new Map();
const once = (k, f) => { if (!_cache.has(k)) _cache.set(k, f().catch((e) => { _cache.delete(k); throw e; })); return _cache.get(k); };
export function loadHDR(name) {
  return once("hdr:" + name, async () => {
    const { RGBELoader } = await import("three/addons/loaders/RGBELoader.js");
    const t = await new RGBELoader().loadAsync(ASSET(`hdr/${name}_512.hdr`));
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  });
}
// HDRI를 조명/반사 환경으로 (로딩 전엔 기존 환경 유지)
export async function applyHDR(renderer, scene, name, intensity = 1, rotY = 0) {
  try {
    const hdr = await loadHDR(name);
    if (!renderer.getContext() || renderer.getContext().isContextLost()) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(hdr).texture; pmrem.dispose();
    scene.environment = env; scene.environmentIntensity = intensity;
    scene.environmentRotation.y = rotY;
    return env;
  } catch (e) { console.warn("HDR", e); }
}
export function loadTex(file, { srgb = true, repeat = null } = {}) {
  return once("tex:" + file, () => new THREE.TextureLoader().loadAsync(ASSET("tex/" + file))).then((t0) => {
    const t = t0.clone(); t.needsUpdate = true;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  });
}
// PBR 세트를 재질에 입힘 (도착하는 대로)
export function applyPBR(mat, name, { repeat = null, normal = 1, keepColor = false, map = true } = {}) {
  return Promise.all([
    map ? loadTex(`${name}_diff.jpg`, { repeat }) : null, loadTex(`${name}_nor_gl.jpg`, { srgb: false, repeat }), loadTex(`${name}_rough.jpg`, { srgb: false, repeat }),
  ]).then(([d, n, r]) => {
    if (map) mat.map = d;
    mat.normalMap = n; mat.normalScale.set(normal, normal); mat.roughnessMap = r;
    if (map && !keepColor) mat.color.set("#ffffff");
    mat.needsUpdate = true; return mat;
  }).catch((e) => console.warn("PBR", e));
}
export function prefetch(list) { list.forEach((f) => fetch(ASSET(f)).catch(() => {})); }

export function studioEnv(renderer, scene, intensity = 1) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = intensity;
  pmrem.dispose();
  return env;
}

// 후처리: 렌더 → 블룸 → 색보정(틴트·비네트·색수차·루페 렌즈) → 출력
export function makeComposer(renderer, scene, camera, { bloom = [0.6, 0.5, 0.85], lens = 0 } = {}) {
  const composer = new EffectComposer(renderer, msaaTarget());
  composer.addPass(new RenderPass(scene, camera));
  const bl = new UnrealBloomPass(new THREE.Vector2(256, 256), ...bloom);
  composer.addPass(bl);
  const grade = new ShaderPass(Grade);
  grade.uniforms.uLens.value = lens;
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  return { composer, bloom: bl, grade, u: grade.uniforms };
}

// 후처리 경로에서도 계단 현상 없게 MSAA 렌더타깃
export function msaaTarget() {
  return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isLow() ? 0 : 4 });
}

const Grade = {
  uniforms: {
    tDiffuse: { value: null }, uAspect: { value: 1 }, uTime: { value: 0 },
    uTint: { value: new THREE.Color(0.6, 0.75, 1.3) }, uTintAmt: { value: 0 }, uDesat: { value: 0 },
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uRed: { value: 0 },
    uVig: { value: 0.45 }, uCA: { value: 0.0015 }, uLens: { value: 0 }, uLensR: { value: 0.46 }, uGrain: { value: 0.025 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAspect, uTime, uTintAmt, uDesat, uFlash, uRed, uVig, uCA, uLens, uLensR, uGrain;
    uniform vec3 uTint, uFlashCol; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      vec2 cs = c * vec2(uAspect, 1.0);
      float d = length(cs);
      float ca = uCA * (1.0 + d * 3.0);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ca).b;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l), uDesat);
      col = mix(col, l * uTint, uTintAmt);
      col *= mix(1.0, smoothstep(0.95, 0.15, d), uVig);
      col = mix(col, uFlashCol, uFlash * 0.6);
      col = mix(col, col * vec3(1.7, 0.4, 0.4), uRed * 0.55);
      col += (hash(vUv * 900.0 + uTime) - 0.5) * uGrain;
      // 루페(확대경) 렌즈: 원 밖은 가죽 작업대, 테두리는 황동
      if (uLens > 0.0) {
        float R = uLensR;
        float rim = smoothstep(R - 0.004, R, d) - smoothstep(R + 0.045, R + 0.05, d);
        float ang = atan(cs.y, cs.x);
        vec3 brass = mix(vec3(0.45, 0.3, 0.1), vec3(1.0, 0.86, 0.5), 0.5 + 0.5 * sin(ang * 2.0 + 0.8));
        brass *= 0.75 + 0.5 * smoothstep(R, R + 0.05, d) * (0.5 + 0.5 * cos(ang - 2.3));
        float outside = smoothstep(R + 0.045, R + 0.05, d);
        vec3 leather = vec3(0.07, 0.045, 0.03) * (0.85 + 0.3 * hash(floor(vUv * vec2(uAspect, 1.0) * 220.0)));
        leather *= smoothstep(1.2, 0.3, d);
        float inner = 1.0 - smoothstep(R - 0.06, R, d) * 0.55;
        vec3 lensCol = col * inner;
        col = mix(lensCol, brass, rim * uLens);
        col = mix(col, leather, outside * uLens);
        // 렌즈 반사광
        float hl = smoothstep(0.5, 0.0, length(cs - vec2(-R * 0.45, R * 0.45))) * (1.0 - outside) * 0.08;
        col += hl * uLens;
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

let _glow = null;
export function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  return _glow;
}

// ── 톱니바퀴 (살 구멍·베벨 포함) ──
export function gearGeometry({ r = 1, teeth = 24, depth = 0.08, tooth = 0.1, hub = 0.18, spokes = 5, spokeW = 0.16, rim = 0.16, sharp = false } = {}) {
  const s = new THREE.Shape();
  const n = teeth, ri = r - tooth;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, st = (Math.PI * 2) / n;
    const pts = sharp
      ? [[ri, a], [r, a + st * 0.15], [ri, a + st * 0.6]]
      : [[ri, a], [ri, a + st * 0.08], [r, a + st * 0.22], [r, a + st * 0.5], [ri, a + st * 0.64]];
    pts.forEach(([rr, aa], k) => { const x = Math.cos(aa) * rr, y = Math.sin(aa) * rr; i === 0 && k === 0 ? s.moveTo(x, y) : s.lineTo(x, y); });
  }
  s.closePath();
  // 살(스포크) 사이 구멍
  if (spokes > 0) {
    const r1 = hub + 0.02, r2 = ri - rim;
    for (let k = 0; k < spokes; k++) {
      const a0 = (k / spokes) * Math.PI * 2, a1 = ((k + 1) / spokes) * Math.PI * 2;
      const w1 = spokeW / 2 / r1, w2 = spokeW / 2 / r2;
      const h = new THREE.Path();
      h.moveTo(Math.cos(a0 + w1) * r1, Math.sin(a0 + w1) * r1);
      h.absarc(0, 0, r2, a0 + w2, a1 - w2, false);
      h.lineTo(Math.cos(a1 - w1) * r1, Math.sin(a1 - w1) * r1);
      h.absarc(0, 0, r1, a1 - w1, a0 + w1, true);
      s.holes.push(h);
    }
  }
  const axle = new THREE.Path(); axle.absarc(0, 0, hub * 0.35, 0, Math.PI * 2, true); s.holes.push(axle);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.18, bevelSize: Math.min(0.012, r * 0.01), bevelSegments: 2, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, -depth / 2, 0);
  return g;
}

export const MAT = {
  gold: () => new THREE.MeshPhysicalMaterial({ color: "#e6b85c", metalness: 1, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
  rose: () => new THREE.MeshPhysicalMaterial({ color: "#e8a882", metalness: 1, roughness: 0.3 }),
  steel: () => new THREE.MeshStandardMaterial({ color: "#d8dde6", metalness: 1, roughness: 0.22 }),
  blued: () => new THREE.MeshPhysicalMaterial({ color: "#2a4fd0", metalness: 1, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }),
  ruby: () => new THREE.MeshPhysicalMaterial({ color: "#d0103a", metalness: 0, roughness: 0.05, transmission: 0.35, thickness: 0.2, ior: 1.76, emissive: "#600010", emissiveIntensity: 0.6, clearcoat: 1 }),
};

// ── 도장 (나무 손잡이 + 황동 + 고무면) ──
export function makeStamp(text = "거짓", ink = "#d1262c") {
  const g = new THREE.Group();
  const pts = [];
  const prof = [[0, 0], [0.26, 0], [0.26, 0.06], [0.2, 0.1], [0.12, 0.2], [0.1, 0.55], [0.14, 0.7], [0.2, 0.82], [0.18, 0.95], [0.08, 1.02], [0, 1.03]];
  prof.forEach(([x, y]) => pts.push(new THREE.Vector2(x, y)));
  const woodTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = "#6b3a1c"; c.fillRect(0, 0, w, h); c.globalAlpha = 0.25; for (let i = 0; i < 60; i++) { c.strokeStyle = i % 2 ? "#3a1c0a" : "#8a5230"; c.beginPath(); const x = Math.random() * w; c.moveTo(x, 0); c.bezierCurveTo(x + 10, h * 0.3, x - 10, h * 0.7, x + 4, h); c.stroke(); } });
  const handle = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25 }));
  handle.position.y = 0.16;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 40), new THREE.MeshStandardMaterial({ color: "#d9b25e", metalness: 1, roughness: 0.25 }));
  collar.position.y = 0.11;
  const faceTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#2b0d0e"; c.fillRect(0, 0, w, h);
    c.strokeStyle = ink; c.lineWidth = 16; c.strokeRect(22, 22, w - 44, h - 44);
    c.fillStyle = ink; c.font = "bold 92px 'Black Han Sans', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.save(); c.translate(w / 2, h / 2); c.scale(-1, 1); c.fillText(text, 0, 6); c.restore();
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), [
    new THREE.MeshStandardMaterial({ color: "#3a1214", roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: "#3a1214", roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: "#3a1214", roughness: 0.8 }), new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.7, emissive: ink, emissiveIntensity: 0.05 }),
    new THREE.MeshStandardMaterial({ color: "#3a1214", roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: "#3a1214", roughness: 0.8 }),
  ]);
  base.position.y = 0.04;
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.66), new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: 0.4, clearcoat: 0.6 }));
  block.position.y = 0.12;
  g.add(base, block, collar, handle);
  collar.position.y = 0.2; handle.position.y = 0.24;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

export function disposeScene(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose?.();
    const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { ["map", "emissiveMap", "roughnessMap", "normalMap", "alphaMap"].forEach((k) => x[k]?.dispose?.()); x.dispose?.(); });
  });
}
