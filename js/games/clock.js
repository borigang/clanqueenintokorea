// 🟢 초급 · 시간을 맞추는 시계공 — 3D 스켈레톤 무브먼트
import { THREE, V3, makeRenderer, studioEnv, applyHDR, makeComposer, canvasTex, glowTex, gearGeometry, MAT, disposeScene, perfGuard, shadowSize } from "../gfx.js";
import { TENSE, TENSE_BOSS, POINTS } from "../data/tense.js";
import { el, $, shuffle, sfx, buzz, pop, shake, richSentence, RULE, clamp, ease, lerp } from "../util.js";

const TIERS = [
  { n: 5, lv: [1], sec: 26, name: "기본 시계" },
  { n: 5, lv: [2], sec: 25, name: "응용 시계" },
  { n: 4, lv: [3], sec: 24, name: "고난도 시계" },
  { n: 1, lv: [4], sec: 29, name: "보스 시계 (빈칸 2개)" },
];
const TOTAL = TIERS.reduce((a, t) => a + t.n, 0);
const FX_LABEL = { now: "지금 이 순간", perf: "과거에서 지금까지", past: "과거 한 시점", back2: "과거보다 더 과거", mirror: "현실과 반대 (가정)", ques: "과거에 대한 추측·후회", gear: "톱니가 거꾸로 (수동)" };
const PATTERNS = ["fountain", "ring", "spiral"];
const TAU = Math.PI * 2;

export function start(root, api) {
  root.innerHTML = "";
  const wrap = el("div", { class: "g-clock g3d" });
  const hud = el("div", { class: "hud" },
    el("button", { class: "hud-x", "aria-label": "그만하기", onclick: () => api.quit() }, "✕"),
    el("div", { class: "hud-mid" }, el("div", { class: "hud-title" }, "시계 ", el("b", { id: "ck-n" }, "1"), ` / ${TOTAL}`), el("div", { class: "dots", id: "ck-dots" })),
    el("div", { class: "hud-score" }, el("small", {}, "SCORE"), el("b", { id: "ck-score" }, "0")));
  const svgNS = "http://www.w3.org/2000/svg";
  const ring = document.createElementNS(svgNS, "svg"); ring.setAttribute("class", "ck-ring");
  ring.innerHTML = `<circle class="bg"/><circle class="fg"/><g class="badge"><circle r="17"/><text text-anchor="middle" dominant-baseline="central"></text></g>`;
  const stage = el("div", { class: "ck-stage" }, el("canvas", { id: "ck-cv" }), ring, el("div", { class: "ck-fxlabel", id: "ck-fxl" }), el("div", { class: "ck-frozen", id: "ck-frozen" }, "TIME STOPPED"));
  const card = el("div", { class: "ck-card" }, el("div", { class: "ck-tag", id: "ck-tag" }), el("div", { class: "ck-sent", id: "ck-sent" }));
  const opts = el("div", { class: "ck-opts", id: "ck-opts" });
  const fb = el("div", { class: "ck-fb hidden", id: "ck-fb" });
  wrap.append(hud, stage, card, opts, fb);
  root.append(wrap);
  for (let i = 0; i < TOTAL; i++) $("#ck-dots").append(el("i", { class: i >= 14 ? "boss" : "" }));

  // ── 3D ──
  const cv = $("#ck-cv", root);
  const renderer = makeRenderer(cv, { shadows: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0705");
  studioEnv(renderer, scene, 0.32);
  applyHDR(renderer, scene, "studio_small_09", 0.4);
  renderer.toneMappingExposure = 0.9;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const CAM = V3(0, 6.4, 4.3);
  camera.position.copy(CAM);
  const M = buildMovement(scene);
  const PP = makeComposer(renderer, scene, camera, { bloom: [0.3, 0.4, 0.92], lens: 1 });
  const U = PP.u;
  const perf = perfGuard(renderer, [PP.composer]);
  U.uVig.value = 0.25; U.uCA.value = 0.0025; U.uLensR.value = 0.405;

  let lensPx = 100;
  function resize() {
    const r = stage.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    PP.composer.setPixelRatio(renderer.getPixelRatio());
    PP.composer.setSize(r.width, r.height);
    camera.aspect = r.width / r.height;
    // 무브먼트(반지름 2.5)가 렌즈 안에 꽉 차도록 시야각 조정
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((2.55 / (U.uLensR.value * 2)) / CAM.length()));
    camera.updateProjectionMatrix();
    U.uAspect.value = r.width / r.height;
    lensPx = U.uLensR.value * r.height;
    const R = lensPx + r.height * 0.05 + 9;
    ring.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
    ring.querySelectorAll("circle.bg, circle.fg").forEach((c) => { c.setAttribute("cx", r.width / 2); c.setAttribute("cy", r.height / 2); c.setAttribute("r", R); });
    const fg = ring.querySelector("circle.fg"); fg.style.strokeDasharray = `${TAU * R}`; fg.dataset.len = TAU * R;
    ring.querySelector(".badge").setAttribute("transform", `translate(${r.width / 2 + R * 0.72},${r.height / 2 - R * 0.72})`);
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  // ── 상태 ──
  const used = new Set();
  const typeCnt = {};
  let solved = 0, score = 0, answered = 0, correct = 0, asked = 0, streak = 0, tierNo = -1, labT = 0;
  const wrongs = [];
  const t0 = performance.now();
  let q = null, qStart = 0, qSec = 26, phase = "idle", raf = 0, alive = true;
  const S = { ring: 0, sepia: 0, tintCol: "#b9a6ff", run: 1, dir: 1, speed: 1, hourA: -Math.PI / 2 + 0.9, minA: -Math.PI / 2 + 4.1, flip: 0, quest: 0, jam: 0, shake: 0, red: 0, flash: 0, flashCol: new THREE.Color(1, 0.85, 0.5), push: 0, clear: 0, tint: 0 };
  let anim = null;

  function tierNow() { let acc = 0; for (const t of TIERS) { acc += t.n; if (solved < acc) return t; } return TIERS[3]; }

  function nextQ() {
    if (!alive) return;
    if (solved >= TOTAL) return clearAll();
    if (asked >= 40) return end(false);
    const t = tierNow();
    const ti = TIERS.indexOf(t);
    if (ti !== tierNo) { tierNo = ti; M.mood(ti); }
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
    phase = "ask"; qStart = performance.now(); S.run = 0;
    $("#ck-frozen").classList.add("show");
    sfx.tock();
    card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
  }

  const btns = () => [...$("#ck-opts").querySelectorAll("button")];
  function choose(it, btn) {
    if (phase !== "ask") return;
    phase = "result"; answered++;
    $("#ck-frozen").classList.remove("show");
    const left = Math.max(0, qSec - (performance.now() - qStart) / 1000);
    btns().forEach((b) => (b.disabled = true));
    if (it.ok) {
      correct++; solved++; streak++;
      const gain = RULE.correct + Math.ceil(left) * RULE.perSec;
      score += gain; $("#ck-score").textContent = score;
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+" + gain, r.left + r.width / 2, r.top, "good");
      $("#ck-sent").innerHTML = richSentence(q.s, { blank: q.o[0].split(" / "), clue: q.k });
      sfx.tick(); setTimeout(sfx.tock, 140); sfx.good(); buzz(20);
      markDot(true);
      playFx(q.fx, { fast: left / qSec >= 0.7 });
      setTimeout(nextQ, 1700);
    } else wrong(btn, it.o, false);
  }

  function wrong(btn, chosen, timeout) {
    streak = 0;
    $("#ck-frozen").classList.remove("show");
    if (btn) btn.classList.add("no");
    btns().forEach((b) => { if (b.querySelector(".gt").textContent === q.o[0]) b.classList.add("ok"); });
    wrongs.push({ head: POINTS[q.p], q: q.s, a: q.o[0], mine: timeout ? "시간 초과" : chosen, e: q.e });
    sfx.clunk(); buzz([60, 40, 60]); S.jam = 1; S.shake = 1; S.red = 1;
    shake(wrap); markDot(false);
    $("#ck-sent").innerHTML = richSentence(q.s, { blank: q.o[0].split(" / "), clue: q.k });
    const f = $("#ck-fb"); f.innerHTML = "";
    f.append(
      el("div", { class: "fb-h" }, el("b", {}, timeout ? "시간 초과" : "톱니가 어긋났습니다"), el("span", {}, "정답 ", el("em", {}, q.o[0]))),
      el("p", { class: "fb-e" }, el("span", { class: "fb-k" }, "단서: " + q.k), " ", q.e),
      el("button", { class: "btn primary", onclick: () => { f.classList.add("hidden"); S.jam = 0; S.run = 1; nextQ(); } }, "다음 시계"));
    setTimeout(() => { if (!alive) return; $("#ck-opts").classList.add("hidden"); f.classList.remove("hidden"); }, 650);
  }

  function markDot(ok) {
    const d = $("#ck-dots").children;
    if (ok) d[solved - 1]?.classList.add("on");
    else { const x = d[solved]; if (x) { x.classList.remove("miss"); void x.offsetWidth; x.classList.add("miss"); } }
  }

  function playFx(fx, o = {}) {
    // 문구: 시제 의미 + 연속 정답·빠른 정답 표시
    const lab = $("#ck-fxl");
    let txt = FX_LABEL[fx] || "";
    if (o.fast) txt = "번개 수리 · " + txt;
    if (streak >= 3) txt = `${streak}연속 · ` + txt;
    lab.textContent = txt;
    lab.className = `ck-fxlabel show fx-${fx}` + (o.fast ? " fast" : "") + (streak >= 3 ? " combo" : "");
    clearTimeout(labT); labT = setTimeout(() => lab.classList.remove("show"), 1700);

    S.run = 1;
    const h0 = S.hourA, m0 = S.minA;
    let h1 = h0, m1 = m0;
    if (fx === "now") { h1 = h0 + (((-Math.PI / 2 - h0) % TAU) + TAU) % TAU; m1 = m0 + (((-Math.PI / 2 - m0) % TAU) + TAU) % TAU + TAU; }
    if (fx === "perf") { h1 = h0 + 0.5; m1 = m0 + TAU; }
    if (fx === "past") { h1 = h0 - 0.5; m1 = m0 - TAU; }
    if (fx === "back2") { h1 = h0 - 1; m1 = m0 - 2 * TAU; }
    if (fx === "gear") { h1 = h0 + 0.3; m1 = m0 + 2; S.dir = -1; }
    anim = { fx, t0: performance.now(), d: fx === "back2" ? 1500 : 1200, h0, m0, h1, m1 };
    S.flash = 0.8; S.push = 1;
    const purple = fx === "mirror" || fx === "ques";
    S.flashCol.set(purple ? "#b49cff" : fx === "gear" ? "#7fb6ff" : fx === "past" || fx === "back2" ? "#ffc58a" : "#ffd98a");
    if (purple) { S.tint = 1; S.tintCol = "#b9a6ff"; }

    // 시제마다 다른 움직임
    if (fx === "now") { S.ring = 1; M.wave("#ffd98a"); }                       // 정각 알람: 시계가 울리며 흔들림
    if (fx === "perf") M.ghost("#ffd98a");                                     // 과거→현재: 바늘이 금빛 잔상을 남기며 이어짐
    if (fx === "past" || fx === "back2") { M.ghost("#8fb8ff"); S.tint = 1; S.tintCol = "#e8b878"; S.sepia = 1; } // 과거로: 빛바랜 화면 + 푸른 잔상
    if (fx === "gear") M.burst("#7fb6ff", 36, { pattern: "ring", at: M.escPos });  // 수동: 톱니에서 불꽃

    // 입자 모양은 매번 무작위, 연속 정답일수록 많아짐
    const n = 36 + Math.min(streak, 8) * 8;
    M.burst(purple ? "#b49cff" : "#ffd98a", n, { pattern: PATTERNS[Math.floor(Math.random() * PATTERNS.length)] });

    if (o.fast) { M.wave("#cfe8ff", 1.3); S.flash = 1.1; S.flashCol.set("#cfe8ff"); setTimeout(() => M.burst("#ffffff", 24, { pattern: "spiral" }), 200); }
    if (streak >= 3) M.glow(Math.min(1, streak / 8));
    if (streak > 0 && streak % 5 === 0) { setTimeout(sfx.chime, 250); M.wave("#ffe9a8", 1.6); setTimeout(() => M.burst("#ffe9a8", 60, { pattern: "fountain" }), 300); }
  }

  function clearAll() {
    phase = "clear"; S.run = 1; S.speed = 6; S.clear = 1;
    sfx.chime(); buzz([30, 60, 30, 60, 120]);
    $("#ck-opts").classList.add("hidden");
    $("#ck-sent").innerHTML = '<div class="clear-msg">모든 시계가 <b>정각</b>을 울립니다</div>';
    $("#ck-tag").innerHTML = '<span class="pt">CLEAR</span>';
    score += RULE.clear; $("#ck-score").textContent = score;
    anim = { fx: "now", t0: performance.now(), d: 1400, h0: S.hourA, m0: S.minA, h1: S.hourA + (((-Math.PI / 2 - S.hourA) % TAU) + TAU) % TAU, m1: S.minA + (((-Math.PI / 2 - S.minA) % TAU) + TAU) % TAU + 2 * TAU };
    for (let i = 0; i < 4; i++) setTimeout(() => M.burst(i % 2 ? "#ffffff" : "#ffd98a", 70), i * 350);
    setTimeout(() => end(true), 2800);
  }

  function end(cleared) {
    if (!alive) return;
    alive = false;
    api.finish({ stage: "clock", score, correct, total: answered, timeMs: performance.now() - t0, cleared, wrongs, extra: `${solved}/${TOTAL} 시계 수리` });
  }

  // ── 루프 ──
  let last = performance.now(), T = 0, lastSec = -1;
  const look = V3(0, 0, 0.1);
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    let frac = 1;
    if (phase === "ask") {
      const e = (now - qStart) / 1000; frac = clamp(1 - e / qSec, 0, 1);
      const sLeft = Math.ceil(frac * qSec);
      if (sLeft !== lastSec) { lastSec = sLeft; if (sLeft <= 3 && sLeft > 0) sfx.warn(); }
      if (frac <= 0) { phase = "result"; answered++; btns().forEach((b) => (b.disabled = true)); wrong(null, "", true); }
    }
    // 타이머 링
    const fg = ring.querySelector("circle.fg");
    const len = +fg.dataset.len || 1;
    fg.style.strokeDashoffset = `${len * (1 - frac)}`;
    const col = frac > 0.5 ? "#3ddc97" : frac > 0.25 ? "#ffc93c" : "#ff5a5f";
    fg.style.stroke = col; ring.classList.toggle("on", phase === "ask");
    ring.querySelector(".badge text").textContent = Math.ceil(frac * qSec); ring.querySelector(".badge circle").style.stroke = col; ring.querySelector(".badge text").style.fill = col;

    // 바늘 애니메이션
    if (anim) {
      const k = clamp((now - anim.t0) / anim.d, 0, 1), e = ease.inOut(k);
      S.hourA = lerp(anim.h0, anim.h1, e); S.minA = lerp(anim.m0, anim.m1, e);
      S.flip = anim.fx === "mirror" ? e : 0;
      S.quest = anim.fx === "ques" ? Math.sin(k * Math.PI) : 0;
      if (k >= 1) { anim = null; S.flip = 0; S.quest = 0; S.dir = 1; }
    }
    S.shake = Math.max(0, S.shake - dt * 2.5); S.red = Math.max(0, S.red - dt * 1.2); S.flash = Math.max(0, S.flash - dt * 1.6);
    S.push = Math.max(0, S.push - dt * 0.9); S.tint = Math.max(0, S.tint - dt * 0.8);
    S.ring = Math.max(0, S.ring - dt * 0.9); S.sepia = Math.max(0, S.sepia - dt * 0.7);
    if (!S.clear) S.speed = lerp(S.speed, 1, dt * 2);
    const running = S.run && !S.jam;
    M.update(T, dt, { running, dir: S.dir * (anim ? 3 : 1) * S.speed, hourA: S.hourA, minA: S.minA, flip: S.flip, quest: S.quest, jam: S.jam, clear: S.clear, ring: S.ring });

    // 카메라: 정지 중에는 천천히 들어가고, 정답 때 살짝 밀고 들어감
    const frozen = phase === "ask" ? 1 : 0;
    const zoom = (frozen ? 0.06 * clamp((now - qStart) / 4000, 0, 1) : 0) + S.push * 0.08 - S.clear * 0.12;
    camera.position.set(Math.sin(T * 0.25) * 0.25, CAM.y * (1 - zoom), CAM.z * (1 - zoom) + Math.cos(T * 0.2) * 0.1);
    if (S.shake) camera.position.add(V3((Math.random() - 0.5) * 0.12 * S.shake, 0, (Math.random() - 0.5) * 0.12 * S.shake));
    camera.lookAt(look);

    // 화면 효과
    U.uTintAmt.value = lerp(U.uTintAmt.value, frozen ? 0.22 : S.tint * 0.25, dt * 6);
    U.uTint.value.set(S.tint > 0.05 ? S.tintCol : "#a8c8ff").multiplyScalar(1.15);
    U.uDesat.value = lerp(U.uDesat.value, frozen ? 0.15 : S.sepia * 0.45, dt * 6);
    U.uRed.value = S.red; U.uFlash.value = S.flash * 0.5; U.uFlashCol.value.copy(S.flashCol); U.uTime.value = T;
    PP.bloom.strength = 0.3 + S.flash * 0.5 + S.clear * 0.5;
    perf(dt);
    PP.composer.render();
    raf = requestAnimationFrame(frame);
  }

  resize();
  raf = requestAnimationFrame(frame);
  setTimeout(nextQ, 500);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); disposeScene(scene); PP.composer.dispose?.(); renderer.dispose(); };
}

// ────────────────────────── 무브먼트 모델 ──────────────────────────
function buildMovement(scene) {
  // 조명
  const key = new THREE.SpotLight("#ffe2b0", 34, 30, 0.55, 0.65, 1.6);
  key.position.set(-3.5, 8, 3.5); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.set(shadowSize(1024), shadowSize(1024)); key.shadow.bias = -0.0004; key.shadow.radius = 3;
  scene.add(key, key.target);
  const rim = new THREE.PointLight("#7fa8ff", 9, 12, 2); rim.position.set(3, 2.2, -3); scene.add(rim);
  const warm = new THREE.PointLight("#ffb86b", 4, 10, 2); warm.position.set(2.5, 1.5, 2.5); scene.add(warm);
  // 단계마다 조명 분위기: 아침 → 한낮 → 노을 → 밤(보스)
  const MOODS = [
    { key: "#ffe2b0", ki: 34, rim: "#7fa8ff", ri: 9, warm: "#ffb86b", wi: 4, bg: "#0a0705" },
    { key: "#fff4de", ki: 42, rim: "#9fd4ff", ri: 7, warm: "#ffe0a8", wi: 3, bg: "#0c0b09" },
    { key: "#ff9c5e", ki: 32, rim: "#ff5f8a", ri: 11, warm: "#ff7a3c", wi: 6, bg: "#140604" },
    { key: "#a9bcff", ki: 24, rim: "#7b5cff", ri: 15, warm: "#4a6bff", wi: 4, bg: "#04050e" },
  ];
  let mood = MOODS[0];
  const cTmp = new THREE.Color();
  scene.add(new THREE.AmbientLight("#40302a", 0.25));

  const root = new THREE.Group(); scene.add(root);

  // 베이스 플레이트 (제네바 스트라이프 + 페를라주)
  const plateTex = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = "#b9bcc4"; c.fillRect(0, 0, w, h);
    for (let i = -20; i < 40; i++) {
      const g = c.createLinearGradient(0, i * 40, 0, i * 40 + 40);
      g.addColorStop(0, "#d9dce3"); g.addColorStop(0.5, "#a7abb5"); g.addColorStop(1, "#d9dce3");
      c.save(); c.translate(w / 2, h / 2); c.rotate(-0.5); c.fillStyle = g; c.fillRect(-w, i * 40 - h / 2, w * 2, 40); c.restore();
    }
    c.globalAlpha = 0.18;
    for (let y = 30; y < h; y += 34) for (let x = 30 + ((y / 34) % 2) * 17; x < w; x += 34) {
      const g = c.createRadialGradient(x, y, 0, x, y, 20); g.addColorStop(0, "#fff"); g.addColorStop(0.6, "#777"); g.addColorStop(1, "rgba(0,0,0,0)");
      if (Math.hypot(x - w / 2, y - h / 2) < 140) { c.fillStyle = g; c.beginPath(); c.arc(x, y, 20, 0, TAU); c.fill(); }
    }
  });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.2, 128), [
    new THREE.MeshStandardMaterial({ color: "#8a8d96", metalness: 1, roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ map: plateTex, metalness: 1, roughness: 0.32 }),
    new THREE.MeshStandardMaterial({ color: "#6a6d75", metalness: 1, roughness: 0.4 }),
  ]);
  plate.position.y = -0.1; plate.receiveShadow = true; root.add(plate);
  // 케이스 링 (금장)
  const caseRing = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.16, 24, 160), MAT.gold());
  caseRing.rotation.x = Math.PI / 2; caseRing.position.y = 0.05; caseRing.castShadow = true; root.add(caseRing);

  // 톱니바퀴들 [x, z, 반지름, 이 수, 살, 재질, 속도, 높이, 날카로움]
  const gold = MAT.gold(), rose = MAT.rose(), steel = MAT.steel(), blued = MAT.blued(), ruby = MAT.ruby();
  const specs = [
    { x: 0, z: 0, r: 0.95, t: 64, sp: 5, m: gold, v: 0.25, y: 0.1 },
    { x: -1.3, z: 0.7, r: 1.0, t: 72, sp: 0, m: rose, v: -0.12, y: 0.06, barrel: true },
    { x: 1.25, z: 0.6, r: 0.62, t: 48, sp: 5, m: gold, v: -0.5, y: 0.2 },
    { x: 1.35, z: -0.75, r: 0.5, t: 40, sp: 4, m: gold, v: 0.9, y: 0.12 },
    { x: 0.35, z: -1.5, r: 0.4, t: 15, sp: 4, m: steel, v: -1.6, y: 0.22, sharp: true, escape: true },
    { x: -0.7, z: -0.95, r: 0.36, t: 28, sp: 3, m: rose, v: 1.2, y: 0.24 },
  ];
  const gears = specs.map((s) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(gearGeometry({ r: s.r, teeth: s.t, depth: 0.06, tooth: s.sharp ? 0.12 : Math.max(0.05, s.r * 0.07), hub: s.r * 0.22, spokes: s.sp, spokeW: s.r * 0.12, rim: s.r * 0.14, sharp: s.sharp }), s.m);
    mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    if (s.barrel) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(s.r * 0.86, s.r * 0.86, 0.05, 96), new THREE.MeshPhysicalMaterial({ color: "#e9a77f", metalness: 1, roughness: 0.18, clearcoat: 0.6 }));
      cap.position.y = 0.05; cap.castShadow = true; g.add(cap);
      const engr = canvasTex(512, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(90,40,20,.55)"; c.lineWidth = 2; for (let r2 = 30; r2 < 250; r2 += 7) { c.beginPath(); c.arc(w / 2, h / 2, r2, 0, TAU); c.stroke(); } c.fillStyle = "rgba(60,25,10,.8)"; c.font = "bold 46px Fredoka, sans-serif"; c.textAlign = "center"; c.fillText("VOCA LEAGUE", w / 2, h / 2 - 90); c.font = "bold 30px Fredoka, sans-serif"; c.fillText("CALIBRE  TENSE-7", w / 2, h / 2 + 120); });
      const top = new THREE.Mesh(new THREE.CircleGeometry(s.r * 0.86, 96), new THREE.MeshStandardMaterial({ map: engr, transparent: true, metalness: 0.6, roughness: 0.5 }));
      top.rotation.x = -Math.PI / 2; top.position.y = 0.077; g.add(top);
    }
    // 축 보석 + 나사
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.045, s.r * 0.08), 20, 12), ruby);
    jewel.scale.y = 0.45; jewel.position.y = 0.06; g.add(jewel);
    g.position.set(s.x, s.y, s.z);
    root.add(g);
    return { g, s, a: Math.random() * TAU };
  });

  // 밸런스 휠 + 헤어스프링 + 브리지
  const bal = new THREE.Group(); bal.position.set(-1.45, 0.34, -1.1); root.add(bal);
  const balRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 16, 80), gold); balRing.rotation.x = Math.PI / 2; balRing.castShadow = true; bal.add(balRing);
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.05), gold); sp.position.x = 0.25; const p = new THREE.Group(); p.rotation.y = (i / 3) * TAU; p.add(sp); bal.add(p); }
  for (let i = 0; i < 8; i++) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), MAT.gold()); const a = (i / 8) * TAU; sc.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56); sc.rotation.z = Math.PI / 2; sc.lookAt(0, 0, 0); bal.add(sc); }
  const spiral = [];
  for (let i = 0; i <= 400; i++) { const a = (i / 400) * TAU * 9, r = 0.06 + (i / 400) * 0.3; spiral.push(V3(Math.cos(a) * r, 0.05, Math.sin(a) * r)); }
  const hs = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 600, 0.005, 5), blued);
  const hsG = new THREE.Group(); hsG.position.copy(bal.position); hsG.add(hs); root.add(hsG);
  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(-0.15, -0.1); bridgeShape.lineTo(1.1, -0.18); bridgeShape.absarc(1.15, 0, 0.18, -Math.PI / 2, Math.PI / 2, false); bridgeShape.lineTo(-0.15, 0.1); bridgeShape.absarc(-0.15, 0, 0.1, Math.PI / 2, Math.PI * 1.5, false);
  const bridge = new THREE.Mesh(new THREE.ExtrudeGeometry(bridgeShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }), new THREE.MeshPhysicalMaterial({ color: "#c7cad2", metalness: 1, roughness: 0.2, clearcoat: 0.5 }));
  bridge.rotation.x = -Math.PI / 2; bridge.rotation.z = 2.5; bridge.position.set(-1.45, 0.47, -1.1); bridge.castShadow = true; root.add(bridge);
  const bj = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 12), ruby); bj.scale.y = 0.5; bj.position.set(-1.45, 0.56, -1.1); root.add(bj);
  // 파란 나사들
  const screw = (x, z, y = 0.02) => { const s = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24), blued); const slot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: "#081030" })); slot.position.y = 0.027; s.add(h, slot); s.position.set(x, y, z); s.rotation.y = Math.random() * 3; root.add(s); };
  [[2.1, 0.9], [1.9, -1.4], [-2.2, -0.2], [0.4, 2.1], [-0.9, 2.0], [2.15, 0.1], [-2.0, 1.2], [1.0, -2.1]].forEach(([x, z]) => screw(x, z));
  screw(-0.6, -1.15, 0.5);

  // 스켈레톤 다이얼(챕터 링) + 바늘
  const dialTex = canvasTex(1024, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = w / 2;
    const g = c.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); g.addColorStop(0, "#efe4c8"); g.addColorStop(1, "#cdbb92");
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 0.99, 0, TAU); c.arc(cx, cy, R * 0.825, 0, TAU, true); c.fill();
    c.strokeStyle = "#7a5a2a"; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, R * 0.96, 0, TAU); c.stroke(); c.beginPath(); c.arc(cx, cy, R * 0.835, 0, TAU); c.stroke();
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU - Math.PI / 2, big = i % 5 === 0; c.strokeStyle = "#1d150c"; c.lineWidth = big ? 6 : 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.94, cy + Math.sin(a) * R * 0.94); c.lineTo(cx + Math.cos(a) * R * (big ? 0.89 : 0.915), cy + Math.sin(a) * R * (big ? 0.89 : 0.915)); c.stroke(); }
    const rom = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    c.fillStyle = "#1d150c"; c.font = "600 50px 'Source Serif 4', Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
    rom.forEach((t, i) => { const a = (i / 12) * TAU - Math.PI / 2; c.save(); c.translate(cx + Math.cos(a) * R * 0.87, cy + Math.sin(a) * R * 0.87); c.rotate(a + Math.PI / 2); c.fillText(t, 0, 0); c.restore(); });
  });
  const dial = new THREE.Group(); dial.position.y = 0.62; root.add(dial);
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.98, 2.4, 128), new THREE.MeshPhysicalMaterial({ map: dialTex, transparent: true, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }));
  ringMesh.rotation.x = -Math.PI / 2; ringMesh.castShadow = true; ringMesh.receiveShadow = true; dial.add(ringMesh);
  const handMat = MAT.blued();
  const handShape = (len, w) => { const s = new THREE.Shape(); s.moveTo(-len * 0.18, 0); s.quadraticCurveTo(-len * 0.1, w * 0.6, 0, w * 0.5); s.lineTo(len * 0.7, w * 0.35); s.absarc(len * 0.74, 0, w * 0.6, Math.PI * 0.7, Math.PI * 2.3, true); s.lineTo(len, 0); s.lineTo(len * 0.8, -w * 0.3); s.lineTo(0, -w * 0.5); s.quadraticCurveTo(-len * 0.1, -w * 0.6, -len * 0.18, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); return g; };
  const hourH = new THREE.Group(), minH = new THREE.Group();
  const hm = new THREE.Mesh(handShape(1.25, 0.13), handMat); hm.castShadow = true; hourH.add(hm); hourH.position.y = 0.08;
  const mm = new THREE.Mesh(handShape(1.95, 0.1), handMat); mm.castShadow = true; minH.add(mm); minH.position.y = 0.14;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 24), MAT.gold()); cap.position.y = 0.2;
  const capJ = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10), ruby); capJ.scale.y = 0.5; capJ.position.y = 0.25;
  dial.add(hourH, minH, cap, capJ);

  // 물음표 홀로그램
  const qTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = "#c9b8ff"; c.shadowColor = "#8b6bff"; c.shadowBlur = 30; c.font = "bold 220px Fredoka, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("?", w / 2, h / 2 + 10); });
  const qSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  qSpr.scale.set(1.6, 1.6, 1); qSpr.position.y = 1.4; root.add(qSpr);

  // 떠다니는 먼지 / 반짝이 입자
  const DN = 160, dp = new Float32Array(DN * 3), dv = [];
  for (let i = 0; i < DN; i++) { const a = Math.random() * TAU, r = Math.random() * 2.4; dp.set([Math.cos(a) * r, 0.3 + Math.random() * 2, Math.sin(a) * r], i * 3); dv.push(Math.random() * 0.3 + 0.1); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.05, map: glowTex(), color: "#ffe7b0", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  root.add(new THREE.Points(dg, dustMat));
  const SN = 260, sp = new Float32Array(SN * 3), sc = new Float32Array(SN * 3), sv = [], life = new Float32Array(SN), base = [];
  for (let i = 0; i < SN; i++) { sv.push(V3(0, 0, 0)); base.push(new THREE.Color()); sp[i * 3 + 1] = -50; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.09, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; root.add(sparks);
  let si = 0;

  // 퍼지는 빛 고리
  const waves = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.7; m.visible = false; root.add(m); return { m, t: 1, k: 1 };
  });
  let wi = 0;
  // 분침 잔상
  const ghostMats = [], hist = [];
  const ghosts = [0, 1, 2, 3].map(() => {
    const gm = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    ghostMats.push(gm);
    const g = new THREE.Group(); g.add(new THREE.Mesh(mm.geometry, gm)); g.position.y = 0.13; dial.add(g); return g;
  });
  let ghostAmt = 0, glowAmt = 0;
  // 연속 정답 때 케이스 링이 빛남
  caseRing.material.emissive = new THREE.Color("#ffb347"); caseRing.material.emissiveIntensity = 0;

  let escStep = 0;
  const ORIGIN = V3(0, 0.9, 0);
  return {
    escPos: V3(0.35, 0.45, -1.5),
    burst(color, n, o = {}) {
      const at = o.at || ORIGIN, pat = o.pattern || "fountain";
      for (let k = 0; k < n; k++) {
        const i = si = (si + 1) % SN, a = Math.random() * TAU;
        if (pat === "ring") {        // 바닥을 따라 둥글게 퍼짐
          sp.set([at.x + Math.cos(a) * 0.15, at.y, at.z + Math.sin(a) * 0.15], i * 3);
          const v = 2.6 + Math.random() * 1.2; sv[i].set(Math.cos(a) * v, 0.8 + Math.random() * 0.6, Math.sin(a) * v);
        } else if (pat === "spiral") { // 나선으로 감기며 올라감
          const r = 0.4 + Math.random() * 1.4;
          sp.set([at.x + Math.cos(a) * r, at.y - 0.2, at.z + Math.sin(a) * r], i * 3);
          sv[i].set(-Math.sin(a) * 2.4, 3 + Math.random() * 2, Math.cos(a) * 2.4);
        } else {                       // 분수처럼 솟음
          sp.set([at.x + Math.cos(a) * 0.2, at.y, at.z + Math.sin(a) * 0.2], i * 3);
          sv[i].set(Math.cos(a) * (1 + Math.random() * 2.5), 1 + Math.random() * 2.5, Math.sin(a) * (1 + Math.random() * 2.5));
        }
        base[i].set(color); life[i] = 0.8 + Math.random() * 0.6;
      }
    },
    wave(color, k = 1) { const w = waves[wi = (wi + 1) % waves.length]; w.m.material.color.set(color); w.t = 0; w.k = k; w.m.visible = true; },
    ghost(color) { ghostMats.forEach((m) => m.color.set(color)); ghostAmt = 1; },
    glow(k) { glowAmt = Math.max(glowAmt, k); },
    mood(i) { mood = MOODS[Math.min(i, MOODS.length - 1)]; },
    update(T, dt, st) {
      // 조명 분위기 천천히 바뀜
      const mk = Math.min(1, dt * 1.5);
      key.color.lerp(cTmp.set(mood.key), mk); key.intensity = lerp(key.intensity, mood.ki, mk);
      rim.color.lerp(cTmp.set(mood.rim), mk); rim.intensity = lerp(rim.intensity, mood.ri, mk);
      warm.color.lerp(cTmp.set(mood.warm), mk); warm.intensity = lerp(warm.intensity, mood.wi, mk);
      scene.background.lerp(cTmp.set(mood.bg), mk);
      // 알람처럼 흔들림
      root.rotation.z = Math.sin(T * 55) * 0.018 * st.ring; root.rotation.x = Math.cos(T * 47) * 0.012 * st.ring;
      root.position.y = Math.abs(Math.sin(T * 26)) * 0.05 * st.ring;
      waves.forEach((w) => {
        if (!w.m.visible) return;
        w.t += dt / 0.9; const s = 1.2 + w.t * 3.2 * w.k;
        w.m.scale.set(s, s, 1); w.m.material.opacity = Math.max(0, 1 - w.t) * 0.85;
        if (w.t >= 1) w.m.visible = false;
      });
      hist.push(st.minA); if (hist.length > 40) hist.shift();
      ghostAmt = Math.max(0, ghostAmt - dt * 0.6);
      ghosts.forEach((g, i) => { const h = hist[Math.max(0, hist.length - 1 - (i + 1) * 4)]; g.rotation.y = -h; ghostMats[i].opacity = ghostAmt * (0.55 - i * 0.12); g.visible = ghostAmt > 0.01; });
      glowAmt = Math.max(0, glowAmt - dt * 0.35);
      caseRing.material.emissiveIntensity = glowAmt * (0.6 + Math.sin(T * 8) * 0.25) + st.clear * 0.4;
      const run = st.running ? 1 : 0;
      // 이스케이프 휠은 '째깍' 단위로 끊어서 회전
      gears.forEach(({ g, s }, i) => {
        if (s.escape) { if (run) { escStep += dt * 6 * Math.abs(st.dir); } const k = Math.floor(escStep), f = escStep - k; g.rotation.y = -(k + ease.out(Math.min(1, f * 4))) * (TAU / s.t) * Math.sign(st.dir || 1); }
        else g.rotation.y += run * dt * s.v * st.dir;
        if (st.jam) g.rotation.y += Math.sin(T * 80 + i) * 0.004;
      });
      bal.rotation.y = run ? Math.sin(T * 9) * 2.4 : bal.rotation.y;
      hs.scale.setScalar(run ? 1 + Math.sin(T * 9) * 0.06 : hs.scale.x);
      hourH.rotation.y = -st.hourA; minH.rotation.y = -st.minA;
      dial.rotation.x = st.flip * TAU;
      dial.position.y = 0.62 + Math.sin(st.flip * Math.PI) * 0.6;
      ringMesh.material.emissive = ringMesh.material.emissive || new THREE.Color();
      ringMesh.material.emissive.set(st.clear ? "#ffcf70" : st.flip > 0 ? "#6b4dff" : "#000");
      ringMesh.material.emissiveIntensity = st.clear ? 0.35 : st.flip > 0 ? Math.sin(st.flip * Math.PI) * 0.4 : 0;
      qSpr.material.opacity = st.quest; qSpr.position.y = 1.2 + st.quest * 0.5; qSpr.material.rotation = Math.sin(T * 3) * 0.1;
      for (let i = 0; i < DN; i++) { if (run) { dp[i * 3 + 1] += dv[i] * dt * 0.25; if (dp[i * 3 + 1] > 2.4) dp[i * 3 + 1] = 0.3; } }
      dg.attributes.position.needsUpdate = true;
      dustMat.size = run ? 0.045 : 0.06 + Math.sin(T * 4) * 0.006;
      for (let i = 0; i < SN; i++) {
        if (life[i] <= 0) { sp[i * 3 + 1] = -50; continue; }
        life[i] -= dt; sv[i].y -= 4 * dt;
        sp[i * 3] += sv[i].x * dt; sp[i * 3 + 1] += sv[i].y * dt; sp[i * 3 + 2] += sv[i].z * dt;
        const a = clamp(life[i] * 1.5, 0, 1); sc[i * 3] = base[i].r * a; sc[i * 3 + 1] = base[i].g * a; sc[i * 3 + 2] = base[i].b * a;
      }
      sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
    },
  };
}

function gearSVG() {
  let d = "";
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, s = Math.PI / 10; const p = (r, b) => `${(12 + Math.cos(b) * r).toFixed(2)},${(12 + Math.sin(b) * r).toFixed(2)}`; d += `${i ? "L" : "M"}${p(8.6, a)}L${p(11, a + s * 0.3)}L${p(11, a + s * 0.9)}L${p(8.6, a + s * 1.2)}`; }
  return `<svg viewBox="0 0 24 24"><path d="${d}Z" fill="currentColor"/><circle cx="12" cy="12" r="3.2" fill="var(--gear-hole)"/></svg>`;
}
