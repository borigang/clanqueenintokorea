// 🟢 초급 · 시간을 맞추는 시계공
import { TENSE, TENSE_BOSS, POINTS } from "../data/tense.js";
import { el, $, shuffle, sfx, buzz, pop, shake, fitCanvas, richSentence, RULE, clamp, ease, lerp, gnow, gclock, qid } from "../util.js";

const TIERS = [
  { n: 3, lv: [1], sec: 26, name: "기본 시계" },
  { n: 3, lv: [2], sec: 25, name: "응용 시계" },
  { n: 3, lv: [3], sec: 24, name: "고난도 시계" },
  { n: 1, lv: [4], sec: 29, name: "보스 시계 (빈칸 2개)" },
];
const TOTAL = TIERS.reduce((a, t) => a + t.n, 0);
const FX_LABEL = { now: "▶ 지금 이 순간", perf: "⟳ 과거 → 지금까지", past: "⟲ 과거 한 시점", back2: "⟲⟲ 과거의 과거", mirror: "⇋ 현실의 반대 (가정)", ques: "? 과거에 대한 추측·후회", gear: "⚙ 거꾸로 맞물린 톱니 (수동)" };

export function start(root, api) {
  root.innerHTML = "";
  const wrap = el("div", { class: "g-clock" });
  const hud = el("div", { class: "hud" },
    el("button", { class: "hud-x", "aria-label": "그만하기", onclick: () => api.quit() }, "✕"),
    el("div", { class: "hud-mid" }, el("div", { class: "hud-title" }, "시계 ", el("b", { id: "ck-n" }, "1"), ` / ${TOTAL}`), el("div", { class: "dots", id: "ck-dots" })),
    el("div", { class: "hud-score" }, el("small", {}, "SCORE"), el("b", { id: "ck-score" }, "0")));
  const stage = el("div", { class: "ck-stage" }, el("canvas", { id: "ck-cv" }), el("div", { class: "ck-fxlabel", id: "ck-fxl" }));
  const card = el("div", { class: "ck-card" },
    el("div", { class: "ck-tag", id: "ck-tag" }),
    el("div", { class: "ck-sent", id: "ck-sent" }));
  const opts = el("div", { class: "ck-opts", id: "ck-opts" });
  const fb = el("div", { class: "ck-fb hidden", id: "ck-fb" });
  wrap.append(hud, stage, card, opts, fb);
  root.append(wrap);
  for (let i = 0; i < TOTAL; i++) $("#ck-dots").append(el("i", { class: i >= TOTAL - 1 ? "boss" : "" }));

  // ── 상태 ──
  const used = new Set();
  const typeCnt = {};
  let solved = 0, score = 0, answered = 0, correct = 0, asked = 0;
  const wrongs = [], log = [];
  const t0 = gnow();
  let q = null, qStart = 0, qSec = 26, phase = "idle", raf = 0, alive = true;

  // 시계 연출 상태
  const S = { gearRot: 0, gearSpeed: 0.6, gearDir: 1, frozen: 0, hourA: -Math.PI / 2 + 0.4, minA: -Math.PI / 2 + 4.1, flip: 1, quest: 0, glow: 0, shakeT: 0, jam: 0, ring: 0, chime: 0, red: 0 };
  let anim = null;
  const cv = $("#ck-cv", root);
  let G = fitCanvas(cv);
  const ro = new ResizeObserver(() => { G = fitCanvas(cv); }); ro.observe(cv);

  function tierNow() { let acc = 0; for (const t of TIERS) { acc += t.n; if (solved < acc) return t; } return TIERS[3]; }

  function nextQ() {
    if (!alive) return;
    if (solved >= TOTAL) return clearAll();
    if (asked >= 27) return end(false);
    const t = tierNow();
    const bank = t.lv[0] === 4 ? TENSE_BOSS : TENSE.filter((x) => t.lv.includes(x.lv));
    let pool = bank.filter((x) => !used.has(x));
    if (!pool.length) { bank.forEach((x) => used.delete(x)); pool = bank.filter((x) => x !== q); }
    // 유형 고르게: 지금까지 가장 적게 나온 유형 중에서 무작위
    const least = Math.min(...pool.map((x) => typeCnt[x.p] || 0));
    q = shuffle(pool.filter((x) => (typeCnt[x.p] || 0) === least))[0];
    typeCnt[q.p] = (typeCnt[q.p] || 0) + 1; used.add(q); asked++;
    qSec = t.sec;
    $("#ck-n").textContent = Math.min(solved + 1, TOTAL);
    $("#ck-tag").innerHTML = `<span class="tier">${t.lv[0] === 4 ? "BOSS" : t.name}</span>`;
    $("#ck-sent").innerHTML = richSentence(q.s);
    const box = $("#ck-opts"); box.innerHTML = ""; box.classList.remove("hidden");
    $("#ck-fb").classList.add("hidden");
    shuffle(q.o.map((o, i) => ({ o, ok: i === 0 }))).forEach((it, i) => {
      box.append(el("button", { class: "gearbtn" + (q.lv === 4 ? " long" : ""), style: { animationDelay: i * 60 + "ms" }, onclick: (e) => choose(it, e.currentTarget) },
        el("span", { class: "gi", html: gearSVG() }), el("span", { class: "gt" }, it.o)));
    });
    phase = "ask"; qStart = gnow(); S.frozen = 1;
    sfx.tock();
    card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
  }

  function choose(it, btn) {
    if (phase !== "ask") return;
    phase = "result"; answered++;
    const left = Math.max(0, qSec - (gnow() - qStart) / 1000);
    $$btns().forEach((b) => (b.disabled = true));
    if (it.ok) {
      correct++; solved++; log.push({ id: qid(q.s), ok: 1 });
      const gain = RULE.correct + Math.ceil(left) * RULE.perSec;
      score += gain; $("#ck-score").textContent = score;
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+" + gain, r.left + r.width / 2, r.top, "good");
      $("#ck-sent").innerHTML = richSentence(q.s, { blank: q.o[0].split(" / "), clue: q.k });
      sfx.tick(); setTimeout(sfx.tock, 140); sfx.good(); buzz(20);
      markDot(true);
      playFx(q.fx);
      setTimeout(nextQ, 1500);
    } else {
      wrong(btn, it.o, left <= 0);
    }
  }

  function wrong(btn, chosen, timeout) {
    if (btn) btn.classList.add("no");
    $$btns().forEach((b) => { if (b.querySelector(".gt").textContent === q.o[0]) b.classList.add("ok"); });
    wrongs.push({ head: POINTS[q.p], q: q.s, a: q.o[0], mine: timeout ? "시간 초과" : chosen, e: q.e }); log.push({ id: qid(q.s), ok: 0 });
    sfx.clunk(); buzz([60, 40, 60]); S.jam = 1; S.shakeT = 1; S.red = 1;
    shake(wrap);
    markDot(false);
    $("#ck-sent").innerHTML = richSentence(q.s, { blank: q.o[0].split(" / "), clue: q.k });
    const f = $("#ck-fb");
    f.innerHTML = "";
    f.append(
      el("div", { class: "fb-h" }, el("b", {}, timeout ? "시간 초과" : "톱니가 어긋났습니다"), el("span", {}, "정답 ", el("em", {}, q.o[0]))),
      el("p", { class: "fb-e" }, el("span", { class: "fb-k" }, "단서: " + q.k), " ", q.e),
      el("button", { class: "btn primary", onclick: () => { f.classList.add("hidden"); S.jam = 0; nextQ(); } }, "다음 시계"));
    setTimeout(() => { if (!alive) return; $("#ck-opts").classList.add("hidden"); f.classList.remove("hidden"); }, 650);
  }

  function markDot(ok) {
    const d = $("#ck-dots").children;
    if (ok) d[solved - 1]?.classList.add("on");
    else { const x = d[solved]; if (x) { x.classList.remove("miss"); void x.offsetWidth; x.classList.add("miss"); } }
  }
  const $$btns = () => [...$("#ck-opts").querySelectorAll("button")];

  function playFx(fx) {
    const now = gnow();
    const h0 = S.hourA, m0 = S.minA;
    const lab = $("#ck-fxl"); lab.textContent = ""; lab.className = "ck-fxlabel";
    setTimeout(() => lab.classList.remove("show"), 1400);
    S.frozen = 0;
    const TAU = Math.PI * 2;
    const target = { now: [-Math.PI / 2, -Math.PI / 2], perf: [h0 + 0.5, m0 + TAU], past: [h0 - 0.5, m0 - TAU], back2: [h0 - 1, m0 - 2 * TAU], mirror: [h0, m0], ques: [h0, m0], gear: [h0 + 0.3, m0 + 2] }[fx] || [h0, m0];
    if (fx === "now") { target[0] = h0 + ((-Math.PI / 2 - h0) % TAU + TAU) % TAU; target[1] = m0 + ((-Math.PI / 2 - m0) % TAU + TAU) % TAU; }
    if (fx === "gear") S.gearDir = -1;
    anim = { fx, t0: now, d: 1200, h0, m0, h1: target[0], m1: target[1] };
    S.glow = 1;
  }

  function clearAll() {
    phase = "clear"; S.frozen = 0; S.chime = 1; S.gearSpeed = 2;
    sfx.chime(); buzz([30, 60, 30, 60, 120]);
    $("#ck-opts").classList.add("hidden");
    $("#ck-sent").innerHTML = '<div class="clear-msg">모든 시계가 <b>정각</b>을 울립니다</div>';
    $("#ck-tag").innerHTML = '<span class="pt">CLEAR</span>';
    score += RULE.clear; $("#ck-score").textContent = score;
    setTimeout(() => end(true), 2600);
  }

  function end(cleared) {
    if (!alive) return;
    alive = false;
    api.finish({ stage: "clock", score, correct, total: answered, timeMs: gnow() - t0, cleared, wrongs, log, extra: `${solved}/${TOTAL} 시계 수리` });
  }

  // ── 렌더 루프 ──
  let last = gnow();
  function frame(now) {
    now = gnow();
    if (gclock.paused) { raf = requestAnimationFrame(frame); return; }
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // 타이머
    let frac = 1;
    if (phase === "ask") {
      const el2 = (now - qStart) / 1000; frac = clamp(1 - el2 / qSec, 0, 1);
      if (frac <= 0) { phase = "result"; answered++; $$btns().forEach((b) => (b.disabled = true)); wrong(null, "", true); }
      else if (qSec - el2 < 3 && Math.floor(el2 * 2) !== Math.floor((el2 - dt) * 2)) sfx.warn();
    }
    // 연출
    if (anim) {
      const k = clamp((now - anim.t0) / anim.d, 0, 1), e = ease.inOut(k);
      S.hourA = lerp(anim.h0, anim.h1, e); S.minA = lerp(anim.m0, anim.m1, e);
      if (anim.fx === "mirror") S.flip = Math.cos(k * Math.PI * 2);
      if (anim.fx === "ques") S.quest = Math.sin(k * Math.PI);
      if (k >= 1) { anim = null; S.flip = 1; S.quest = 0; S.gearDir = 1; }
    }
    if (!S.frozen && !S.jam) S.gearRot += dt * S.gearSpeed * S.gearDir * (anim ? 3 : 1);
    S.glow = Math.max(0, S.glow - dt * 0.8); S.shakeT = Math.max(0, S.shakeT - dt * 2.5); S.red = Math.max(0, S.red - dt * 1.2);
    if (S.chime) S.ring += dt;
    draw(G.c, G.w, G.h, frac, now / 1000);
    raf = requestAnimationFrame(frame);
  }

  function draw(c, w, h, frac, T) {
    c.clearRect(0, 0, w, h);
    const cx = w / 2 + (S.shakeT ? Math.sin(T * 80) * 6 * S.shakeT : 0), cy = h / 2, R = Math.min(w * 0.4, h * 0.42);
    // 작업대 배경
    const bg = c.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(w, h));
    bg.addColorStop(0, "#2a1d12"); bg.addColorStop(1, "#0b0806");
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    // 벽시계들 (클리어 시 흔들림)
    const wall = [[0.1, 0.22], [0.9, 0.2], [0.08, 0.82], [0.92, 0.8]];
    wall.forEach(([x, y], i) => miniClock(c, x * w, y * h, Math.min(w, h) * 0.075, T, i));
    // 렌즈 내부
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
    const plate = c.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx, cy, R);
    plate.addColorStop(0, "#3b2c1c"); plate.addColorStop(1, "#140e08");
    c.fillStyle = plate; c.fillRect(cx - R, cy - R, R * 2, R * 2);
    // 제네바 줄무늬
    c.globalAlpha = 0.07; c.strokeStyle = "#f5d9a0"; c.lineWidth = R * 0.05;
    for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(cx - R, cy + i * R * 0.17 - R * 0.3); c.lineTo(cx + R, cy + i * R * 0.17 + R * 0.3); c.stroke(); }
    c.globalAlpha = 1;
    const g = S.gearRot;
    gear(c, cx - R * 0.55, cy - R * 0.5, R * 0.42, 22, g * 0.8, "#b88a3e");
    gear(c, cx + R * 0.6, cy - R * 0.35, R * 0.33, 18, -g * 1.05 + 0.1, "#c9a14f");
    gear(c, cx + R * 0.45, cy + R * 0.58, R * 0.4, 20, g * 0.9, "#a87a32");
    gear(c, cx - R * 0.62, cy + R * 0.48, R * 0.28, 14, -g * 1.4, "#d4ae5c");
    gear(c, cx, cy, R * 0.12, 10, g * 3, "#e2c27a");
    // 루비
    [[-0.55, -0.5], [0.6, -0.35], [0.45, 0.58], [-0.62, 0.48]].forEach(([x, y]) => { c.fillStyle = "#c2183a"; c.beginPath(); c.arc(cx + x * R, cy + y * R, R * 0.035, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.arc(cx + x * R - 2, cy + y * R - 2, R * 0.01, 0, 7); c.fill(); });
    // 다이얼
    c.save(); c.translate(cx, cy); c.scale(S.flip || 0.001, 1);
    const dr = R * 0.5;
    c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = 20;
    const face = c.createRadialGradient(-dr * 0.3, -dr * 0.3, 0, 0, 0, dr);
    const mirrored = S.flip < 0;
    face.addColorStop(0, mirrored ? "#e9e0ff" : "#fff8ea"); face.addColorStop(1, mirrored ? "#a99ad8" : "#e8d9b8");
    c.fillStyle = face; c.beginPath(); c.arc(0, 0, dr, 0, 7); c.fill(); c.shadowBlur = 0;
    c.strokeStyle = "#7a5a2a"; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
      c.strokeStyle = big ? "#2b1d0e" : "#8b7550"; c.lineWidth = big ? 2.2 : 1;
      c.beginPath(); c.moveTo(Math.cos(a) * dr * (big ? 0.8 : 0.86), Math.sin(a) * dr * (big ? 0.8 : 0.86)); c.lineTo(Math.cos(a) * dr * 0.92, Math.sin(a) * dr * 0.92); c.stroke();
    }
    c.fillStyle = "#2b1d0e"; c.font = `600 ${dr * 0.16}px "Source Serif 4", serif`; c.textAlign = "center"; c.textBaseline = "middle";
    ["XII", "III", "VI", "IX"].forEach((n, i) => { const a = (i / 4) * Math.PI * 2 - Math.PI / 2; c.fillText(n, Math.cos(a) * dr * 0.64, Math.sin(a) * dr * 0.64); });
    if (S.quest > 0) { c.globalAlpha = S.quest; c.fillStyle = "#7b4dff"; c.font = `800 ${dr * 0.9}px Fredoka, sans-serif`; c.fillText("?", 0, dr * 0.05); c.globalAlpha = 1; }
    // 바늘
    hand(c, S.hourA, dr * 0.45, 6, "#1d130a");
    hand(c, S.minA, dr * 0.72, 4, "#1d130a");
    c.fillStyle = "#b5862f"; c.beginPath(); c.arc(0, 0, dr * 0.06, 0, 7); c.fill();
    c.restore();
    // 정지 효과
    if (phase === "ask") {
      c.fillStyle = "rgba(80,150,255,.10)"; c.fillRect(cx - R, cy - R, R * 2, R * 2);
      c.fillStyle = "rgba(190,220,255,.55)";
      for (let i = 0; i < 26; i++) { const x = cx + Math.sin(i * 12.9) * R * 0.9, y = cy + Math.cos(i * 7.3) * R * 0.9; c.beginPath(); c.arc(x, y, 1.2 + (i % 3), 0, 7); c.fill(); }
    }
    if (S.red > 0) { c.fillStyle = `rgba(255,40,40,${S.red * 0.3})`; c.fillRect(cx - R, cy - R, R * 2, R * 2); }
    if (S.glow > 0) { c.fillStyle = `rgba(255,220,120,${S.glow * 0.25})`; c.fillRect(cx - R, cy - R, R * 2, R * 2); }
    // 렌즈 반사
    const gl = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    gl.addColorStop(0, "rgba(255,255,255,.18)"); gl.addColorStop(0.35, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(255,255,255,.04)");
    c.fillStyle = gl; c.fillRect(cx - R, cy - R, R * 2, R * 2);
    c.restore();
    // 황동 테
    c.lineWidth = R * 0.09;
    const rim = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rim.addColorStop(0, "#f6dc93"); rim.addColorStop(0.5, "#8a6424"); rim.addColorStop(1, "#e7c172");
    c.strokeStyle = rim; c.beginPath(); c.arc(cx, cy, R + R * 0.045, 0, 7); c.stroke();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; c.fillStyle = "#5c4116"; c.beginPath(); c.arc(cx + Math.cos(a) * (R + R * 0.045), cy + Math.sin(a) * (R + R * 0.045), R * 0.018, 0, 7); c.fill(); }
    // 타이머 링
    if (phase === "ask") {
      const col = frac > 0.5 ? "#3ddc97" : frac > 0.25 ? "#ffc93c" : "#ff5a5f";
      c.lineWidth = 6; c.lineCap = "round"; c.strokeStyle = "rgba(0,0,0,.5)";
      c.beginPath(); c.arc(cx, cy, R + R * 0.13, 0, 7); c.stroke();
      c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 12;
      c.beginPath(); c.arc(cx, cy, R + R * 0.13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); c.stroke(); c.shadowBlur = 0;
      const tx = cx + (R + R * 0.13) * Math.cos(-Math.PI / 4) + 18, ty = cy - (R + R * 0.13) * Math.sin(Math.PI / 4) - 8;
      c.fillStyle = "rgba(0,0,0,.6)"; c.beginPath(); c.arc(tx, ty, 19, 0, 7); c.fill();
      c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = col; c.font = "700 20px Fredoka, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(Math.ceil(frac * qSec), tx, ty + 1);
    }
  }

  function miniClock(c, x, y, r, T, i) {
    const sw = S.chime ? Math.sin(T * 14 + i) * 0.25 * Math.min(1, S.ring) : 0;
    c.save(); c.translate(x, y); c.rotate(sw);
    c.fillStyle = "#3a2817"; c.beginPath(); c.arc(0, 0, r * 1.12, 0, 7); c.fill();
    c.fillStyle = S.chime ? "#fff3c4" : "#d9c9a3"; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    const m = S.chime ? -Math.PI / 2 : T * 0.3 + i * 2, hh = S.chime ? -Math.PI / 2 : T * 0.03 + i;
    c.strokeStyle = "#2b1d0e"; c.lineCap = "round"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(hh) * r * 0.5, Math.sin(hh) * r * 0.5); c.stroke();
    c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(m) * r * 0.8, Math.sin(m) * r * 0.8); c.stroke();
    if (S.chime) { c.strokeStyle = `rgba(255,220,120,${0.6 - (S.ring % 0.6)})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r * (1.2 + (S.ring % 0.6) * 1.5), 0, 7); c.stroke(); }
    c.restore();
  }

  raf = requestAnimationFrame(frame);
  setTimeout(nextQ, 300);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); };
}

function gear(c, x, y, r, n, a, col) {
  c.save(); c.translate(x, y); c.rotate(a);
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, s = (Math.PI * 2) / n;
    c.lineTo(Math.cos(a0) * r * 0.86, Math.sin(a0) * r * 0.86);
    c.lineTo(Math.cos(a0 + s * 0.15) * r, Math.sin(a0 + s * 0.15) * r);
    c.lineTo(Math.cos(a0 + s * 0.45) * r, Math.sin(a0 + s * 0.45) * r);
    c.lineTo(Math.cos(a0 + s * 0.6) * r * 0.86, Math.sin(a0 + s * 0.6) * r * 0.86);
  }
  c.closePath();
  const gr = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
  gr.addColorStop(0, "#fff0c0"); gr.addColorStop(0.4, col); gr.addColorStop(1, "#5a3f15");
  c.fillStyle = gr; c.fill();
  c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 1; c.stroke();
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5; i++) { const b = (i / 5) * Math.PI * 2; c.beginPath(); c.ellipse(Math.cos(b) * r * 0.5, Math.sin(b) * r * 0.5, r * 0.16, r * 0.11, b, 0, 7); c.fill(); }
  c.globalCompositeOperation = "source-over";
  c.fillStyle = "#2a1c0c"; c.beginPath(); c.arc(0, 0, r * 0.12, 0, 7); c.fill();
  c.restore();
}
function hand(c, a, len, w, col) {
  c.save(); c.rotate(a + Math.PI / 2);
  c.fillStyle = col; c.beginPath();
  c.moveTo(-w / 2, len * 0.15); c.lineTo(w / 2, len * 0.15); c.lineTo(w * 0.25, -len); c.lineTo(-w * 0.25, -len); c.closePath(); c.fill();
  c.restore();
}
function gearSVG() {
  let d = "";
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, s = Math.PI / 10; const p = (r, b) => `${(12 + Math.cos(b) * r).toFixed(2)},${(12 + Math.sin(b) * r).toFixed(2)}`; d += `${i ? "L" : "M"}${p(8.6, a)}L${p(11, a + s * 0.3)}L${p(11, a + s * 0.9)}L${p(8.6, a + s * 1.2)}`; }
  return `<svg viewBox="0 0 24 24"><path d="${d}Z" fill="currentColor"/><circle cx="12" cy="12" r="3.2" fill="var(--gear-hole)"/></svg>`;
}
