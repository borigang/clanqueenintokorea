// 🟡 중급 · 다의어 배드민턴 — 3D (Three.js)
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { pickDeck } from "../data/poly.js";
import { ASSET, applyHDR, msaaTarget, makeRenderer, perfGuard, isLow, shadowSize } from "../gfx.js";
import { el, $, shuffle, sfx, buzz, pop, richSentence, RULE, clamp, lerp, ease, gnow, gclock, qid } from "../util.js";

const WIN = 7;
const NET_Z = 6.7, NET_TOP = 1.55; // 네트 위치와 꼭대기 높이 (실제 1.524m)
const HALL_ROT = 0;
const HUMAN = "Xbot";
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function start(root, api) {
  root.innerHTML = "";
  const { words, deck } = pickDeck(13); // 한 판에 서로 다른 다의어 13개, 단어마다 한 문제
  let di = 0;

  // ── DOM (HUD · 문제 패널) ──
  const wrap = el("div", { class: "g-bad g3d" });
  const cv = el("canvas", { id: "bd-cv" });
  const hud = el("div", { class: "hud bd-hud" },
    el("button", { class: "hud-x", "aria-label": "그만하기", onclick: () => api.quit() }, "✕"),
    el("div", { class: "bd-board" },
      el("div", { class: "side me" }, el("small", {}, "나"), el("b", { id: "bd-me" }, "0")),
      el("div", { class: "vs" }, "7점 선승"),
      el("div", { class: "side op" }, el("b", { id: "bd-op" }, "0"), el("small", {}, "상대"))),
    el("div", { class: "hud-score" }, el("small", {}, "SCORE"), el("b", { id: "bd-score" }, "0")));
  const banner = el("div", { class: "bd-banner", id: "bd-banner" });
  const shotEl = el("div", { class: "bd-shot", id: "bd-shot" });
  const speedEl = el("div", { class: "bd-speed" });
  const slowTag = el("div", { class: "bd-slowtag", id: "bd-slowtag" }, el("i"), "SLOW MOTION");
  const panel = el("div", { class: "bd-panel", id: "bd-panel" },
    el("div", { class: "bd-timer" }, el("i", { id: "bd-bar" })),
    el("div", { class: "bd-sent", id: "bd-sent" }),
    el("div", { class: "bd-q", id: "bd-q" }),
    el("div", { class: "bd-opts", id: "bd-opts" }));
  wrap.append(cv, speedEl, hud, slowTag, banner, shotEl, panel);
  root.append(wrap);

  // ── 렌더러 ──
  const renderer = makeRenderer(cv, { shadows: true });
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#2a2620");
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  applyHDR(renderer, scene, "school_hall", 0.6, HALL_ROT);

  const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120);
  const CAM_BASE = V3(0.2, 1.78, -0.6);
  camera.position.copy(CAM_BASE);
  scene.add(camera);

  const W = buildWorld(scene, renderer);
  const opp = makePlayer("#e8404f", "#1b1f3b");
  opp.root.position.set(0, 0, 11.4);
  opp.root.rotation.y = Math.PI;
  scene.add(opp.root);
  // 실사 인물 모델 (로딩되면 도형 선수 대신 표시, 같은 모션 데이터로 뼈대를 구동)
  let human = null;
  opp.body.visible = false;
  const showDriver = setTimeout(() => { if (!human) opp.body.visible = true; }, 7000);
  loadHuman().then((h) => { if (!alive) return; clearTimeout(showDriver); human = rigHuman(h, opp); }).catch((e) => { console.warn("human", e); opp.body.visible = true; });

  // 1인칭 팔 + 라켓: 어깨(fp)에서 팔뚝이 앞으로 뻗고, 손목(wrist)에 라켓을 쥔다.
  // 스윙은 어깨 회전(pitch·yaw·roll)과 손목 꺾임으로 만든다.
  const fp = new THREE.Group(); fp.rotation.order = "YXZ";
  const skin = new THREE.MeshStandardMaterial({ color: "#d9a682", roughness: 0.6 });
  const armGeo = new THREE.CylinderGeometry(0.03, 0.044, ARM, 16); armGeo.rotateX(-Math.PI / 2); armGeo.translate(0, 0, -ARM / 2);
  const forearm = new THREE.Mesh(armGeo, skin);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 10), skin);
  const wrist = new THREE.Group(); wrist.position.z = -ARM; wrist.rotation.order = "XZY";
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#ffc93c", roughness: 0.7 }));
  band.position.z = -ARM + 0.05;
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 12), skin); fist.scale.set(1, 1.3, 1.1); fist.position.set(0, 0.03, -0.01);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.035, 4, 8), skin); thumb.position.set(-0.03, 0.05, -0.03); thumb.rotation.z = 0.5;
  const myRacket = makeRacket("#ffc93c"); myRacket.position.y = -0.04;
  wrist.add(myRacket, fist, thumb);
  fp.add(forearm, elbow, band, wrist);
  camera.add(fp);
  const fpCur = clonePose(FP_IDLE);
  const applyFP = (P) => {
    fp.position.set(FP_ANCHOR.x, FP_ANCHOR.y, FP_ANCHOR.z - P.r.z);
    fp.rotation.set(P.p.x, P.p.y, P.p.z);
    wrist.rotation.set(P.r.x, 0, P.r.y);
  };

  // 셔틀콕
  const shuttle = makeShuttle();
  scene.add(shuttle);
  shuttle.visible = false;
  const fx = makeFX(scene);
  const mySwoosh = makeSwoosh(scene, "#fff2c4", 0.22, 7), opSwoosh = makeSwoosh(scene, "#ffd0d4", 0.7);
  const wA = new THREE.Vector3(), wB = new THREE.Vector3();
  // 후처리
  const composer = new EffectComposer(renderer, msaaTarget());
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.18, 0.4, 0.97);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  const perf = perfGuard(renderer, [composer]);

  function resize() {
    const r = wrap.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(r.width, r.height);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    grade.uniforms.uAspect.value = r.width / r.height;
  }
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

  // ── 게임 상태 ──
  let me = 0, op = 0, score = 0, answered = 0, correct = 0, alive = true, raf = 0, streak = 0, rallies = 0;
  const wrongs = [], log = [];
  const t0 = gnow();
  const sh = { t: 0, mode: "idle", from: null, to: null, peak: 2, dur: 1, fz: 0.7, landed: true };
  let slowStart = 0, limit = 23, q = null, phase = "idle", inc = OPP.clear;
  let slowAmt = 0, flash = 0, red = 0, shakeT = 0, timeScale = 1, fovKick = 0;
  let myMot = null, ready = 0, myPrep = "high";
  let autoLeft = 0, stopT = 0, finish = 0;
  const O = { x: 0, tx: 0, z: 11.4, tz: 11.4, mot: null, react: null, cheer: 0, sad: 0, hop: 0, pose: { ...IDLE }, px: 0 };
  let crowdCheer = 0, confetti = false;
  const lookCur = V3(0, 0.85, 9), lookGoal = V3(0, 0.85, 9);
  const camOff = V3(0, 0, 0), camStep = V3(0, 0, 0);
  let camJump = 0, camRoll = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms); timers.add(id); };

  const traj = (t) => {
    const a = sh.from, b = sh.to;
    return V3(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + sh.peak * 4 * t * (1 - t), lerp(a.z, b.z, t));
  };
  // 셔틀콕이 네트 꼭대기보다 낮게 지나가면 궤적을 그만큼 높인다 (네트를 뚫고 지나가지 않게)
  const clearNet = (min = NET_TOP + 0.15) => {
    const a = sh.from, b = sh.to;
    if ((a.z - NET_Z) * (b.z - NET_Z) >= 0) return;
    const t = (NET_Z - a.z) / (b.z - a.z), y = lerp(a.y, b.y, t) + sh.peak * 4 * t * (1 - t);
    if (y < min) sh.peak += (min - y) / (4 * t * (1 - t));
  };
  const speedFx = () => { speedEl.className = "bd-speed"; void speedEl.offsetWidth; speedEl.className = "bd-speed show"; };
  const oppTip = () => (human ? human.tip : opp.tip).getWorldPosition(V3());
  const shotTag = (text, cls) => { shotEl.textContent = text; shotEl.className = "bd-shot"; void shotEl.offsetWidth; shotEl.className = "bd-shot show " + cls; };

  // ── 상대가 친다 ──
  function rally() {
    if (!alive) return;
    if (me >= WIN || op >= WIN) return end();
    if (di >= deck.length) di = 0;
    q = deck[di++];
    banner.className = "bd-banner";
    const type = rallies++ === 0 ? "serve" : pickW([["clear", 4], ["smash", 3], ["drop", 3], ["serve", 1]]);
    inc = OPP[type];
    O.react = null; O.tz = 11.4; O.tx = (Math.random() - 0.5) * 2.2; O.cheer = 0; O.sad = 0;
    camStep.set(0, 0, 0); ready = 0;
    shuttle.visible = false; sh.mode = "idle"; fx.trailReset();
    // 문제 전에 빠르게 주고받는 자동 랠리 (0~3번)
    autoLeft = rallies === 1 ? 1 : +pickW([["0", 2], ["1", 4], ["2", 3], ["3", 1]]);
    phase = autoLeft ? "auto" : "idle";
    const first = !autoLeft ? inc : rallies === 1 ? OPP.serve : OPP[pickW([["clear", 4], ["smash", 2], ["drop", 2]])];
    later(() => { O.mot = { keys: first.keys, dur: first.dur, hit: first.hit, u: 0, fired: false, onHit: autoLeft ? () => autoIncoming(first) : launchIncoming }; }, 420);
  }

  // 상대 → 나 (자동 랠리): 내 라켓 앞 지점으로 날아오고, 맞춰서 자동으로 받아친다
  function autoIncoming(st) {
    const tip = oppTip();
    sfx.hit(); sfx.whoosh(); fx.burst(tip, 8, ["#ffffff", "#ffe6a0"], 1.4);
    const kind = st === OPP.drop ? "net" : st === OPP.smash ? "flat" : "high";
    const tx = clamp((Math.random() - 0.5) * 2.2, -1.1, 1.1);
    const S = { net: { y: -0.3, dz: 2.6, dy: -0.22, peak: 0.8, dur: 1.0 }, flat: { y: -0.35, dz: 0, dy: -0.15, peak: 0.05, dur: 0.6 }, high: { y: 0.25, dz: -0.2, dy: 0, peak: 2.5, dur: 1.25 } }[kind];
    camStep.set(clamp(tx - CAM_BASE.x - 0.3, -0.9, 0.9), S.dy, S.dz);
    const to = V3(CAM_BASE.x + camStep.x + 0.32, CAM_BASE.y + S.dy + S.y, CAM_BASE.z + camStep.z + 0.95);
    sh.from = tip; sh.to = to; sh.peak = S.peak; sh.dur = S.dur; sh.t = 0; sh.mode = "afly"; sh.landed = false; sh.swung = false; sh.win = false;
    clearNet();
    sh.reply = MY[pickW(kind === "net" ? [["lift", 3], ["net", 1]] : kind === "flat" ? [["drive", 3], ["drop", 1]] : [["clear", 3], ["smash", 3], ["drop", 2]])];
    myPrep = kind; shuttle.visible = true; fx.trailReset(tip);
    if (st === OPP.smash) { stopT = 0.05; shakeT = 0.3; speedFx(); }
  }

  // 나 → 상대 (자동 랠리): 상대가 낙하지점으로 달려가 맞춰 친다
  function autoOut(def) {
    const here = shuttle.position.clone(), pw = def.power;
    (pw >= 1 ? sfx.smash : sfx.hit)(); buzz(pw >= 1 ? 25 : 10);
    stopT = 0.03 + pw * 0.035; shakeT = 0.12 + pw * 0.3; flash = 0.05 + pw * 0.08; fovKick = pw * 3;
    fx.burst(here, Math.round(8 + pw * 16), ["#ffffff", "#fff2c4"], 1.5 + pw * 2);
    if (pw >= 1) speedFx();
    autoLeft--;
    const deep = def === MY.clear || def === MY.lift, front = def === MY.drop || def === MY.net;
    const low = front;
    let st = autoLeft > 0 ? OPP[low ? "serve" : pickW([["clear", 4], ["smash", 2], ["drop", 2]])] : inc;
    if (low && autoLeft <= 0) { st = OPP.serve; inc = OPP.serve; }
    if (!low && st === OPP.serve) st = OPP.clear;
    if (autoLeft <= 0 && inc === OPP.serve && !low) inc = OPP.clear;
    const tz = deep ? 12.8 : front ? 8.6 : 11.2, tx = clamp((Math.random() - 0.5) * 4, -2.3, 2.3);
    const cy = low ? 0.95 : st === OPP.smash ? 2.95 : 2.5;
    sh.from = here; sh.to = V3(tx, cy, tz - 0.3);
    sh.peak = deep ? 2.8 : front ? 0.75 : def === MY.smash ? 0.05 : 0.35;
    sh.dur = deep ? 1.35 : front ? 1.0 : def === MY.smash ? 0.62 : 0.78;
    sh.t = 0; sh.mode = "ofly"; sh.landed = false; sh.next = st; sh.ostarted = false; sh.win = false;
    clearNet();
    O.tx = tx - 0.3; O.tz = tz; O.hop = 1;
    later(() => camStep.set(0, 0, 0), 250);
  }

  function launchIncoming() {
    const tip = oppTip();
    sfx.hit(); sfx.whoosh();
    fx.burst(tip, 10, ["#ffffff", "#ffe6a0"], 1.6);
    const S = inc.sh;
    const tx = (Math.random() - 0.5) * 1.4 + 0.2;
    sh.from = tip; sh.to = V3(S.z > 2 ? tx * 0.6 : tx, S.y, S.z);
    sh.peak = S.peak; sh.t = 0; sh.dur = S.dur; sh.fz = S.fz; sh.mode = "fly"; sh.landed = false;
    clearNet();
    shuttle.visible = true; fx.trailReset(sh.from);
    const meet = traj(S.fz + 0.08);
    camStep.set(clamp(meet.x - CAM_BASE.x, -0.7, 0.7) * 0.55, inc.cam.dy, inc.cam.dz);
    phase = "incoming"; myPrep = inc.prep;
    if (inc.tag) shotTag(inc.tag, "opp");
    if (inc === OPP.smash) { stopT = 0.06; shakeT = 0.35; speedFx(); }
  }

  function slowmo() {
    sh.mode = "slow"; phase = "ask"; slowStart = gnow();
    limit = Math.max(20, 23 - me * 0.5);
    sfx.slow(); buzz(15);
    $("#bd-sent").innerHTML = richSentence(q.s);
    $("#bd-q").innerHTML = `여기서 <b>${q.w.w}</b>의 뜻은?`;
    const box = $("#bd-opts"); box.innerHTML = "";
    shuffle(q.w.m.map((m, i) => ({ m, i }))).forEach((o, k) =>
      box.append(el("button", { class: "mbtn", style: { animationDelay: 120 + k * 70 + "ms" }, onclick: (e) => answer(o.i, e.currentTarget) }, o.m)));
    panel.classList.add("show"); slowTag.classList.add("show");
  }

  // ── 내가 친다 ──
  function startMy(def) {
    myMot = { def, u: 0, fired: false, keys: [[0, clonePose(fpCur)], ...def.keys.slice(1)] };
  }

  function answer(i, btn) {
    if (phase !== "ask") return;
    phase = "resolve"; answered++;
    slowTag.classList.remove("show");
    const left = Math.max(0, limit - (gnow() - slowStart) / 1000);
    const btns = [...$("#bd-opts").children];
    btns.forEach((b) => (b.disabled = true));
    const okBtn = btns.find((b) => b.textContent === q.w.m[q.mi]);
    if (i === q.mi) {
      correct++; streak++; log.push({ id: qid(q.s), ok: 1 });
      const gain = RULE.correct + Math.ceil(left) * RULE.perSec;
      score += gain; $("#bd-score").textContent = score;
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+" + gain, r.left + r.width / 2, r.top, "good");
      later(() => panel.classList.remove("show"), 380);
      const kind = streak >= 3 && inc.prep === "high" && Math.random() < 0.7 ? "jump" : pickW(inc.replies);
      startMy(MY[kind]);
    } else {
      streak = 0;
      if (btn) btn.classList.add("no");
      okBtn?.classList.add("ok");
      wrongs.push({ head: q.w.w, q: q.s, a: q.w.m[q.mi], mine: btn ? q.w.m[i] : "시간 초과", e: `${q.w.w}: ${q.w.m.join(" / ")}` }); log.push({ id: qid(q.s), ok: 0 });
      sfx.whoosh(); buzz([50, 30, 80]);
      const here = shuttle.position.clone();
      sh.from = here; sh.t = 0; sh.dur = 0.5; sh.mode = "miss"; sh.landed = false;
      if (inc === OPP.drop) { sh.to = V3(here.x + 0.25, 0.03, Math.max(here.z - 1.2, camera.position.z + 1.2)); sh.peak = 0.05; }
      else { sh.to = V3(here.x + 0.55, 0.03, -1.4); sh.peak = 0.15; }
      later(() => { startMy(MY.whiff); camStep.y -= 0.18; camStep.z += inc === OPP.drop ? 0.4 : -0.2; camRoll = 0.07; }, 140);
      later(() => { panel.classList.remove("show"); point(false); }, 1600);
    }
  }

  function impact(def) {
    if (def.auto) return autoOut(def.base);
    const here = shuttle.position.clone();
    const pw = def.power;
    stopT = 0.05 + pw * 0.05; if (pw >= 1) speedFx();
    (pw >= 1 ? sfx.smash : sfx.hit)(); if (pw >= 1.5) later(sfx.smash, 40);
    buzz(pw >= 1 ? 40 : 18);
    flash = 0.15 + pw * 0.22; shakeT = 0.2 + pw * 0.45; fovKick = pw * 5;
    fx.burst(here, Math.round(14 + pw * 34), pw >= 1 ? ["#fff6c8", "#ffc93c", "#ffffff"] : ["#ffffff", "#cfe7ff"], 2 + pw * 3);
    const o = def.out, side = Math.random() < 0.5 ? -1 : 1;
    sh.from = here; sh.to = V3(side * o.dx, 0.03, o.z); sh.peak = o.peak; sh.t = 0; sh.dur = o.dur; sh.mode = "back"; sh.landed = false; sh.win = pw >= 0.9; sh.landAt = 0;
    clearNet();
    shotTag(def.label, def.cls);
    crowdCheer = Math.max(crowdCheer, 0.6 + pw * 0.4);
    // 상대 반응
    O.mot = null;
    const R = REACT[def.react];
    O.react = { keys: R.keys, dur: R.dur * (def.react === "back" ? o.dur / 1.45 : 1), u: 0, dir: side };
    if (def.react === "dive") O.tx = clamp(side * o.dx * 0.85, -2.6, 2.6);
    else if (def.react === "back") { O.tx = side * o.dx * 0.6; O.tz = 13.1; }
    else if (def.react === "fwd") { O.tx = side * o.dx * 0.8; O.tz = 8.9; }
    later(() => point(true), o.dur * 1000 * (sh.win ? 1.9 : 1) + 380);
  }

  function point(mine) {
    if (!alive) return;
    if (mine) { me++; $("#bd-me").textContent = me; showBanner("POINT!", "good"); sfx.good(); crowdCheer = 1.6; O.sad = 1; }
    else { op++; $("#bd-op").textContent = op; showBanner("상대 득점", "bad"); sfx.bad(); O.cheer = 1; O.react = null; }
    const node = $(mine ? "#bd-me" : "#bd-op"); node.classList.remove("bump"); void node.offsetWidth; node.classList.add("bump");
    camStep.set(0, 0, 0);
    later(() => { if (sh.mode !== "fly") { shuttle.visible = false; sh.mode = "idle"; fx.trailReset(); } }, 700);
    if (me >= WIN || op >= WIN) later(end, 900);
    else later(rally, 1300);
  }
  function showBanner(t, cls) { banner.textContent = t; banner.className = "bd-banner show " + cls; }

  let ended = false;
  function end() {
    if (ended) return; ended = true;
    const won = me >= WIN;
    if (won) { score += RULE.clear; sfx.win(); showBanner("승리", "good"); crowdCheer = 4; confetti = true; }
    else { sfx.lose(); showBanner("패배", "bad"); O.cheer = 2; }
    $("#bd-score").textContent = score;
    setTimeout(() => { alive = false; api.finish({ stage: "bad", score, correct, total: answered, timeMs: gnow() - t0, cleared: won, wrongs, log, extra: `${me} : ${op} ${won ? "승리" : "패배"}`, words: words.map((w) => w.w) }); }, 1900);
  }

  // ── 루프 ──
  let last = gnow(), T = 0;
  const tmpV = new THREE.Vector3();
  function frame(now) {
    now = gnow();
    if (gclock.paused) { raf = requestAnimationFrame(frame); return; }
    if (!alive) return;
    const raw = Math.min(0.05, (now - last) / 1000); last = now;
    // 히트스톱(타격 순간 찰나의 멈춤) + 결정타 착지 슬로우
    let rdt = raw;
    if (stopT > 0) { stopT -= raw; rdt = raw * 0.03; }
    const finTarget = sh.mode === "back" && sh.win && sh.t > 0.35 && (!sh.landed || now - sh.landAt < 450) ? 1 : 0;
    finish = lerp(finish, finTarget, Math.min(1, raw * (finTarget ? 9 : 4)));
    rdt *= 1 - finish * 0.72;
    timeScale = lerp(timeScale, phase === "ask" ? 0.06 : 1, rdt * 8);
    const dt = rdt * timeScale; T += dt;

    // 타이머
    if (phase === "ask") {
      const k = clamp(1 - (now - slowStart) / 1000 / limit, 0, 1);
      const bar = $("#bd-bar"); bar.style.transform = `scaleX(${k})`; bar.className = k < 0.3 ? "low" : k < 0.6 ? "mid" : "";
      sh.t = Math.min(sh.fz + 0.08, sh.t + rdt * 0.009);
      if (k <= 0) answer(-1, null);
    }
    // 셔틀콕 진행
    if (sh.mode === "fly") { sh.t += dt / sh.dur; if (sh.t >= sh.fz) { sh.t = sh.fz; slowmo(); } }
    else if (sh.mode === "afly") {
      sh.t = Math.min(1, sh.t + dt / sh.dur);
      const d = sh.reply;
      if (!sh.swung && (1 - sh.t) * sh.dur <= d.hit * d.dur) { sh.swung = true; startMy({ ...d, auto: true, base: d, jump: d.jump ? d.jump * 0.6 : 0 }); }
    } else if (sh.mode === "ofly") {
      sh.t = Math.min(1, sh.t + dt / sh.dur);
      const st = sh.next;
      if (!sh.ostarted && (1 - sh.t) * sh.dur <= st.hit * st.dur) {
        sh.ostarted = true;
        O.mot = { keys: st.keys, dur: st.dur, hit: st.hit, u: 0, fired: false, onHit: autoLeft > 0 ? () => autoIncoming(st) : launchIncoming };
      }
    }
    else if (sh.mode === "slow" && phase === "resolve") sh.t = Math.min(sh.fz + 0.12, sh.t + rdt * 0.06);
    else if (sh.mode === "back" || sh.mode === "miss") {
      sh.t = Math.min(1, sh.t + rdt / sh.dur);
      if (sh.t >= 1 && !sh.landed) {
        sh.landed = true; sh.landAt = now;
        sfx.thud(); fx.burst(sh.to, sh.win ? 40 : 18, ["#c9a27a", "#8a6a4a", "#ffffff"], sh.win ? 2.4 : 1.4);
        fx.ring(sh.to, sh.mode === "miss" ? "#ff6a6a" : "#fff1c0", sh.win ? 1.6 : 0.9);
        if (sh.win) { shakeT = Math.max(shakeT, 0.5); buzz(30); }
        if (sh.mode === "miss") { shakeT = 0.8; red = 1; }
      }
    }
    if (sh.mode !== "idle") {
      const p = traj(clamp(sh.t, 0, 1)), p2 = traj(clamp(sh.t + 0.01, 0, 1.01));
      shuttle.position.copy(p);
      if (sh.t < 1) { tmpV.copy(p2).sub(p); if (tmpV.lengthSq() > 1e-8) shuttle.lookAt(tmpV.add(p)); }
      else { shuttle.rotation.set(-0.3, shuttle.rotation.y, 0); }
      if (slowAmt > 0.01) shuttle.rotateX(0.5 * slowAmt); // 슬로우모션 땐 옆모습이 보이게 살짝 기울인다
      shuttle.rotateZ(T * 6);
      fx.trailPush(p, phase !== "ask" && sh.t < 1);
    }
    shuttle.userData.glow.material.opacity = 0.3 * slowAmt;

    // 슬로우모션·화면효과
    slowAmt = lerp(slowAmt, phase === "ask" ? 1 : 0, rdt * 5);
    flash = Math.max(0, flash - rdt * 3); red = Math.max(0, red - rdt * 1.5); shakeT = Math.max(0, shakeT - rdt * 2.2);
    fovKick = Math.max(0, fovKick - rdt * 14);
    grade.uniforms.uSlow.value = slowAmt; grade.uniforms.uFlash.value = flash; grade.uniforms.uRed.value = red; grade.uniforms.uTime.value = now / 1000;
    bloom.strength = 0.16 + slowAmt * 0.18 + flash * 0.4;

    // 내 스트로크 (백스윙 → 임팩트 → 팔로스루)
    ready = lerp(ready, phase === "incoming" || phase === "ask" || sh.mode === "afly" ? 1 : 0, rdt * (phase === "ask" ? 2.5 : 5));
    let jumpNow = 0;
    if (myMot) {
      const d = myMot.def;
      myMot.u += rdt / d.dur;
      const u = Math.min(1, myMot.u);
      copyPose(fpCur, sampleFP(myMot.keys, u));
      if (d.jump) jumpNow = Math.sin(clamp(u / 0.75, 0, 1) * Math.PI) * d.jump;
      if (!myMot.fired && u >= d.hit) { myMot.fired = true; impact(d); }
      if (d.roll) camRoll = lerp(camRoll, Math.sin(u * Math.PI) * d.roll, rdt * 10);
      if (myMot.u >= 1) myMot = null;
    } else {
      const tgt = lerpPose(FP_IDLE, FP_PREP[myPrep], ease.inOut(clamp(ready, 0, 1)));
      tgt.p.z += Math.sin(T * 2) * 0.03 * (1 - ready); tgt.p.x += Math.sin(now / 420) * 0.02;
      copyPose(fpCur, lerpPose(fpCur, tgt, Math.min(1, rdt * 9)));
    }
    applyFP(fpCur);
    camRoll = lerp(camRoll, 0, rdt * 2.5);

    // 카메라: 발놀림 + 슬로우모션 줌
    const prevOff = camOff.clone();
    camOff.lerp(camStep, Math.min(1, rdt * (phase === "incoming" ? 2.6 : phase === "auto" ? 4.5 : 3.5)));
    const moveSp = prevOff.distanceTo(camOff) / Math.max(rdt, 1e-4);
    camJump = lerp(camJump, jumpNow, Math.min(1, rdt * 18));
    camera.fov = lerp(52, 42, slowAmt) + fovKick - finish * 14; camera.updateProjectionMatrix();
    camera.position.set(
      CAM_BASE.x + camOff.x + Math.sin(now / 1700) * 0.03,
      CAM_BASE.y + camOff.y + camJump + Math.sin(now / 900) * 0.015 + Math.abs(Math.sin(now / 95)) * Math.min(0.05, moveSp * 0.03),
      CAM_BASE.z + camOff.z + slowAmt * 0.25);
    if (phase === "ask" || phase === "incoming" || (phase === "resolve" && myMot && !myMot.fired)) {
      // 셔틀콕이 화면 위쪽 1/4쯤(문제 패널 위, 점수판 아래)에 오도록 각도로 겨눈다
      const sp = shuttle.position, cp = camera.position;
      const k = phase === "incoming" ? 0.55 : Math.max(slowAmt, 0.5);
      const dx = sp.x - cp.x, dz = sp.z - cp.z, hz = Math.max(0.3, Math.hypot(dx, dz));
      const pitch = Math.atan2(sp.y - cp.y, hz) - THREE.MathUtils.degToRad(camera.fov / 2) * 0.5 * k;
      const yaw = Math.atan2(dx * 0.6, dz);
      const R = 9 - cp.z;
      const aim = V3(cp.x + Math.sin(yaw) * Math.cos(pitch) * R, cp.y + Math.sin(pitch) * R, cp.z + Math.cos(yaw) * Math.cos(pitch) * R);
      lookGoal.set(lerp(0, aim.x, k), lerp(0.85, aim.y, k), lerp(9, aim.z, k));
    } else if (sh.mode === "afly") {
      const sp = shuttle.position; lookGoal.set(sp.x * 0.45, lerp(0.9, Math.min(sp.y, 2.6), 0.45), lerp(9, sp.z, 0.4));
    } else if (sh.mode === "ofly") {
      const sp = shuttle.position; lookGoal.set(sp.x * 0.4, Math.min(0.9 + sp.y * 0.25, 2.0), Math.max(sp.z, 8));
    } else if (sh.mode === "back" && (!sh.landed || finish > 0.05)) {
      const sp = shuttle.position; lookGoal.set(lerp(sp.x * 0.5, sp.x, finish), lerp(Math.min(0.9 + sp.y * 0.25, 2.2), sp.y + 0.3, finish), Math.max(sp.z, 7));
    } else lookGoal.set(0, 0.85, 9);
    lookCur.lerp(lookGoal, Math.min(1, raw * (finish > 0.1 ? 10 : 6)));
    if (shakeT) camera.position.add(V3((Math.random() - 0.5) * 0.08 * shakeT, (Math.random() - 0.5) * 0.06 * shakeT, 0));
    camera.lookAt(lookCur);
    if (camRoll) camera.rotateZ(camRoll);

    // 상대 선수
    let pose = IDLE;
    if (O.mot) {
      const m = O.mot; m.u += dt / m.dur;
      pose = samplePose(m.keys, Math.min(1, m.u));
      if (m.u >= 1) O.mot = null;
    } else if (O.react) {
      const r = O.react; r.u = Math.min(1, r.u + dt / r.dur);
      pose = { ...samplePose(r.keys, r.u) }; pose.roll *= r.dir; pose.rz = 0.3 + (pose.rz - 0.3) * r.dir;
    }
    for (const key in O.pose) O.pose[key] = lerp(O.pose[key], pose[key], Math.min(1, rdt * 16));
    const reactSp = O.react ? 6 : 4.2;
    O.x = lerp(O.x, O.tx, Math.min(1, rdt * reactSp * Math.max(timeScale, 0.12)));
    O.z = lerp(O.z, O.tz, Math.min(1, rdt * (O.react ? 3.2 : 3.4) * Math.max(timeScale, 0.12)));
    O.hop = Math.max(0, O.hop - rdt * 3.2);
    const oSp = Math.abs(O.x - O.px) / Math.max(rdt, 1e-4); O.px = O.x;
    O.cheer = Math.max(0, O.cheer - rdt * 0.6); O.sad = Math.max(0, O.sad - rdt * 0.6);
    animPlayer(opp, T, { x: O.x, z: O.z, pose: O.pose, step: Math.min(1, oSp * 0.5), cheer: O.cheer, sad: O.sad, hop: O.hop > 0 ? Math.sin((1 - O.hop) * Math.PI) * 0.12 : 0 });
    if (human) human.update(O.pose);
    if (O.mot && !O.mot.fired && O.mot.u >= O.mot.hit) { O.mot.fired = true; opp.root.updateMatrixWorld(true); (O.mot.onHit || launchIncoming)(); }

    // 라켓 잔상 (스윙 궤적)
    myRacket.localToWorld(wA.set(0, 0.74, 0)); myRacket.localToWorld(wB.set(0, 0.64, 0));
    mySwoosh.push(wA, wB, !!myMot && myMot.u > 0.15 && myMot.u < 0.8);
    const oR = (human ? human.tip : opp.tip).parent;
    oR.localToWorld(wA.set(0, 0.74, 0)); oR.localToWorld(wB.set(0, 0.4, 0));
    opSwoosh.push(wA, wB, !!O.mot && O.mot.u > O.mot.hit - 0.2 && O.mot.u < O.mot.hit + 0.25);

    // 관중·환경
    crowdCheer = Math.max(0, crowdCheer - rdt * 0.5);
    W.update(T, dt, crowdCheer);
    fx.update(rdt, dt, slowAmt, confetti);

    perf(raw);
    composer.render();
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);
  later(rally, 900);
  return () => {
    alive = false; cancelAnimationFrame(raf); ro.disconnect(); timers.forEach(clearTimeout);
    scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
    composer.dispose?.(); pmrem.dispose(); renderer.dispose();
  };
}

// ────────────────────────── 모션 데이터 ──────────────────────────
const smooth = (t) => t * t * (3 - 2 * t);
const pickW = (list) => { let s = list.reduce((a, b) => a + b[1], 0) * Math.random(); for (const [k, w] of list) { if ((s -= w) <= 0) return k; } return list[0][0]; };

// 상대 선수 자세: 오른팔 어깨(rx,ry,rz)·팔꿈치(re), 왼팔(lx,lz), 몸통 비틀기(tw)·숙임(lean)·옆기울기(roll), 높이(y), 다리 벌림(lg)
const IDLE = { rx: -2.2, ry: 0, rz: 0.3, re: -0.6, lx: -0.6, lz: -0.35, tw: 0, lean: 0, roll: 0, y: 0, lg: 0 };
const K = (u, p = {}) => [u, { ...IDLE, ...p }];
function samplePose(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, a] = keys[i], [u1, b] = keys[i + 1];
  const t = smooth(clamp((u - u0) / Math.max(1e-6, u1 - u0), 0, 1)), o = {};
  for (const k in a) o[k] = lerp(a[k], b[k], t);
  return o;
}
// 오버헤드 스트로크: 준비 → 백스윙(라켓을 등 뒤로) → 임팩트 → 팔로스루 → 복귀
const overhead = (w = {}, c = {}, f = {}) => [
  K(0),
  K(0.32, { rx: -3.35, rz: 0.55, re: -2.0, lx: -2.7, lz: -0.15, tw: 0.75, lean: -0.18, y: -0.1, lg: 0.45, ...w }),
  K(0.5, { rx: -2.85, rz: 0.1, re: -0.05, lx: -0.6, tw: -0.15, lean: 0.05, ...c }),
  K(0.72, { rx: -0.5, rz: -0.55, re: -0.35, lx: -0.4, lz: -0.5, tw: -0.65, lean: 0.32, y: -0.08, lg: -0.3, ...f }),
  K(1),
];
const OPP = {
  clear: { tag: "상대 하이 클리어", keys: overhead({}, { lean: -0.1, rx: -3.0 }, { rx: -1.0, lean: 0.15 }), dur: 0.95, hit: 0.5, sh: { y: 1.3, z: 0.1, peak: 2.6, dur: 1.55, fz: 0.78 }, prep: "high", cam: { dy: 0, dz: -0.3 }, replies: [["smash", 5], ["clear", 2], ["drop", 3]] },
  smash: { tag: "상대 점프 스매시", keys: [K(0), K(0.3, { rx: -3.35, rz: 0.55, re: -2.0, lx: -2.7, tw: 0.75, lean: -0.2, y: -0.22, lg: 0.6 }), K(0.42, { rx: -3.4, re: -1.6, lx: -2.4, tw: 0.5, lean: -0.25, y: 0.38, lg: -0.5 }), K(0.5, { rx: -2.75, rz: 0.05, re: 0, lx: -0.5, tw: -0.2, lean: 0.15, y: 0.48, lg: -0.5 }), K(0.72, { rx: -0.2, rz: -0.6, re: -0.3, lx: -0.3, lz: -0.6, tw: -0.7, lean: 0.55, y: -0.12, lg: 0.5 }), K(1)], dur: 1.05, hit: 0.5, sh: { y: 1.05, z: 0.5, peak: 0.05, dur: 0.72, fz: 0.62 }, prep: "flat", cam: { dy: -0.18, dz: 0 }, replies: [["drive", 6], ["drop", 4]] },
  drop: { tag: "상대 드롭샷", keys: overhead({}, { re: -0.3 }, { rx: -1.7, rz: -0.2, tw: -0.3, lean: 0.15 }), dur: 1.1, hit: 0.5, sh: { y: 0.1, z: 4.5, peak: 0.9, dur: 1.3, fz: 0.78 }, prep: "net", cam: { dy: -0.22, dz: 3.1 }, replies: [["net", 5], ["lift", 5]] },
  serve: { tag: "", keys: [K(0, { rx: -0.5, re: -0.2, lx: -1.3, lz: 0.3, tw: 0.2 }), K(0.38, { rx: 0.9, re: -0.3, lx: -1.2, lz: 0.3, tw: 0.45, lean: 0.1, lg: 0.3 }), K(0.55, { rx: -0.9, re: -0.4, lx: -0.4, tw: -0.1, lean: 0.05, lg: 0.3 }), K(0.78, { rx: -2.6, re: -1.0, lx: -0.3, tw: -0.35 }), K(1)], dur: 1.25, hit: 0.55, sh: { y: 1.3, z: 0.1, peak: 2.9, dur: 1.6, fz: 0.78 }, prep: "high", cam: { dy: 0, dz: -0.25 }, replies: [["smash", 5], ["clear", 2], ["drop", 3]] },
};
// 내 샷에 대한 상대 반응 (끝 자세 유지)
const REACT = {
  dive: { dur: 0.75, keys: [K(0), K(0.5, { roll: 0.5, y: -0.32, rx: -1.5, rz: -0.7, re: -0.1, lx: -0.4, lz: -1.0, lg: 0.7, lean: 0.2 }), K(1, { roll: 0.62, y: -0.45, rx: -1.4, rz: -0.95, re: 0, lx: -0.3, lz: -1.1, lg: 0.85, lean: 0.25 })] },
  back: { dur: 1.2, keys: [K(0), K(0.45, { lean: -0.25, rx: -2.9, re: -0.6, lx: -2.2 }), K(0.72, { y: 0.45, lean: -0.32, rx: -3.1, re: -0.1, lx: -2.6, lg: -0.45 }), K(1, { y: 0, lean: 0.12, rx: -1.2, re: -0.3, lx: -0.6 })] },
  fwd: { dur: 0.8, keys: [K(0), K(0.6, { lean: 0.7, y: -0.42, rx: -1.2, re: -0.15, lg: 1.0, lx: 0.3, lz: -0.8 }), K(1, { lean: 0.8, y: -0.5, rx: -1.1, re: -0.1, lg: 1.1, lx: 0.4, lz: -0.9 })] },
  flinch: { dur: 0.45, keys: [K(0), K(0.4, { lean: -0.3, rx: -1.5, re: -1.9, lx: -1.9, lz: 0.2, y: -0.12, tw: 0.3 }), K(1, { lean: -0.2, rx: -1.3, re: -1.7, lx: -1.7, y: -0.08, tw: 0.2 })] },
};

// 1인칭 자세: p = 어깨 회전 (pitch 위로+, yaw 왼쪽+, roll 왼쪽으로 눕힘+), r = (손목 앞뒤 꺾임 뒤로+, 손목 옆 꺾임, 앞으로 내민 거리)
const ARM = 0.5, FP_ANCHOR = new THREE.Vector3(0.2, -0.55, -0.1);
const FP = (pitch, yaw, roll, wx, wz = 0, reach = 0) => ({ p: new THREE.Vector3(pitch, yaw, roll), r: new THREE.Vector3(wx, wz, reach) });
const clonePose = (a) => ({ p: a.p.clone(), r: a.r.clone() });
const copyPose = (a, b) => { a.p.copy(b.p); a.r.copy(b.r); return a; };
const lerpPose = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), r: a.r.clone().lerp(b.r, t) });
function sampleFP(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, a] = keys[i], [u1, b] = keys[i + 1];
  return lerpPose(a, b, smooth(clamp((u - u0) / Math.max(1e-6, u1 - u0), 0, 1)));
}
const FP_IDLE = FP(0.55, 0.1, -0.05, -1.25); // 라켓을 오른쪽에 세워 든 기본 자세
const FP_PREP = {
  high: FP(0.8, 0.32, -0.05, -1.05),     // 머리 위로 들어 올린 오버헤드 준비
  flat: FP(0.5, 0.15, -0.7, -1.0),       // 라켓을 옆으로 눕힌 드라이브 준비
  net: FP(0.5, 0.25, 0.1, -1.5, 0, 0.1), // 네트 앞에서 라켓 면을 앞으로 내민 자세
};
const FP_WHIFF = FP(0.2, 0.5, 0.5, -1.6);
const MY = {
  smash: { label: "SMASH!", cls: "k-smash", power: 1.1, dur: 0.62, hit: 0.42, roll: -0.06, jump: 0.12, react: "dive",
    keys: [[0], [0.25, FP(0.95, 0.05, -0.2, -0.4)], [0.42, FP(1.0, 0.3, 0, -1.9, 0, 0.15)], [0.66, FP(0.55, 0.5, 0.3, -1.6, 0, 0.1)], [1, FP_IDLE]],
    out: { dx: 2.3, z: 9.8, peak: 0.1, dur: 0.38 } },
  jump: { label: "JUMP SMASH!!", cls: "k-jump", power: 1.7, dur: 0.85, hit: 0.5, roll: -0.1, jump: 0.42, react: "dive",
    keys: [[0], [0.3, FP(1.05, 0.0, -0.25, -0.2)], [0.5, FP(1.05, 0.3, 0, -2.0, 0, 0.2)], [0.72, FP(0.4, 0.6, 0.4, -1.6, 0, 0.1)], [1, FP_IDLE]],
    out: { dx: 2.5, z: 9.4, peak: 0.05, dur: 0.3 } },
  clear: { label: "CLEAR!", cls: "k-clear", power: 0.55, dur: 0.7, hit: 0.42, roll: -0.03, react: "back",
    keys: [[0], [0.25, FP(0.95, 0.05, -0.2, -0.3)], [0.42, FP(1.05, 0.25, 0, -1.6, 0, 0.15)], [0.7, FP(0.85, 0.35, 0.1, -1.5)], [1, FP_IDLE]],
    out: { dx: 1.8, z: 13.6, peak: 3.6, dur: 1.45 } },
  drop: { label: "DROP SHOT!", cls: "k-drop", power: 0.3, dur: 0.78, hit: 0.5, react: "fwd",
    keys: [[0], [0.3, FP(0.95, 0.05, -0.2, -0.4)], [0.5, FP(1.0, 0.25, 0, -1.7, 0, 0.1)], [0.7, FP(0.8, 0.3, 0.1, -1.7, 0, 0.15)], [1, FP_IDLE]],
    out: { dx: 1.5, z: 7.6, peak: 0.5, dur: 0.95 } },
  drive: { label: "DRIVE!", cls: "k-drive", power: 0.9, dur: 0.5, hit: 0.4, roll: 0.05, react: "dive",
    keys: [[0], [0.2, FP(0.5, 0.0, -0.9, -0.8)], [0.4, FP(0.45, 0.35, -0.6, -1.2, 0, 0.2)], [0.65, FP(0.5, 0.6, 0.1, -1.4)], [1, FP_IDLE]],
    out: { dx: 2.6, z: 11.5, peak: 0.15, dur: 0.48 } },
  // 헤어핀 넷샷: 네트 앞에 떨어진 셔틀콕을 살짝 들어 올려 네트 바로 너머로 떨어뜨린다
  net: { label: "NET SHOT!", cls: "k-drop", power: 0.35, dur: 0.7, hit: 0.45, react: "fwd",
    keys: [[0], [0.25, FP(0.45, 0.25, 0.1, -1.75, 0, 0.12)], [0.45, FP(0.55, 0.25, 0.1, -1.4, 0, 0.25)], [0.7, FP(0.65, 0.25, 0.1, -1.2, 0, 0.2)], [1, FP_IDLE]],
    out: { dx: 1.3, z: 7.5, peak: 0.35, dur: 0.95 } },
  lift: { label: "LIFT!", cls: "k-clear", power: 0.4, dur: 0.72, hit: 0.45, react: "back",
    keys: [[0], [0.25, FP(0.25, 0.15, 0.1, -2.3)], [0.45, FP(0.3, 0.2, 0.2, -1.9, 0, 0.15)], [0.72, FP(0.9, 0.2, 0.05, -1.4)], [1, FP_IDLE]],
    out: { dx: 1.6, z: 13.6, peak: 4.2, dur: 1.6 } },
  whiff: { dur: 0.95, hit: 9, roll: 0.06,
    keys: [[0], [0.3, FP(0.95, 0.05, -0.2, -0.4)], [0.6, FP_WHIFF], [1, FP_IDLE]] },
};

// ────────────────────────── 월드 ──────────────────────────
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const skinMat = () => new THREE.MeshStandardMaterial({ color: "#f1c7a3", roughness: 0.65 });

function buildWorld(scene, renderer) {
  // 조명: 실사 HDRI(체육관)가 주광, 그림자용 천장광 하나
  const sun = new THREE.DirectionalLight("#fff2dc", 1.1);
  sun.position.set(2, 14, 4); sun.target.position.set(0, 0, 7);
  sun.castShadow = true; sun.shadow.mapSize.set(shadowSize(2048), shadowSize(2048));
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 11, bottom: -11, near: 1, far: 30 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const key = new THREE.DirectionalLight("#fff6ea", 1.4); key.position.set(-1, 4, -2); key.target.position.set(0, 1.2, 11.4); scene.add(key, key.target);

  // 실사 배경: 360° 체육관 사진을 바닥에 투영 (GroundedSkybox)
  const bgGroup = new THREE.Group(); scene.add(bgGroup);
  Promise.all([import("three/addons/objects/GroundedSkybox.js"), new THREE.TextureLoader().loadAsync(ASSET(isLow() ? "hdr/school_hall_bg_2k.jpg" : "hdr/school_hall_bg.jpg"))]).then(([{ GroundedSkybox }, tex]) => {
    tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const sky = new GroundedSkybox(tex, 1.7, 60, 96);
    sky.position.y = 1.7 - 0.002; sky.rotation.y = HALL_ROT;
    sky.material.toneMapped = false; sky.material.color = new THREE.Color(0.8, 0.78, 0.76);
    bgGroup.add(sky);
    scene.background = null;
  }).catch((e) => console.warn("bg", e));

  // 그림자만 받는 투명 바닥 (사진 바닥 위에 그림자)
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.ShadowMaterial({ opacity: 0.38 }));
  shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.set(0, 0.002, 6.7); shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  // 코트 매트 (PVC 질감 + 라인)
  const PX = 100, CW = 7.4, CL = 14.7;
  const courtTex = canvasTex(CW * PX, CL * PX, (c, w, h) => {
    c.fillStyle = "#17573e"; c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.06; for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < 0.5 ? "#000" : "#fff"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } c.globalAlpha = 1;
    const ox = (CW - 6.1) / 2 * PX, oz = (CL - 13.4) / 2 * PX;
    c.fillStyle = "#eef1ec";
    const L = 0.04 * PX;
    const vline = (x, z1, z2) => c.fillRect(ox + x * PX - L / 2, oz + z1 * PX, L, (z2 - z1) * PX);
    const hline = (z, x1 = 0, x2 = 6.1) => c.fillRect(ox + x1 * PX, oz + z * PX - L / 2, (x2 - x1) * PX, L);
    [0, 0.46, 5.64, 6.1].forEach((x) => vline(x, 0, 13.4));
    [0, 0.76, 4.72, 8.68, 12.64, 13.4].forEach((z) => hline(z));
    vline(3.05, 0, 4.72); vline(3.05, 8.68, 13.4);
  });
  const bump = canvasTex(512, 512, (c, w, h) => { c.fillStyle = "#808080"; c.fillRect(0, 0, w, h); for (let i = 0; i < 20000; i++) { const v = 110 + Math.random() * 40 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, false);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(8, 16);
  const court = new THREE.Mesh(new THREE.BoxGeometry(CW, 0.006, CL), new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.68, bumpMap: bump, bumpScale: 0.35, envMapIntensity: 0.7 }));
  court.position.set(0, 0.003, 6.7); court.receiveShadow = true;
  scene.add(court);

  // LED 광고판
  const ledTex = canvasTex(2048, 96, (c, w, h) => {
    c.fillStyle = "#05070d"; c.fillRect(0, 0, w, h);
    c.font = "bold 58px Fredoka, Arial, sans-serif"; c.textBaseline = "middle"; c.textAlign = "center";
    ["VOCA LEAGUE", "MEANING MATTERS", "SMASH THE WORD"].forEach((t, i) => { c.fillStyle = ["#3ddc97", "#ffc93c", "#5aa9ff"][i]; c.fillText(t, (i + 0.5) * w / 3, h / 2 + 3); });
    c.fillStyle = "rgba(0,0,0,.35)"; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  });
  ledTex.wrapS = THREE.RepeatWrapping; ledTex.repeat.set(1, 1);
  const ledFace = new THREE.MeshStandardMaterial({ color: "#000", emissive: "#fff", emissiveMap: ledTex, emissiveIntensity: 0.85, roughness: 0.35 });
  const ledBody = new THREE.MeshStandardMaterial({ color: "#16181d", roughness: 0.5, metalness: 0.4 });
  const board = (w, x, z, ry) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, 0.14), ledBody); b.position.y = 0.38; b.castShadow = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.6), ledFace); f.position.set(0, 0.38, -0.071); f.rotation.y = Math.PI;
    g.add(b, f); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  };
  board(9, 0, 15.6, 0);
  board(7, -5.2, 11.5, Math.PI / 2); board(7, 5.2, 11.5, -Math.PI / 2);

  // 네트 (얇은 그물 + 흰 테이프 + 금속 포스트)
  const netTex = canvasTex(1024, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(15,15,18,1)"; c.lineWidth = 1.6;
    for (let x = 0; x <= w; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  });
  netTex.anisotropy = 8;
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 0.76), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, color: "#333", roughness: 0.9 }));
  net.position.set(0, 1.17, 6.7); net.castShadow = true; scene.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.05, 0.012), new THREE.MeshPhysicalMaterial({ color: "#f5f5f5", roughness: 0.6, sheen: 0.5 }));
  tape.position.set(0, 1.55, 6.7); tape.castShadow = true; scene.add(tape);
  const postMat = new THREE.MeshPhysicalMaterial({ color: "#d9dde8", metalness: 1, roughness: 0.25, clearcoat: 0.5 });
  [-1, 1].forEach((s) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 16), postMat); p.position.set(s * 3.1, 0.775, 6.7); p.castShadow = true; scene.add(p);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 28), new THREE.MeshStandardMaterial({ color: "#20242c", roughness: 0.5, metalness: 0.5 })); b.position.set(s * 3.1, 0.04, 6.7); b.castShadow = true; scene.add(b); });

  return { update(T, dt) { ledTex.offset.x = (ledTex.offset.x + dt * 0.05) % 1; } };
}

// ────────────────────────── 실사 인물 (Mixamo 리그) ──────────────────────────
async function loadHuman(name = HUMAN) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/libs/meshopt_decoder.module.js")]);
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(ASSET(`models/${name}.glb`)); // 압축(meshopt) 모델
  return g.scene;
}
// 도형 선수(드라이버)의 팔·다리 방향을 실사 모델 뼈대에 그대로 옮긴다
function rigHuman(model, drv) {
  const root = drv.root;
  // AI 스파링 로봇: 흰 세라믹 외피 + 카본 관절 + 붉은 라인
  const shell = new THREE.MeshPhysicalMaterial({ color: "#eef0f3", roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 });
  const joint = new THREE.MeshPhysicalMaterial({ color: "#22252b", roughness: 0.38, metalness: 0.75, clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: "#e8404f", emissiveIntensity: 0.06 });
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
    if (/Joint/i.test(o.material?.name || "")) o.material = joint; else o.material = shell;
  });
  root.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sc = 1.7 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(sc);
  model.position.y -= box.min.y * sc;
  root.updateMatrixWorld(true);
  const B = (n) => model.getObjectByName("mixamorig" + n);
  const bones = { hips: B("Hips"), sp: B("Spine"), sp1: B("Spine1"), sp2: B("Spine2"), neck: B("Neck"), head: B("Head"),
    rArm: B("RightArm"), rFore: B("RightForeArm"), rHand: B("RightHand"), lArm: B("LeftArm"), lFore: B("LeftForeArm"), lHand: B("LeftHand"),
    rUp: B("RightUpLeg"), rLeg: B("RightLeg"), rFoot: B("RightFoot"), lUp: B("LeftUpLeg"), lLeg: B("LeftLeg"), lFoot: B("LeftFoot") };
  const rootQ = new THREE.Quaternion(), rootQi = new THREE.Quaternion(), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion();
  const wp = new THREE.Vector3(), wp2 = new THREE.Vector3();
  root.getWorldQuaternion(rootQ); rootQi.copy(rootQ).invert();
  const inRoot = (o, q) => o.getWorldQuaternion(q).premultiply(rootQi);
  const rest = new Map(), dir = new Map();
  for (const k in bones) { const b = bones[k]; rest.set(b, inRoot(b, new THREE.Quaternion())); }
  const child = { rArm: "rFore", rFore: "rHand", lArm: "lFore", lFore: "lHand", rUp: "rLeg", rLeg: "rFoot", lUp: "lLeg", lLeg: "lFoot" };
  for (const k in child) {
    bones[k].getWorldPosition(wp); bones[child[k]].getWorldPosition(wp2);
    dir.set(bones[k], wp2.clone().sub(wp).applyQuaternion(rootQi).normalize());
  }
  const hip0 = bones.hips.position.clone();
  const hipsParentScale = new THREE.Vector3(); bones.hips.parent.getWorldScale(hipsParentScale);
  bones.lUp.getWorldPosition(wp); bones.lFoot.getWorldPosition(wp2);
  const legLen = wp.distanceTo(wp2);

  // 라켓: 오른손에 쥐기
  const racket = makeRacket("#e8404f");
  const hs = new THREE.Vector3(); bones.rHand.getWorldScale(hs);
  racket.scale.setScalar(1 / hs.x);
  // 팔뚝→손 방향(손 로컬)으로 라켓을 이어 붙임 (리그마다 손 축이 달라도 동작)
  bones.rHand.getWorldPosition(wp); bones.rFore.getWorldPosition(wp2);
  const along = wp.clone().sub(wp2).applyQuaternion(bones.rHand.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  racket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  racket.position.copy(along).multiplyScalar(0.06 / hs.x);
  bones.rHand.add(racket);
  const tip = new THREE.Object3D(); tip.position.y = 0.6; racket.add(tip);
  drv.body.visible = false;

  const setRot = (b, q) => { inRoot(b.parent, tq2); b.quaternion.copy(tq2.invert().multiply(q)); b.updateMatrixWorld(true); };
  const aim = (b, target) => { tq.setFromUnitVectors(dir.get(b), target).multiply(rest.get(b)); setRot(b, tq); };
  const segDir = (o, out) => { o.getWorldQuaternion(tq); tq.premultiply(rootQi); return out.set(0, -1, 0).applyQuaternion(tq); };
  const E = new THREE.Euler(), dq = new THREE.Quaternion(), qa = new THREE.Quaternion(), one = new THREE.Quaternion();
  const d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  return {
    tip,
    update(p) {
      root.updateMatrixWorld(true);
      root.getWorldQuaternion(rootQ); rootQi.copy(rootQ).invert();
      // 엉덩이: 높이·옆기울기·약간의 회전
      const y = drv.body.position.y;
      bones.hips.position.copy(hip0); bones.hips.position.y += y / hipsParentScale.y;
      E.set(0, p.tw * 0.35, p.roll); dq.setFromEuler(E);
      tq.copy(dq).multiply(rest.get(bones.hips)); setRot(bones.hips, tq);
      // 척추: 숙임·비틀기를 세 마디에 나눠서
      E.set(p.lean, p.tw * 0.65, 0); const sq = new THREE.Quaternion().setFromEuler(E);
      [[bones.sp, 0.34], [bones.sp1, 0.67], [bones.sp2, 1]].forEach(([b, f]) => { qa.slerpQuaternions(one, sq, f); tq.copy(dq).multiply(qa).multiply(rest.get(b)); setRot(b, tq); });
      // 팔: 드라이버 팔 방향 그대로
      aim(bones.rArm, segDir(drv.R.sh, d1)); aim(bones.rFore, segDir(drv.R.el, d1));
      aim(bones.lArm, segDir(drv.L.sh, d1)); aim(bones.lFore, segDir(drv.L.el, d1));
      // 다리: 엉덩이 높이에 맞춰 무릎 굽힘 (간이 IK)
      const bend = Math.acos(clamp((legLen * 0.985 + Math.min(0, y)) / legLen, 0.2, 1)) + 0.12;
      [[bones.lUp, bones.lLeg, bones.lFoot, drv.legs[1]], [bones.rUp, bones.rLeg, bones.rFoot, drv.legs[0]]].forEach(([up, lo, ft, dl]) => {
        segDir(dl, d1);
        d2.copy(d1).applyAxisAngle(X, -bend); aim(up, d2);
        d2.copy(d1).applyAxisAngle(X, bend * 0.9); aim(lo, d2);
        tq.copy(dq).multiply(rest.get(ft)); setRot(ft, tq);
      });
    },
  };
}

// ────────────────────────── 선수 / 라켓 / 셔틀콕 ──────────────────────────
function makeRacket(frameCol) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.2, 12), new THREE.MeshStandardMaterial({ color: "#1d1d24", roughness: 0.7 }));
  grip.position.y = 0.1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.27, 8), new THREE.MeshStandardMaterial({ color: "#cfd5e2", metalness: 0.9, roughness: 0.25 }));
  shaft.position.y = 0.33;
  const frameMat = new THREE.MeshPhysicalMaterial({ color: frameCol, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.008, 10, 48), frameMat);
  head.scale.set(1, 1.3, 1); head.position.y = 0.6;
  const strTex = canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 1.6; for (let i = 0; i <= w; i += 11) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.103, 40), new THREE.MeshStandardMaterial({ map: strTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
  strings.scale.set(1, 1.3, 1); strings.position.y = 0.6;
  g.add(grip, shaft, head, strings);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function makePlayer(jersey, pants) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const jm = new THREE.MeshStandardMaterial({ color: jersey, roughness: 0.6 });
  const pm = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.7 });
  const sm = skinMat();
  const shoe = new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.5 });
  const mk = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.11, 0.9, 0);
    hip.add(mk(new THREE.CapsuleGeometry(0.075, 0.38, 6, 12), sm, 0, -0.42, 0));
    hip.add(mk(new THREE.CapsuleGeometry(0.085, 0.2, 6, 12), pm, 0, -0.12, 0));
    hip.add(mk(new THREE.BoxGeometry(0.11, 0.08, 0.24), shoe, 0, -0.86, 0.05));
    body.add(hip); return hip;
  });
  body.add(mk(new THREE.CylinderGeometry(0.19, 0.17, 0.26, 16), pm, 0, 0.92, 0));
  const torso = mk(new THREE.CapsuleGeometry(0.19, 0.32, 8, 16), jm, 0, 1.28, 0); torso.scale.z = 0.72; body.add(torso);
  const head = mk(new THREE.SphereGeometry(0.12, 24, 16), sm, 0, 1.7, 0); body.add(head);
  const hair = mk(new THREE.SphereGeometry(0.128, 24, 12, 0, Math.PI * 2, 0, Math.PI / 1.9), new THREE.MeshStandardMaterial({ color: "#1a1410", roughness: 0.8 }), 0, 1.71, -0.01); body.add(hair);
  const band = mk(new THREE.TorusGeometry(0.122, 0.014, 8, 30), new THREE.MeshStandardMaterial({ color: "#fff" }), 0, 1.74, 0); band.rotation.x = Math.PI / 2; body.add(band);
  const arm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.25, 1.45, 0);
    sh.add(mk(new THREE.CapsuleGeometry(0.055, 0.22, 6, 12), jm, 0, -0.13, 0));
    const el2 = new THREE.Group(); el2.position.y = -0.3; sh.add(el2);
    el2.add(mk(new THREE.CapsuleGeometry(0.045, 0.22, 6, 12), sm, 0, -0.13, 0));
    body.add(sh); return { sh, el: el2 };
  };
  const R = arm(-1), L = arm(1);
  const racket = makeRacket("#e8404f"); racket.position.y = -0.24; racket.rotation.x = Math.PI - 0.25; R.el.add(racket);
  const tip = new THREE.Object3D(); tip.position.y = 0.6; racket.add(tip);
  return { root, body, legs, R, L, head, tip };
}

function animPlayer(P, T, s) {
  const q = s.pose;
  P.root.position.x = s.x; P.root.position.z = s.z;
  const bob = Math.abs(Math.sin(T * 5)) * 0.025;
  const hop = s.cheer > 0 ? Math.abs(Math.sin(T * 10)) * 0.18 * Math.min(1, s.cheer) : 0;
  P.body.position.y = q.y + bob + hop + (s.hop || 0);
  P.body.rotation.set(q.lean + (s.sad > 0 ? 0.3 * Math.min(1, s.sad) : 0), q.tw, q.roll);
  const stride = Math.sin(T * 16) * s.step * 0.55, idle = Math.sin(T * 5) * 0.08;
  P.legs[0].rotation.x = q.lg + idle + stride; P.legs[1].rotation.x = -q.lg * 0.7 - idle - stride;
  if (s.cheer > 0) { P.R.sh.rotation.set(0, 0, 2.8); P.L.sh.rotation.set(0, 0, -2.8); P.R.el.rotation.x = 0; P.L.el.rotation.x = 0; }
  else {
    P.R.sh.rotation.set(q.rx, q.ry, q.rz); P.R.el.rotation.x = q.re;
    P.L.sh.rotation.set(q.lx, 0, q.lz); P.L.el.rotation.x = -0.6;
  }
}

// 셔틀콕: 코르크가 아래, 깃털 치마가 위로 펼쳐진 모양 (높이 약 1.3)
function shuttleBody() {
  const g = new THREE.Group();
  const N = 16, R0 = 0.2, R1 = 0.5, H = 0.8, Y0 = 0.08;
  const tex = canvasTex(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const fw = w / N;
    for (let i = 0; i < N; i++) {
      const x = i * fw, cx = x + fw / 2;
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.75, "#f1f3fa"); gr.addColorStop(1, "#d9deec");
      c.fillStyle = gr; c.beginPath(); c.moveTo(x, h); c.lineTo(x, h * 0.28); c.quadraticCurveTo(x, 4, cx, 4); c.quadraticCurveTo(x + fw, 4, x + fw, h * 0.28); c.lineTo(x + fw, h); c.closePath(); c.fill();
      c.strokeStyle = "rgba(140,150,180,.55)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 0.5, h); c.lineTo(x + 0.5, h * 0.3); c.stroke();
      c.strokeStyle = "rgba(150,160,190,.9)"; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, h); c.lineTo(cx, 18); c.stroke();
    }
    c.fillStyle = "rgba(60,70,110,.5)"; c.fillRect(0, h * 0.46, w, 4); c.fillRect(0, h * 0.62, w, 4);
  });
  const skirtGeo = new THREE.CylinderGeometry(R1, R0, H, 48, 1, true); skirtGeo.translate(0, Y0 + H / 2, 0);
  const skirt = new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.55, emissive: "#ffffff", emissiveIntensity: 0.18 }));
  const corkMat = new THREE.MeshStandardMaterial({ color: "#fbfbf8", roughness: 0.45, emissive: "#ffffff", emissiveIntensity: 0.12 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), corkMat);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 32), corkMat); neck.position.y = 0.05;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 32, 1, true), new THREE.MeshStandardMaterial({ color: "#e8404f", roughness: 0.4, side: THREE.DoubleSide }));
  band.position.y = 0.06;
  g.add(skirt, dome, neck, band);
  return g;
}

// 경기용: 코르크가 +z(날아가는 방향)를 향하도록 눕힌다
function makeShuttle() {
  const g = new THREE.Group();
  const body = shuttleBody(); body.scale.setScalar(0.3); body.rotation.x = -Math.PI / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffe6a0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(0.42, 0.42, 1);
  g.add(body, glow);
  g.userData.glow = glow;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

let _glow = null;
function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  return _glow;
}

// ────────────────────────── 파티클 ──────────────────────────
function makeFX(scene) {
  // 궤적
  const TN = 26;
  const trailPos = new Float32Array(TN * 3), trailCol = new Float32Array(TN * 3);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.BufferAttribute(trailPos, 3)); tg.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.16, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  trail.frustumCulled = false; scene.add(trail);
  const hist = [];

  // 먼지(빛 속 부유물)
  const DN = 260, dp = new Float32Array(DN * 3), dv = [];
  for (let i = 0; i < DN; i++) { dp[i * 3] = (Math.random() - 0.5) * 12; dp[i * 3 + 1] = Math.random() * 6; dp[i * 3 + 2] = Math.random() * 14; dv.push(Math.random() * 0.2 + 0.05); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.035, map: glowTex(), color: "#fff1c8", transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false; scene.add(dust);

  // 불꽃/색종이
  const SN = 420, sp = new Float32Array(SN * 3), sc = new Float32Array(SN * 3), sv = [], life = new Float32Array(SN), base = [];
  for (let i = 0; i < SN; i++) { sv.push(new THREE.Vector3()); base.push(new THREE.Color()); sp[i * 3 + 1] = -99; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.09, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  let si = 0;
  // 착지 충격파 링
  const ringGeo = new THREE.RingGeometry(0.72, 1, 56); ringGeo.rotateX(-Math.PI / 2);
  const rings = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; scene.add(m); return m; });
  let ri = 0;
  const spawn = (p, v, c, l) => { const i = si = (si + 1) % SN; sp[i * 3] = p.x; sp[i * 3 + 1] = p.y; sp[i * 3 + 2] = p.z; sv[i].copy(v); base[i].set(c); life[i] = l; };

  return {
    trailReset(p) { hist.length = 0; if (p) hist.push(p.clone()); },
    ring(p, col, size) { const r = rings[ri = (ri + 1) % rings.length]; r.position.set(p.x, 0.02, p.z); r.material.color.set(col); r.userData = { t: 0, size }; r.visible = true; },
    trailPush(p, on) { if (on) hist.unshift(p.clone()); else if (hist.length) hist.pop(); if (hist.length > TN) hist.length = TN; },
    burst(p, n, cols, speed) { for (let k = 0; k < n; k++) { const v = V3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random())); spawn(p, v, cols[k % cols.length], 0.6 + Math.random() * 0.5); } },
    update(rdt, dt, slow, confetti) {
      for (const r of rings) { if (!r.visible) continue; const u = (r.userData.t += rdt * 1.8); if (u >= 1) { r.visible = false; continue; } const k = ease.out(u) * r.userData.size; r.scale.set(k, k, k); r.material.opacity = (1 - u) * 0.85; }
      for (let i = 0; i < TN; i++) {
        const h = hist[i];
        if (h) { trailPos.set([h.x, h.y, h.z], i * 3); const a = (1 - i / TN) * 0.75; trailCol.set([a, a * 0.92, a * 0.7], i * 3); }
        else { trailPos[i * 3 + 1] = -99; }
      }
      tg.attributes.position.needsUpdate = true; tg.attributes.color.needsUpdate = true;
      for (let i = 0; i < DN; i++) { dp[i * 3 + 1] += dv[i] * dt * 0.3; if (dp[i * 3 + 1] > 6) dp[i * 3 + 1] = 0; }
      dg.attributes.position.needsUpdate = true;
      dustMat.opacity = 0.2 + slow * 0.6; dustMat.size = 0.035 + slow * 0.03;
      if (confetti && Math.random() < 0.9) for (let k = 0; k < 6; k++) spawn(V3((Math.random() - 0.5) * 8, 7, 2 + Math.random() * 8), V3((Math.random() - 0.5) * 1.5, -1 - Math.random(), (Math.random() - 0.5)), ["#ff5a5f", "#ffc93c", "#3ddc97", "#5aa9ff", "#ffffff"][(Math.random() * 5) | 0], 4);
      for (let i = 0; i < SN; i++) {
        if (life[i] <= 0) { sp[i * 3 + 1] = -99; continue; }
        life[i] -= rdt;
        sv[i].y -= 6 * rdt * (confetti ? 0.15 : 1);
        sp[i * 3] += sv[i].x * rdt; sp[i * 3 + 1] += sv[i].y * rdt; sp[i * 3 + 2] += sv[i].z * rdt;
        const a = clamp(life[i] * 2, 0, 1);
        sc[i * 3] = base[i].r * a; sc[i * 3 + 1] = base[i].g * a; sc[i * 3 + 2] = base[i].b * a;
      }
      sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
    },
  };
}

// 라켓 스윙 잔상 (리본)
function makeSwoosh(scene, color, amt = 0.6, N = 16) {
  const pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; scene.add(mesh);
  const base = new THREE.Color(color), hist = [];
  return {
    push(a, b, on) {
      if (on) hist.unshift([a.clone(), b.clone()]); else if (hist.length) hist.pop();
      if (hist.length > N) hist.length = N;
      const lastH = hist[hist.length - 1];
      for (let i = 0; i < N; i++) {
        const h = hist[i] || lastH;
        if (!h) { pos.fill(0); col.fill(0); break; }
        pos.set([h[0].x, h[0].y, h[0].z, h[1].x, h[1].y, h[1].z], i * 6);
        const k = hist[i] ? (1 - i / N) * (1 - i / N) * amt : 0;
        col.set([base.r * k, base.g * k, base.b * k, base.r * k * 0.25, base.g * k * 0.25, base.b * k * 0.25], i * 6);
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
}

// ────────────────────────── 색보정 셰이더 ──────────────────────────
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSlow: { value: 0 }, uFlash: { value: 0 }, uRed: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 0.5 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSlow, uFlash, uRed, uTime, uAspect; varying vec2 vUv;
    void main(){
      vec2 c = vUv - 0.5;
      float ca = 0.0015 + 0.006 * uSlow;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ca).b;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l * 0.82, l * 0.95, l * 1.25), uSlow * 0.5);
      float d = length(c * vec2(uAspect, 1.0));
      float vig = smoothstep(0.85, 0.2, d * (1.0 + 0.6 * uSlow));
      col *= mix(1.0, vig, 0.45 + 0.35 * uSlow);
      float scan = sin(vUv.y * 900.0 + uTime * 30.0) * 0.005 * uSlow;
      col += scan;
      col = mix(col, vec3(1.0), uFlash * 0.55);
      col = mix(col, col * vec3(1.6, 0.45, 0.45), uRed * 0.5 * smoothstep(0.2, 0.7, d));
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export { makeShuttle, shuttleBody, makeRacket, makePlayer, animPlayer, samplePose, OPP, REACT, IDLE, loadHuman, rigHuman };
