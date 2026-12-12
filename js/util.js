// 공용 도구: 효과음, 진동, 랜덤, DOM 헬퍼, 점수 규칙
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: (t) => 1 - Math.pow(1 - t, 3), inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmtTime = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

// 점수 규칙 (전 단계 공통)
export const RULE = { correct: 100, perSec: 10, clear: 500 };

// 게임 시계: 일시정지된 동안은 시간이 흐르지 않음 (제한 시간·걸린 시간 모두 이 값으로 잼)
export const gclock = {
  paused: false, at: 0, off: 0,
  now() { return (this.paused ? this.at : performance.now()) - this.off; },
  pause() { if (!this.paused) { this.paused = true; this.at = performance.now(); } },
  resume() { if (this.paused) { this.off += performance.now() - this.at; this.paused = false; } },
};
export const gnow = () => gclock.now();

// 문제 식별자: 문장 내용으로 만든 짧은 해시 (선생님 통계에서 문제를 다시 찾을 때 씀)
export function qid(text) { let h = 5381; for (const ch of text) h = (Math.imul(h, 33) ^ ch.codePointAt(0)) >>> 0; return h.toString(36); }
export function gradeOf(acc) { return acc >= 0.95 ? "S" : acc >= 0.85 ? "A" : acc >= 0.7 ? "B" : "C"; }

// ── 효과음 (WebAudio 합성) ──
let ac = null, muted = localStorage.getItem("vl.mute") === "1";
export function isMuted() { return muted; }
export function setMuted(m) { muted = m; localStorage.setItem("vl.mute", m ? "1" : "0"); }
export function unlockAudio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) {} }
function tone(f, d, { type = "sine", v = 0.2, at = 0, slide = 0, attack = 0.005 } = {}) {
  if (muted || !ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, { v = 0.2, at = 0, hp = 800, lp = 8000 } = {}) {
  if (muted || !ac) return;
  const t = ac.currentTime + at, n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(); s.buffer = b;
  const h = ac.createBiquadFilter(); h.type = "highpass"; h.frequency.value = hp;
  const l = ac.createBiquadFilter(); l.type = "lowpass"; l.frequency.value = lp;
  const g = ac.createGain(); g.gain.value = v;
  s.connect(h).connect(l).connect(g).connect(ac.destination); s.start(t);
}
export const sfx = {
  tap: () => tone(660, 0.05, { type: "triangle", v: 0.08 }),
  tick: () => { tone(2400, 0.03, { type: "square", v: 0.05 }); noise(0.02, { v: 0.08, hp: 3000 }); },
  tock: () => { tone(1500, 0.04, { type: "square", v: 0.05 }); noise(0.03, { v: 0.08, hp: 2000 }); },
  good: () => { tone(880, 0.12, { type: "triangle", v: 0.16 }); tone(1320, 0.18, { type: "triangle", v: 0.14, at: 0.07 }); },
  bad: () => { tone(160, 0.25, { type: "sawtooth", v: 0.12, slide: -60 }); noise(0.18, { v: 0.15, hp: 100, lp: 900 }); },
  clunk: () => { tone(90, 0.3, { type: "square", v: 0.14, slide: -30 }); noise(0.25, { v: 0.25, hp: 60, lp: 700 }); },
  whoosh: () => noise(0.35, { v: 0.12, hp: 400, lp: 3000 }),
  slow: () => tone(220, 0.8, { type: "sine", v: 0.12, slide: -140, attack: 0.05 }),
  hit: () => { noise(0.05, { v: 0.22, hp: 2500 }); tone(900, 0.06, { type: "triangle", v: 0.1, slide: -300 }); },
  smash: () => { noise(0.12, { v: 0.4, hp: 1500 }); tone(520, 0.12, { type: "triangle", v: 0.2, slide: 400 }); },
  thud: () => { tone(110, 0.2, { v: 0.25, slide: -50 }); noise(0.1, { v: 0.15, lp: 600 }); },
  stamp: () => { tone(70, 0.25, { type: "sine", v: 0.35, slide: -30 }); noise(0.12, { v: 0.3, hp: 80, lp: 1500 }); },
  chime: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.2, { type: "sine", v: 0.12, at: i * 0.18 })),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, { type: "triangle", v: 0.13, at: i * 0.09 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.4, { type: "triangle", v: 0.12, at: i * 0.16 })),
  warn: () => tone(1000, 0.06, { type: "square", v: 0.05 }),
};
export function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }

// 화면 위 점수 팝업
export function pop(text, x, y, cls = "") {
  const p = el("div", { class: "pop " + cls }, text);
  p.style.left = x + "px"; p.style.top = y + "px";
  document.body.append(p); setTimeout(() => p.remove(), 1100);
}
export function shake(node, cls = "shake") { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); setTimeout(() => node.classList.remove(cls), 500); }

// 캔버스를 부모 크기에 맞춤 (DPR)
export function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  const c = cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0);
  return { c, w: r.width, h: r.height };
}

// 문장 내 [단어] 강조 / ____ 빈칸 렌더링
export function richSentence(s, { blank = null, clue = null } = {}) {
  let h = esc(s);
  if (clue) { const k = esc(clue); const i = h.indexOf(k); if (i >= 0) h = h.slice(0, i) + `<span class="clue">${k}</span>` + h.slice(i + k.length); }
  h = h.replace(/\[([^\]]+)\]/g, '<b class="hl">$1</b>');
  let n = 0;
  h = h.replace(/____/g, () => { const t = Array.isArray(blank) ? blank[n] : blank; n++; return `<span class="blank${t ? " filled" : ""}">${t ? esc(t) : "&nbsp;"}</span>`; });
  return h;
}
