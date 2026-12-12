// 🟡 중급 · 다의어 배드민턴 (1인칭)
import { pickDeck } from "../data/poly.js";
import { el, $, shuffle, sfx, buzz, pop, fitCanvas, richSentence, RULE, clamp, lerp, ease, gnow, gclock, qid } from "../util.js";

const WIN = 11;

export function start(root, api) {
  root.innerHTML = "";
  const { words, deck } = pickDeck(5); // 한 판에 다의어 5개, 단어가 고르게 돌아가며 출제
  let di = 0;

  const wrap = el("div", { class: "g-bad" });
  const cv = el("canvas", { id: "bd-cv" });
  const hud = el("div", { class: "hud bd-hud" },
    el("button", { class: "hud-x", "aria-label": "그만하기", onclick: () => api.quit() }, "✕"),
    el("div", { class: "bd-board" },
      el("div", { class: "side me" }, el("small", {}, "나"), el("b", { id: "bd-me" }, "0")),
      el("div", { class: "vs" }, "11점 선승"),
      el("div", { class: "side op" }, el("b", { id: "bd-op" }, "0"), el("small", {}, "상대"))),
    el("div", { class: "hud-score" }, el("small", {}, "SCORE"), el("b", { id: "bd-score" }, "0")));
  const chips = el("div", { class: "bd-words" }, ...words.map((w) => el("span", {}, w.w)));
  const banner = el("div", { class: "bd-banner", id: "bd-banner" });
  const panel = el("div", { class: "bd-panel", id: "bd-panel" },
    el("div", { class: "bd-timer" }, el("i", { id: "bd-bar" })),
    el("div", { class: "bd-sent", id: "bd-sent" }),
    el("div", { class: "bd-q", id: "bd-q" }),
    el("div", { class: "bd-opts", id: "bd-opts" }));
  wrap.append(cv, hud, chips, banner, panel);
  root.append(wrap);

  let G = fitCanvas(cv);
  const ro = new ResizeObserver(() => { G = fitCanvas(cv); }); ro.observe(cv);

  let me = 0, op = 0, score = 0, answered = 0, correct = 0, alive = true, raf = 0;
  const wrongs = [], log = [];
  const t0 = gnow();
  // 셔틀콕 상태: t(0~1) 비행 진행, mode: serve | fly | slow | back | miss | idle
  const sh = { t: 0, mode: "idle", from: null, to: null, peak: 5, spin: 0 };
  let slowStart = 0, limit = 23, q = null, phase = "idle";
  const R = { swing: 0, swingDir: 1, whiff: 0 };
  const O = { swing: 0, x: 0, lunge: 0 };
  let flash = 0, shakeT = 0, slowAmt = 0;

  // ── 원근 투영 ──
  function P(X, Y, Z) {
    const w = G.w, h = G.h, camZ = -2.2, camH = 1.75, hor = h * 0.3;
    const f = w * 0.9;
    const d = Math.max(0.3, Z - camZ);
    return { x: w / 2 + (X * f) / d, y: hor + ((camH - Y) * f) / d, s: f / d };
  }
  const traj = (t) => {
    const a = sh.from, b = sh.to;
    return { X: lerp(a.X, b.X, t), Z: lerp(a.Z, b.Z, t), Y: lerp(a.Y, b.Y, t) + sh.peak * 4 * t * (1 - t) };
  };

  function rally() {
    if (!alive) return;
    if (me >= WIN || op >= WIN) return end();
    if (di >= deck.length) di = 0;
    q = deck[di++];
    banner.className = "bd-banner";
    O.swing = 1; sfx.whoosh();
    sh.from = { X: O.x + 0.3, Y: 2.3, Z: 11.2 };
    sh.to = { X: (Math.random() - 0.5) * 1.0 + 0.4, Y: 1.6, Z: 0.4 };
    sh.peak = 1.1 + Math.random() * 0.3;
    sh.t = 0; sh.mode = "fly";
    phase = "incoming";
  }

  function slowmo() {
    sh.mode = "slow"; phase = "ask"; slowStart = gnow();
    limit = Math.max(20, 23 - me * 0.3);
    sfx.slow(); buzz(15);
    $("#bd-sent").innerHTML = richSentence(q.s);
    $("#bd-q").innerHTML = `여기서 <b>${q.w.w}</b>의 뜻은?`;
    const box = $("#bd-opts"); box.innerHTML = "";
    shuffle(q.w.m.map((m, i) => ({ m, i }))).forEach((o, k) =>
      box.append(el("button", { class: "mbtn", style: { animationDelay: k * 70 + "ms" }, onclick: (e) => answer(o.i, e.currentTarget) }, o.m)));
    panel.classList.add("show");
  }

  function answer(i, btn) {
    if (phase !== "ask") return;
    phase = "resolve"; answered++;
    const left = Math.max(0, limit - (gnow() - slowStart) / 1000);
    const btns = [...$("#bd-opts").children];
    btns.forEach((b) => (b.disabled = true));
    const okBtn = btns.find((b) => b.textContent === q.w.m[q.mi]);
    if (i === q.mi) {
      correct++; log.push({ id: qid(q.s), ok: 1 });
      const gain = RULE.correct + Math.ceil(left) * RULE.perSec;
      score += gain; $("#bd-score").textContent = score;
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+" + gain, r.left + r.width / 2, r.top, "good");
      setTimeout(() => panel.classList.remove("show"), 350);
      R.swing = 1; R.swingDir = 1; sfx.smash(); buzz(30); flash = 1;
      sh.mode = "back"; sh.from = traj(sh.t); sh.to = { X: (Math.random() < 0.5 ? -1 : 1) * 2.4, Y: 0, Z: 10.5 }; sh.peak = 0.6; sh.t = 0;
      O.lunge = 0.0001;
      setTimeout(() => point(true), 650);
    } else {
      if (btn) btn.classList.add("no");
      okBtn?.classList.add("ok");
      wrongs.push({ head: q.w.w, q: q.s, a: q.w.m[q.mi], mine: btn ? q.w.m[i] : "시간 초과", e: `${q.w.w}: ${q.w.m.join(" / ")}` }); log.push({ id: qid(q.s), ok: 0 });
      R.whiff = 1; R.swing = 1; R.swingDir = -1; sfx.whoosh(); buzz([50, 30, 80]);
      sh.mode = "miss"; sh.from = traj(sh.t); sh.to = { X: sh.from.X + 0.8, Y: -0.5, Z: -2.4 }; sh.peak = 0.2; sh.t = 0;
      setTimeout(() => { shakeT = 1; sfx.thud(); }, 300);
      setTimeout(() => { panel.classList.remove("show"); point(false); }, 1500);
    }
  }

  function point(mine) {
    if (!alive) return;
    if (mine) { me++; $("#bd-me").textContent = me; showBanner("POINT!", "good"); sfx.good(); }
    else { op++; $("#bd-op").textContent = op; showBanner("상대 득점", "bad"); sfx.bad(); }
    const node = $(mine ? "#bd-me" : "#bd-op"); node.classList.remove("bump"); void node.offsetWidth; node.classList.add("bump");
    sh.mode = "idle";
    if (me >= WIN || op >= WIN) setTimeout(end, 900);
    else setTimeout(rally, 1100);
  }
  function showBanner(t, cls) { banner.textContent = t; banner.className = "bd-banner show " + cls; }

  function end() {
    if (!alive) return;
    const won = me >= WIN;
    if (won) { score += RULE.clear; sfx.win(); showBanner("승리", "good"); }
    else { sfx.lose(); showBanner("패배", "bad"); }
    $("#bd-score").textContent = score;
    alive = false;
    setTimeout(() => api.finish({ stage: "bad", score, correct, total: answered, timeMs: gnow() - t0, cleared: won, wrongs, log, extra: `${me} : ${op} ${won ? "승리" : "패배"}`, words: words.map((w) => w.w) }), 1300);
  }

  // ── 렌더 ──
  let last = gnow();
  function frame(now) {
    now = gnow();
    if (gclock.paused) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (phase === "ask") {
      const k = clamp(1 - (now - slowStart) / 1000 / limit, 0, 1);
      const bar = $("#bd-bar"); bar.style.transform = `scaleX(${k})`; bar.className = k < 0.3 ? "low" : k < 0.6 ? "mid" : "";
      sh.t = Math.min(0.74, sh.t + dt * 0.01);
      if (k <= 0) answer(-1, null);
    }
    if (sh.mode === "fly") { sh.t += dt / 1.05; if (sh.t >= 0.66) { sh.t = 0.66; slowmo(); } }
    else if (sh.mode === "back") sh.t = Math.min(1, sh.t + dt / 0.55);
    else if (sh.mode === "miss") sh.t = Math.min(1, sh.t + dt / 0.5);
    slowAmt = lerp(slowAmt, phase === "ask" ? 1 : 0, dt * 6);
    sh.spin += dt * (phase === "ask" ? 0.6 : 18);
    R.swing = Math.max(0, R.swing - dt * 2.6); R.whiff = Math.max(0, R.whiff - dt * 2);
    O.swing = Math.max(0, O.swing - dt * 2.5);
    if (O.lunge) O.lunge = Math.min(1, O.lunge + dt * 2.5);
    if (sh.mode === "idle") O.lunge = 0;
    O.x = Math.sin(now / 900) * 0.6;
    flash = Math.max(0, flash - dt * 3); shakeT = Math.max(0, shakeT - dt * 3);
    draw(G.c, G.w, G.h, now / 1000);
    if (alive || flash > 0) raf = requestAnimationFrame(frame);
  }

  function draw(c, w, h, T) {
    c.save();
    if (shakeT) c.translate(Math.sin(T * 90) * 8 * shakeT, Math.cos(T * 70) * 5 * shakeT);
    // 체육관
    const hor = h * 0.3;
    const wall = c.createLinearGradient(0, 0, 0, hor);
    wall.addColorStop(0, "#0d1530"); wall.addColorStop(1, "#1d2a55");
    c.fillStyle = wall; c.fillRect(-20, -20, w + 40, hor + 20);
    // 조명
    for (let i = 0; i < 5; i++) {
      const x = (w / 5) * (i + 0.5);
      const g = c.createRadialGradient(x, hor * 0.15, 0, x, hor * 0.15, w * 0.18);
      g.addColorStop(0, "rgba(255,250,220,.9)"); g.addColorStop(0.08, "rgba(255,250,220,.35)"); g.addColorStop(1, "rgba(255,250,220,0)");
      c.fillStyle = g; c.fillRect(x - w * 0.2, 0, w * 0.4, hor);
    }
    // 관중석 점
    c.fillStyle = "rgba(255,255,255,.08)";
    for (let i = 0; i < 90; i++) c.fillRect(((i * 37) % 100) / 100 * w, hor * 0.45 + ((i * 53) % 40) / 100 * hor, 3, 3);
    c.fillStyle = "#2b3a75"; c.fillRect(-20, hor * 0.86, w + 40, hor * 0.14);
    c.fillStyle = "#ffc93c"; c.font = `700 ${h * 0.022}px Fredoka, sans-serif`; c.textAlign = "center"; c.fillText("VOCA LEAGUE · POLYSEMY OPEN", w / 2, hor * 0.95);
    // 바닥
    const fl = c.createLinearGradient(0, hor, 0, h);
    fl.addColorStop(0, "#6b3f22"); fl.addColorStop(1, "#a8683a");
    c.fillStyle = fl; c.fillRect(-20, hor, w + 40, h - hor + 20);
    // 코트
    const quad = (pts, fill) => { c.beginPath(); pts.forEach(([X, Z], i) => { const p = P(X, 0, Z); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }); c.closePath(); c.fillStyle = fill; c.fill(); };
    quad([[-3.05, -1.5], [3.05, -1.5], [3.05, 13.4], [-3.05, 13.4]], "#1c7a4f");
    c.strokeStyle = "rgba(255,255,255,.92)"; c.lineWidth = 2;
    const line = (X1, Z1, X2, Z2) => { const a = P(X1, 0, Z1), b = P(X2, 0, Z2); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); };
    [-3.05, -2.59, 2.59, 3.05].forEach((x) => line(x, -1.5, x, 13.4));
    [13.4, 12.64, 8.68, 4.72, 0.76].forEach((z) => line(-3.05, z, 3.05, z));
    line(0, 8.68, 0, 13.4); line(0, -1.5, 0, 4.72);
    // 상대
    drawOpponent(c, T);
    // 네트
    const nl = P(-3.05, 1.55, 6.7), nr = P(3.05, 1.55, 6.7), bl = P(-3.05, 0.8, 6.7);
    c.fillStyle = "rgba(15,15,25,.45)"; c.fillRect(nl.x, nl.y, nr.x - nl.x, bl.y - nl.y);
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1;
    for (let x = nl.x; x < nr.x; x += 6) { c.beginPath(); c.moveTo(x, nl.y); c.lineTo(x, bl.y); c.stroke(); }
    for (let y = nl.y; y < bl.y; y += 6) { c.beginPath(); c.moveTo(nl.x, y); c.lineTo(nr.x, y); c.stroke(); }
    c.fillStyle = "#f4f4f4"; c.fillRect(nl.x, nl.y - 3, nr.x - nl.x, 5);
    const pb = P(-3.05, 0, 6.7), pb2 = P(3.05, 0, 6.7);
    c.fillStyle = "#ddd"; c.fillRect(nl.x - 3, nl.y - 3, 5, pb.y - nl.y + 3); c.fillRect(nr.x - 2, nr.y - 3, 5, pb2.y - nr.y + 3);
    // 셔틀콕 (네트 뒤 / 앞 순서는 단순화)
    if (sh.mode !== "idle") drawShuttle(c, T);
    // 슬로우모션 비네트
    if (slowAmt > 0.01) {
      const v = c.createRadialGradient(w / 2, h * 0.4, Math.min(w, h) * 0.2, w / 2, h * 0.4, Math.max(w, h) * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, `rgba(5,10,30,${0.75 * slowAmt})`);
      c.fillStyle = v; c.fillRect(0, 0, w, h);
      c.fillStyle = `rgba(80,140,255,${0.1 * slowAmt})`; c.fillRect(0, 0, w, h);
    }
    drawRacket(c, w, h, T);
    if (flash > 0) { c.fillStyle = `rgba(255,255,255,${flash * 0.5})`; c.fillRect(0, 0, w, h); }
    c.restore();
  }

  function drawOpponent(c, T) {
    const X = O.x + (O.lunge ? (sh.to && sh.to.X > 0 ? 1 : -1) * ease.out(O.lunge) * 1.2 : 0);
    const foot = P(X, 0, 11.2), head = P(X, 1.75, 11.2), s = foot.s;
    const bob = Math.sin(T * 6) * s * 0.02;
    c.save(); c.translate(0, bob);
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(foot.x, foot.y, s * 0.35, s * 0.08, 0, 0, 7); c.fill();
    // 다리
    c.strokeStyle = "#1b1f3b"; c.lineWidth = s * 0.13; c.lineCap = "round";
    c.beginPath(); c.moveTo(foot.x - s * 0.15, foot.y); c.lineTo(foot.x - s * 0.08, foot.y - s * 0.8); c.moveTo(foot.x + s * 0.15, foot.y); c.lineTo(foot.x + s * 0.08, foot.y - s * 0.8); c.stroke();
    // 몸
    c.fillStyle = "#e8404f"; c.beginPath(); c.roundRect(foot.x - s * 0.22, foot.y - s * 1.45, s * 0.44, s * 0.7, s * 0.12); c.fill();
    // 머리
    c.fillStyle = "#f1c7a3"; c.beginPath(); c.arc(head.x, head.y + s * 0.05, s * 0.15, 0, 7); c.fill();
    c.fillStyle = "#222"; c.beginPath(); c.arc(head.x, head.y, s * 0.15, Math.PI, 0); c.fill();
    // 팔+라켓
    const sw = O.swing ? Math.sin((1 - O.swing) * Math.PI) * 1.6 : 0;
    const ang = -2.2 + sw;
    const sx = foot.x + s * 0.2, sy = foot.y - s * 1.35;
    const hx = sx + Math.cos(ang) * s * 0.5, hy = sy + Math.sin(ang) * s * 0.5;
    c.strokeStyle = "#f1c7a3"; c.lineWidth = s * 0.08; c.beginPath(); c.moveTo(sx, sy); c.lineTo(hx, hy); c.stroke();
    c.strokeStyle = "#333"; c.lineWidth = s * 0.03; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(ang) * s * 0.35, hy + Math.sin(ang) * s * 0.35); c.stroke();
    c.strokeStyle = "#ffc93c"; c.lineWidth = s * 0.03; c.beginPath(); c.ellipse(hx + Math.cos(ang) * s * 0.5, hy + Math.sin(ang) * s * 0.5, s * 0.12, s * 0.16, ang + Math.PI / 2, 0, 7); c.stroke();
    c.restore();
  }

  function drawShuttle(c, T) {
    const p3 = traj(clamp(sh.t, 0, 1)), p = P(p3.X, p3.Y, p3.Z);
    const ahead = traj(clamp(sh.t + 0.02, 0, 1)), pa = P(ahead.X, ahead.Y, ahead.Z);
    let dx = pa.x - p.x, dy = pa.y - p.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const s = p.s * 0.2 * (1 + 0.35 * slowAmt);
    // 그림자
    const g = P(p3.X, 0, p3.Z); c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(g.x, g.y, s * 0.8, s * 0.25, 0, 0, 7); c.fill();
    // 속도선
    if (phase !== "ask" && sh.mode !== "idle") { c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = Math.max(1, s * 0.1); for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(p.x - dx * s * 2 + i * dy * s * 0.4, p.y - dy * s * 2 - i * dx * s * 0.4); c.lineTo(p.x - dx * s * 5 + i * dy * s * 0.4, p.y - dy * s * 5 - i * dx * s * 0.4); c.stroke(); } }
    // 슬로우모션 광채
    if (slowAmt > 0.05) { const gl = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 4); gl.addColorStop(0, `rgba(255,230,140,${0.55 * slowAmt})`); gl.addColorStop(1, "rgba(255,230,140,0)"); c.fillStyle = gl; c.beginPath(); c.arc(p.x, p.y, s * 4, 0, 7); c.fill(); }
    // 깃털 (진행 반대 방향)
    const bx = p.x - dx * s * 2.2, by = p.y - dy * s * 2.2;
    const nx = -dy, ny = dx;
    c.fillStyle = "rgba(250,250,255,.95)"; c.strokeStyle = "rgba(160,170,200,.9)"; c.lineWidth = Math.max(0.8, s * 0.06);
    c.beginPath(); c.moveTo(p.x + nx * s * 0.45, p.y + ny * s * 0.45); c.lineTo(bx + nx * s * 1.1, by + ny * s * 1.1); c.lineTo(bx - nx * s * 1.1, by - ny * s * 1.1); c.lineTo(p.x - nx * s * 0.45, p.y - ny * s * 0.45); c.closePath(); c.fill(); c.stroke();
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(p.x + nx * s * 0.2 * i, p.y + ny * s * 0.2 * i); c.lineTo(bx + nx * s * 0.5 * i + Math.sin(sh.spin + i) * s * 0.05, by + ny * s * 0.5 * i); c.stroke(); }
    // 코르크
    c.fillStyle = "#fff"; c.beginPath(); c.arc(p.x, p.y, s * 0.55, 0, 7); c.fill();
    c.fillStyle = "#e33"; c.beginPath(); c.arc(p.x, p.y, s * 0.55, 0, 7); c.lineWidth = s * 0.12; c.strokeStyle = "#e8404f"; c.stroke();
  }

  function drawRacket(c, w, h, T) {
    const k = R.swing ? Math.sin((1 - R.swing) * Math.PI) : 0;
    const base = { x: w * 0.82, y: h * 1.02 };
    const ang = -1.15 - (R.swingDir > 0 ? k * 1.0 : -k * 0.5) + Math.sin(T * 2) * 0.03;
    const len = h * 0.42;
    c.save(); c.translate(base.x - k * w * 0.25, base.y - k * h * 0.08); c.rotate(ang);
    // 손잡이
    c.fillStyle = "#222"; c.beginPath(); c.roundRect(-w * 0.025, -len * 0.38, w * 0.05, len * 0.38, 6); c.fill();
    c.strokeStyle = "#555"; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-w * 0.025, -len * 0.06 * i - 4); c.lineTo(w * 0.025, -len * 0.06 * i - 12); c.stroke(); }
    c.strokeStyle = "#c9ced9"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -len * 0.38); c.lineTo(0, -len * 0.62); c.stroke();
    const hr = len * 0.2;
    c.save(); c.translate(0, -len * 0.62 - hr * 1.25);
    c.beginPath(); c.ellipse(0, 0, hr * 0.8, hr * 1.25, 0, 0, 7);
    c.fillStyle = "rgba(255,255,255,.06)"; c.fill();
    c.save(); c.clip(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1;
    for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(i * hr * 0.1, -hr * 1.3); c.lineTo(i * hr * 0.1, hr * 1.3); c.stroke(); c.beginPath(); c.moveTo(-hr, i * hr * 0.15); c.lineTo(hr, i * hr * 0.15); c.stroke(); }
    c.restore();
    c.lineWidth = 7; c.strokeStyle = "#ffc93c"; c.beginPath(); c.ellipse(0, 0, hr * 0.8, hr * 1.25, 0, 0, 7); c.stroke();
    c.restore();
    c.restore();
    // 손
    c.fillStyle = "#f1c7a3"; c.beginPath(); c.ellipse(base.x - k * w * 0.25 + 6, base.y - k * h * 0.08 - h * 0.07, w * 0.07, h * 0.05, ang, 0, 7); c.fill();
  }

  raf = requestAnimationFrame(frame);
  setTimeout(rally, 700);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); };
}
