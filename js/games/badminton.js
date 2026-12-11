// 🟡 중급 · 다의어 배드민턴 — 3D (Three.js)
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { POLY } from "../data/poly.js";
import { el, $, shuffle, sfx, buzz, pop, richSentence, RULE, clamp, lerp, ease } from "../util.js";

const WIN = 11;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function start(root, api) {
  root.innerHTML = "";
  const words = shuffle(POLY).slice(0, 3);
  const deck = shuffle(words.flatMap((w) => w.s.map(([s, mi]) => ({ w, s, mi }))));
  let di = 0;

  // ── DOM (HUD · 문제 패널) ──
  const wrap = el("div", { class: "g-bad g3d" });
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
  const slowTag = el("div", { class: "bd-slowtag", id: "bd-slowtag" }, el("i"), "SLOW MOTION");
  const panel = el("div", { class: "bd-panel", id: "bd-panel" },
    el("div", { class: "bd-timer" }, el("i", { id: "bd-bar" })),
    el("div", { class: "bd-sent", id: "bd-sent" }),
    el("div", { class: "bd-q", id: "bd-q" }),
    el("div", { class: "bd-opts", id: "bd-opts" }));
  wrap.append(cv, hud, chips, slowTag, banner, panel);
  root.append(wrap);

  // ── 렌더러 ──
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#070b1c");
  scene.fog = new THREE.Fog("#070b1c", 22, 48);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120);
  const CAM_BASE = V3(0.2, 1.78, -0.6);
  camera.position.copy(CAM_BASE);
  scene.add(camera);

  const W = buildWorld(scene, renderer);
  const opp = makePlayer("#e8404f", "#1b1f3b");
  opp.root.position.set(0, 0, 11.4);
  opp.root.rotation.y = Math.PI;
  scene.add(opp.root);

  // 1인칭 라켓
  const fp = new THREE.Group();
  const myRacket = makeRacket("#ffc93c");
  const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 6, 12), skinMat());
  hand.position.set(0, 0.08, 0); hand.rotation.z = 0.2;
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.3, 6, 12), skinMat());
  forearm.position.set(0.04, -0.12, 0.02); forearm.rotation.z = 0.5;
  fp.add(myRacket, hand, forearm);
  camera.add(fp);
  fp.scale.setScalar(0.72);
  const FP_IDLE = { p: V3(0.3, -0.44, -0.8), r: new THREE.Euler(-0.15, 0.25, -0.42) };
  const FP_SWING = { p: V3(-0.05, -0.3, -0.9), r: new THREE.Euler(-1.25, -0.1, 0.95) };
  const FP_WHIFF = { p: V3(0.5, -0.8, -0.6), r: new THREE.Euler(0.5, 0.4, -1.2) };

  // 셔틀콕
  const shuttle = makeShuttle();
  scene.add(shuttle);
  shuttle.visible = false;
  const fx = makeFX(scene);

  // 후처리
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.5, 0.88);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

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
  let me = 0, op = 0, score = 0, answered = 0, correct = 0, alive = true, raf = 0;
  const wrongs = [];
  const t0 = performance.now();
  const sh = { t: 0, mode: "idle", from: null, to: null, peak: 2, dur: 1 };
  let slowStart = 0, limit = 8, q = null, phase = "idle";
  let slowAmt = 0, flash = 0, red = 0, shakeT = 0, timeScale = 1;
  const swing = { k: 0, pose: FP_SWING };
  const O = { x: 0, tx: 0, swing: 0, lunge: 0, lungeX: 0, cheer: 0, sad: 0 };
  let crowdCheer = 0, confetti = false;
  const lookCur = V3(0, 0.85, 9), lookGoal = V3(0, 0.85, 9);

  const traj = (t) => {
    const a = sh.from, b = sh.to;
    return V3(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + sh.peak * 4 * t * (1 - t), lerp(a.z, b.z, t));
  };

  function rally() {
    if (!alive) return;
    if (me >= WIN || op >= WIN) return end();
    if (di >= deck.length) di = 0;
    q = deck[di++];
    banner.className = "bd-banner";
    O.tx = (Math.random() - 0.5) * 2.2; O.swing = 1; O.lunge = 0; O.cheer = 0; O.sad = 0;
    setTimeout(() => {
      if (!alive) return;
      sfx.whoosh();
      sh.from = V3(O.x - 0.35, 2.55, 11.1);
      sh.to = V3((Math.random() - 0.5) * 1.4 + 0.2, 1.3, 0.2);
      sh.peak = 0.8 + Math.random() * 0.3;
      sh.t = 0; sh.dur = 1.15; sh.mode = "fly";
      shuttle.visible = true; fx.trailReset(sh.from);
      phase = "incoming";
    }, 260);
  }

  function slowmo() {
    sh.mode = "slow"; phase = "ask"; slowStart = performance.now();
    limit = Math.max(5, 8 - me * 0.3);
    sfx.slow(); buzz(15);
    $("#bd-sent").innerHTML = richSentence(q.s);
    $("#bd-q").innerHTML = `<b>${q.w.w}</b> 은(는) 여기서 무슨 뜻?`;
    const box = $("#bd-opts"); box.innerHTML = "";
    shuffle(q.w.m.map((m, i) => ({ m, i }))).forEach((o, k) =>
      box.append(el("button", { class: "mbtn", style: { animationDelay: 120 + k * 70 + "ms" }, onclick: (e) => answer(o.i, e.currentTarget) }, o.m)));
    panel.classList.add("show"); slowTag.classList.add("show");
  }

  function answer(i, btn) {
    if (phase !== "ask") return;
    phase = "resolve"; answered++;
    slowTag.classList.remove("show");
    const left = Math.max(0, limit - (performance.now() - slowStart) / 1000);
    const btns = [...$("#bd-opts").children];
    btns.forEach((b) => (b.disabled = true));
    const okBtn = btns.find((b) => b.textContent === q.w.m[q.mi]);
    const here = traj(sh.t);
    if (i === q.mi) {
      correct++;
      const gain = RULE.correct + Math.ceil(left) * RULE.perSec;
      score += gain; $("#bd-score").textContent = score;
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+" + gain, r.left + r.width / 2, r.top, "good");
      setTimeout(() => panel.classList.remove("show"), 380);
      // 스매시
      setTimeout(() => {
        if (!alive) return;
        swing.k = 1; swing.pose = FP_SWING;
        sfx.smash(); buzz(35); flash = 1; shakeT = 0.6;
        fx.burst(here, 46, ["#fff6c8", "#ffc93c", "#ffffff"], 5);
        const side = Math.random() < 0.5 ? -1 : 1;
        sh.from = here; sh.to = V3(side * 2.4, 0.03, 10.2); sh.peak = 0.25; sh.t = 0; sh.dur = 0.42; sh.mode = "back";
        O.lunge = 0.0001; O.lungeX = side * 2.0;
      }, 120);
      setTimeout(() => point(true), 900);
    } else {
      if (btn) btn.classList.add("no");
      okBtn?.classList.add("ok");
      wrongs.push({ head: q.w.w, q: q.s, a: q.w.m[q.mi], mine: btn ? q.w.m[i] : "시간 초과", e: `${q.w.w}: ${q.w.m.join(" / ")}` });
      sfx.whoosh(); buzz([50, 30, 80]);
      sh.from = here; sh.to = V3(here.x + 0.55, 0.03, -1.4); sh.peak = 0.15; sh.t = 0; sh.dur = 0.5; sh.mode = "miss";
      setTimeout(() => { swing.k = 1; swing.pose = FP_WHIFF; }, 260);
      setTimeout(() => { shakeT = 1; red = 1; sfx.thud(); fx.burst(V3(here.x + 0.55, 0.05, -1.2), 20, ["#c9a27a", "#8a6a4a"], 1.5); }, 480);
      setTimeout(() => { panel.classList.remove("show"); point(false); }, 1600);
    }
  }

  function point(mine) {
    if (!alive) return;
    if (mine) { me++; $("#bd-me").textContent = me; showBanner("POINT!", "good"); sfx.good(); crowdCheer = 1.6; O.sad = 1; }
    else { op++; $("#bd-op").textContent = op; showBanner("상대 득점", "bad"); sfx.bad(); O.cheer = 1; }
    const node = $(mine ? "#bd-me" : "#bd-op"); node.classList.remove("bump"); void node.offsetWidth; node.classList.add("bump");
    setTimeout(() => { if (sh.mode !== "fly") { shuttle.visible = false; sh.mode = "idle"; fx.trailReset(); } }, 700);
    if (me >= WIN || op >= WIN) setTimeout(end, 900);
    else setTimeout(rally, 1300);
  }
  function showBanner(t, cls) { banner.textContent = t; banner.className = "bd-banner show " + cls; }

  let ended = false;
  function end() {
    if (ended) return; ended = true;
    const won = me >= WIN;
    if (won) { score += RULE.clear; sfx.win(); showBanner("🏆 승리!", "good"); crowdCheer = 4; confetti = true; }
    else { sfx.lose(); showBanner("패배…", "bad"); O.cheer = 2; }
    $("#bd-score").textContent = score;
    setTimeout(() => { alive = false; api.finish({ stage: "bad", score, correct, total: answered, timeMs: performance.now() - t0, cleared: won, wrongs, extra: `${me} : ${op} ${won ? "승리" : "패배"}`, words: words.map((w) => w.w) }); }, 1900);
  }

  // ── 루프 ──
  let last = performance.now(), T = 0;
  const tmpV = new THREE.Vector3();
  function frame(now) {
    if (!alive) return;
    const rdt = Math.min(0.05, (now - last) / 1000); last = now;
    timeScale = lerp(timeScale, phase === "ask" ? 0.06 : 1, rdt * 8);
    const dt = rdt * timeScale; T += dt;

    // 타이머
    if (phase === "ask") {
      const k = clamp(1 - (now - slowStart) / 1000 / limit, 0, 1);
      const bar = $("#bd-bar"); bar.style.transform = `scaleX(${k})`; bar.className = k < 0.3 ? "low" : k < 0.6 ? "mid" : "";
      sh.t = Math.min(0.7, sh.t + rdt * 0.009);
      if (k <= 0) answer(-1, null);
    }
    // 셔틀콕 진행
    if (sh.mode === "fly") { sh.t += rdt / sh.dur; if (sh.t >= 0.6) { sh.t = 0.6; slowmo(); } }
    else if (sh.mode === "back" || sh.mode === "miss") sh.t = Math.min(1, sh.t + rdt / sh.dur);
    if (sh.mode !== "idle") {
      const p = traj(clamp(sh.t, 0, 1)), p2 = traj(clamp(sh.t + 0.01, 0, 1.01));
      shuttle.position.copy(p);
      if (sh.t < 1) { tmpV.copy(p2).sub(p); if (tmpV.lengthSq() > 1e-8) shuttle.lookAt(tmpV.add(p)); }
      else { shuttle.rotation.set(-0.3, shuttle.rotation.y, 0); }
      shuttle.rotateZ(T * 6);
      fx.trailPush(p, phase !== "ask" && sh.t < 1);
    }
    shuttle.userData.glow.material.opacity = 0.6 * slowAmt;

    // 슬로우모션·화면효과
    slowAmt = lerp(slowAmt, phase === "ask" ? 1 : 0, rdt * 5);
    flash = Math.max(0, flash - rdt * 3); red = Math.max(0, red - rdt * 1.5); shakeT = Math.max(0, shakeT - rdt * 2.2);
    grade.uniforms.uSlow.value = slowAmt; grade.uniforms.uFlash.value = flash; grade.uniforms.uRed.value = red; grade.uniforms.uTime.value = now / 1000;
    bloom.strength = 0.5 + slowAmt * 0.25 + flash * 0.8;

    // 카메라: 슬로우모션 때 셔틀콕을 화면 위쪽에 두고 줌
    camera.fov = lerp(52, 42, slowAmt); camera.updateProjectionMatrix();
    if (phase === "ask" || phase === "incoming") {
      const sp = shuttle.position, d = sp.distanceTo(camera.position);
      const off = d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.42;
      lookGoal.set(lerp(0, sp.x * 0.6, slowAmt), lerp(0.85, Math.min(sp.y - off, 2.4), slowAmt), lerp(9, sp.z, slowAmt));
    } else lookGoal.set(0, 0.85, 9);
    lookCur.lerp(lookGoal, Math.min(1, rdt * 6));
    camera.position.set(CAM_BASE.x + Math.sin(now / 1700) * 0.03, CAM_BASE.y + Math.sin(now / 900) * 0.015, CAM_BASE.z + slowAmt * 0.25);
    if (shakeT) camera.position.add(V3((Math.random() - 0.5) * 0.08 * shakeT, (Math.random() - 0.5) * 0.06 * shakeT, 0));
    camera.lookAt(lookCur);

    // 내 라켓
    swing.k = Math.max(0, swing.k - rdt * 2.4);
    const sk = swing.k > 0 ? Math.sin((1 - swing.k) * Math.PI) : 0;
    const raise = slowAmt * 0.06;
    fp.position.set(lerp(FP_IDLE.p.x, swing.pose.p.x, sk), lerp(FP_IDLE.p.y + raise, swing.pose.p.y, sk), lerp(FP_IDLE.p.z, swing.pose.p.z, sk));
    fp.rotation.set(lerp(FP_IDLE.r.x - raise, swing.pose.r.x, sk), lerp(FP_IDLE.r.y, swing.pose.r.y, sk), lerp(FP_IDLE.r.z + Math.sin(T * 2) * 0.03, swing.pose.r.z, sk));

    // 상대 선수
    O.swing = Math.max(0, O.swing - dt * 2.6);
    if (O.lunge) O.lunge = Math.min(1, O.lunge + rdt * 2.6);
    O.x = lerp(O.x, O.lunge ? O.lungeX : O.tx, rdt * (O.lunge ? 5 : 1.6) * Math.max(timeScale, 0.15));
    O.cheer = Math.max(0, O.cheer - rdt * 0.6); O.sad = Math.max(0, O.sad - rdt * 0.6);
    animPlayer(opp, T, { x: O.x, swing: O.swing, lunge: O.lunge ? ease.out(O.lunge) : 0, lungeDir: Math.sign(O.lungeX), cheer: O.cheer, sad: O.sad });

    // 관중·환경
    crowdCheer = Math.max(0, crowdCheer - rdt * 0.5);
    W.update(T, dt, crowdCheer);
    fx.update(rdt, dt, slowAmt, confetti);

    composer.render();
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);
  setTimeout(rally, 900);
  return () => {
    alive = false; cancelAnimationFrame(raf); ro.disconnect();
    scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
    composer.dispose?.(); pmrem.dispose(); renderer.dispose();
  };
}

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
  // 조명
  scene.add(new THREE.HemisphereLight("#9fb2ff", "#3a2414", 0.55));
  const sun = new THREE.DirectionalLight("#fff4dc", 1.9);
  sun.position.set(3, 14, 3); sun.target.position.set(0, 0, 7);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 10, bottom: -10, near: 1, far: 30 });
  sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight("#ffd9a0", 18, 18, 2); fill.position.set(0, 6, 2); scene.add(fill);

  // 나무 바닥
  const wood = canvasTex(1024, 1024, (c, w, h) => {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x = (i / n) * w, l = 30 + Math.random() * 12;
      c.fillStyle = `hsl(${26 + Math.random() * 6},${42 + Math.random() * 10}%,${l}%)`; c.fillRect(x, 0, w / n, h);
      c.globalAlpha = 0.12; c.strokeStyle = "#2a1408";
      for (let g = 0; g < 14; g++) { c.beginPath(); const gx = x + Math.random() * (w / n); c.moveTo(gx, 0); c.bezierCurveTo(gx + 6, h * 0.3, gx - 6, h * 0.6, gx + 3, h); c.stroke(); }
      c.globalAlpha = 1; c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(x, 0, 2, h);
      for (let k = 0; k < 3; k++) c.fillRect(x, Math.random() * h, w / n, 2);
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(5, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.35, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 6.7; floor.receiveShadow = true;
  scene.add(floor);

  // 코트 (선 포함)
  const PX = 100, CW = 7.4, CL = 14.7;
  const courtTex = canvasTex(CW * PX, CL * PX, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#17774a"); g.addColorStop(1, "#115a39");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.05; for (let i = 0; i < 4000; i++) { c.fillStyle = Math.random() < 0.5 ? "#000" : "#fff"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.globalAlpha = 1;
    const ox = (CW - 6.1) / 2 * PX, oz = (CL - 13.4) / 2 * PX;
    c.fillStyle = "#f4f6f2";
    const L = 0.045 * PX;
    const vline = (x, z1, z2) => c.fillRect(ox + x * PX - L / 2, oz + z1 * PX, L, (z2 - z1) * PX);
    const hline = (z, x1 = 0, x2 = 6.1) => c.fillRect(ox + x1 * PX, oz + z * PX - L / 2, (x2 - x1) * PX, L);
    [0, 0.46, 5.64, 6.1].forEach((x) => vline(x, 0, 13.4));
    [0, 0.76, 4.72, 8.68, 12.64, 13.4].forEach((z) => hline(z));
    vline(3.05, 0, 4.72); vline(3.05, 8.68, 13.4);
  });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(CW, CL), new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.75 }));
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0.004, 6.7); court.receiveShadow = true;
  scene.add(court);

  // 실내 벽
  const room = new THREE.Mesh(new THREE.BoxGeometry(36, 16, 50), new THREE.MeshStandardMaterial({ color: "#0d1430", roughness: 0.95, side: THREE.BackSide }));
  room.position.set(0, 8, 6.7); scene.add(room);

  // 천장 조명 (블룸으로 빛남)
  const lampMat = new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#fff4d6", emissiveIntensity: 2.6 });
  const lampGeo = new THREE.BoxGeometry(2.4, 0.08, 0.5);
  for (let i = -1; i <= 1; i++) for (let j = 0; j < 5; j++) {
    const l = new THREE.Mesh(lampGeo, lampMat); l.position.set(i * 5.5, 11.5, j * 5 - 1); scene.add(l);
  }

  // 관중석 + 관중
  const standMat = new THREE.MeshStandardMaterial({ color: "#1e2a5c", roughness: 0.9 });
  const seats = [];
  const tiers = (x0, z0, alongX, len, dir) => {
    for (let r = 0; r < 6; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 1.2, 0.5 + r * 0.6, alongX ? 1.2 : len), standMat);
      const off = r * 1.2 * dir;
      if (alongX) step.position.set(x0, (0.5 + r * 0.6) / 2, z0 + off); else step.position.set(x0 + off, (0.5 + r * 0.6) / 2, z0);
      scene.add(step);
      for (let s = 0; s < len / 0.7; s++) {
        const a = -len / 2 + 0.35 + s * 0.7;
        if (Math.random() < 0.12) continue;
        seats.push(alongX ? V3(x0 + a, 0.5 + r * 0.6, z0 + off) : V3(x0 + off, 0.5 + r * 0.6, z0 + a));
      }
    }
  };
  tiers(0, 19.5, true, 20, 1);
  tiers(-8.5, 6.7, false, 22, -1);
  tiers(8.5, 6.7, false, 22, 1);
  const crowdGeo = new THREE.CapsuleGeometry(0.2, 0.42, 4, 8); crowdGeo.translate(0, 0.42, 0);
  const crowd = new THREE.InstancedMesh(crowdGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), seats.length);
  const pal = ["#ff5a5f", "#ffc93c", "#3ddc97", "#5aa9ff", "#ffffff", "#b07cff", "#ff8a3d", "#2b2f4a"];
  const M = new THREE.Matrix4(), col = new THREE.Color();
  const phase = seats.map(() => Math.random() * Math.PI * 2);
  seats.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); crowd.setMatrixAt(i, M); crowd.setColorAt(i, col.set(pal[(Math.random() * pal.length) | 0])); });
  scene.add(crowd);

  // 뒷벽 배너 + LED 광고판
  const bannerTex = canvasTex(2048, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "#1a1f5a"); g.addColorStop(0.5, "#2b1f6b"); g.addColorStop(1, "#1a1f5a");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.font = "bold 150px Fredoka, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#ffc93c"; c.fillText("VOCA LEAGUE · POLYSEMY OPEN", w / 2, h / 2 + 8);
  });
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.25), new THREE.MeshStandardMaterial({ map: bannerTex, emissive: "#ffffff", emissiveMap: bannerTex, emissiveIntensity: 0.9 }));
  ban.position.set(0, 7.5, 26); ban.scale.setScalar(0.8); ban.rotation.y = Math.PI; scene.add(ban);
  const ledTex = canvasTex(1024, 64, (c, w, h) => {
    c.fillStyle = "#04060f"; c.fillRect(0, 0, w, h);
    c.font = "bold 44px Fredoka, Arial, sans-serif"; c.textBaseline = "middle";
    for (let i = 0; i < 3; i++) { c.fillStyle = ["#3ddc97", "#ffc93c", "#5aa9ff"][i]; c.fillText(["VOCA LEAGUE", "MEANING MATTERS", "SMASH THE WORD"][i], 20 + i * 345, h / 2 + 2); }
  });
  ledTex.wrapS = THREE.RepeatWrapping; ledTex.repeat.set(2, 1);
  const ledMat = new THREE.MeshStandardMaterial({ color: "#000", emissive: "#fff", emissiveMap: ledTex, emissiveIntensity: 2.2 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 0.12), ledMat); led.position.set(0, 0.4, 16.2); scene.add(led);
  [-1, 1].forEach((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 14), ledMat); m.position.set(s * 6.2, 0.4, 8.5); scene.add(m); });

  // 네트
  const netTex = canvasTex(1024, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(20,20,26,1)"; c.lineWidth = 2;
    for (let x = 0; x <= w; x += 9) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 0.76), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, color: "#222" }));
  net.position.set(0, 1.17, 6.7); scene.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.05, 0.015), new THREE.MeshStandardMaterial({ color: "#f5f5f5", roughness: 0.4 }));
  tape.position.set(0, 1.55, 6.7); tape.castShadow = true; scene.add(tape);
  const postMat = new THREE.MeshStandardMaterial({ color: "#d9dde8", metalness: 0.8, roughness: 0.3 });
  [-1, 1].forEach((s) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 12), postMat); p.position.set(s * 3.1, 0.775, 6.7); p.castShadow = true; scene.add(p);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 20), postMat); b.position.set(s * 3.1, 0.03, 6.7); scene.add(b); });

  return {
    update(T, dt, cheer) {
      ledTex.offset.x = (ledTex.offset.x + dt * 0.05) % 1;
      for (let i = 0; i < seats.length; i++) {
        const p = seats[i];
        const j = cheer > 0 ? Math.max(0, Math.sin(T * 9 + phase[i])) * 0.28 * Math.min(1, cheer) : Math.sin(T * 1.5 + phase[i]) * 0.015;
        M.makeTranslation(p.x, p.y + j, p.z); crowd.setMatrixAt(i, M);
      }
      crowd.instanceMatrix.needsUpdate = true;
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
  const frameMat = new THREE.MeshStandardMaterial({ color: frameCol, metalness: 0.4, roughness: 0.3, emissive: frameCol, emissiveIntensity: 0.15 });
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
  const racket = makeRacket("#e8404f"); racket.position.y = -0.27; racket.rotation.x = 0.2; R.el.add(racket);
  return { root, body, legs, R, L, head };
}

function animPlayer(P, T, s) {
  P.root.position.x = s.x;
  const bob = Math.abs(Math.sin(T * 5)) * 0.03;
  P.body.position.y = bob - s.lunge * 0.3 + (s.cheer > 0 ? Math.abs(Math.sin(T * 10)) * 0.18 * Math.min(1, s.cheer) : 0);
  P.body.rotation.z = -s.lunge * 0.5 * (s.lungeDir || 1);
  P.body.rotation.x = s.sad > 0 ? 0.3 * Math.min(1, s.sad) : 0;
  P.legs[0].rotation.x = Math.sin(T * 5) * 0.12 + s.lunge * 0.6; P.legs[1].rotation.x = -Math.sin(T * 5) * 0.12 - s.lunge * 0.4;
  // 라켓 팔: 대기(위로 든 자세) → 스윙
  const sw = s.swing > 0 ? Math.sin((1 - s.swing) * Math.PI) : 0;
  if (s.cheer > 0) { P.R.sh.rotation.set(0, 0, 2.8); P.L.sh.rotation.set(0, 0, -2.8); P.R.el.rotation.x = 0; }
  else {
    P.R.sh.rotation.set(-2.2 + sw * 2.4 - s.lunge * 0.4, 0, 0.3 + s.lunge * 0.9);
    P.R.el.rotation.x = -0.6 + sw * 0.5;
    P.L.sh.rotation.set(-0.6, 0, -0.35); P.L.el.rotation.x = -0.6;
  }
}

function makeShuttle() {
  const g = new THREE.Group();
  const S = 2.3;
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.028 * S, 20, 14), new THREE.MeshStandardMaterial({ color: "#fafafa", roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.15 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.027 * S, 0.006 * S, 8, 24), new THREE.MeshStandardMaterial({ color: "#e8404f" }));
  band.position.z = -0.012 * S;
  const featherTex = canvasTex(256, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { const x = (i / 16) * w; const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(255,255,255,.98)"); gr.addColorStop(1, "rgba(235,238,250,.9)"); c.fillStyle = gr; c.beginPath(); c.moveTo(x + 2, h); c.lineTo(x + w / 32, 0); c.lineTo(x + w / 16 - 2, h); c.fill(); c.fillStyle = "rgba(160,170,200,.8)"; c.fillRect(x + w / 32 - 1, 0, 2, h); }
  });
  const skirtGeo = new THREE.CylinderGeometry(0.065 * S, 0.025 * S, 0.075 * S, 24, 1, true);
  skirtGeo.rotateX(Math.PI / 2); skirtGeo.translate(0, 0, -0.06 * S);
  const skirt = new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({ map: featherTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0.12 }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffe6a0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(0.42, 0.42, 1);
  g.add(cork, band, skirt, glow);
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
  const spawn = (p, v, c, l) => { const i = si = (si + 1) % SN; sp[i * 3] = p.x; sp[i * 3 + 1] = p.y; sp[i * 3 + 2] = p.z; sv[i].copy(v); base[i].set(c); life[i] = l; };

  return {
    trailReset(p) { hist.length = 0; if (p) hist.push(p.clone()); },
    trailPush(p, on) { if (on) hist.unshift(p.clone()); else if (hist.length) hist.pop(); if (hist.length > TN) hist.length = TN; },
    burst(p, n, cols, speed) { for (let k = 0; k < n; k++) { const v = V3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random())); spawn(p, v, cols[k % cols.length], 0.6 + Math.random() * 0.5); } },
    update(rdt, dt, slow, confetti) {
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

export { makeShuttle, makeRacket };
