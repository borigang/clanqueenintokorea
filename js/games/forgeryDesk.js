// 🔴 거짓 단어 감별소 — 3D 감정 책상(배경) + 3D 도장(전경)
import { THREE, V3, makeRenderer, studioEnv, applyHDR, applyPBR, makeComposer, canvasTex, glowTex, makeStamp, disposeScene, perfGuard, shadowSize } from "../gfx.js";
import { ease, clamp, lerp } from "../util.js";

export function createDesk(bgCanvas, fxCanvas) {
  // ── 배경: 책상 ──
  const renderer = makeRenderer(bgCanvas, { shadows: true });
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0c0708");
  studioEnv(renderer, scene, 0.25);
  applyHDR(renderer, scene, "photo_studio_loft_hall", 0.3);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  const CAM = V3(0, 11, 3.2);
  camera.position.copy(CAM); camera.lookAt(0, 0, 0.2);
  const PP = makeComposer(renderer, scene, camera, { bloom: [0.35, 0.5, 0.85] });
  PP.u.uVig.value = 0.75; PP.u.uGrain.value = 0.035;

  // 마호가니 책상
  const wood = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = "#3b1a10"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      c.strokeStyle = `rgba(${Math.random() < 0.5 ? "20,6,2" : "110,45,22"},${0.15 + Math.random() * 0.25})`;
      c.lineWidth = 1 + Math.random() * 3; c.beginPath();
      const y = Math.random() * h; c.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) c.lineTo(x, y + Math.sin(x / 140 + i) * 10 + Math.random() * 3);
      c.stroke();
    }
  }, { repeat: [2, 2] });
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.3 }));
  desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; scene.add(desk);
  applyPBR(desk.material, "wood_table_001", { repeat: [4, 4], normal: 0.8 }).then((m) => { if (m) { m.color.set("#8a5a44"); m.clearcoatRoughness = 0.18; } });
  // 가죽 패드
  const leather = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = "#123a2a"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "60,110,80"},.08)`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    c.strokeStyle = "#c9a44e"; c.lineWidth = 8; c.strokeRect(30, 30, w - 60, h - 60);
    c.lineWidth = 2; c.strokeRect(48, 48, w - 96, h - 96);
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.04, 9.2), new THREE.MeshStandardMaterial({ map: leather, roughness: 0.75 }));
  pad.position.set(0, 0.02, 0.3); pad.receiveShadow = true; scene.add(pad);
  applyPBR(pad.material, "fabric_leather_02", { repeat: [3, 4], normal: 1.2, map: false });

  // 서류 더미
  const oldPaper = canvasTex(512, 700, (c, w, h) => {
    c.fillStyle = "#e8dcc0"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(120,90,50,${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 4, 4); }
    c.fillStyle = "rgba(60,40,20,.35)"; for (let y = 80; y < h - 40; y += 26) c.fillRect(40, y, w - 80 - Math.random() * 120, 6);
    c.strokeStyle = "rgba(180,30,30,.5)"; c.lineWidth = 6; c.strokeRect(w - 170, h - 150, 120, 80);
  });
  [[-1.2, 0.07, -0.2, 0.12], [0.9, 0.09, 0.5, -0.09], [-0.3, 0.11, 0.1, 0.04]].forEach(([x, y, z, r]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.01, 6.3), new THREE.MeshStandardMaterial({ map: oldPaper, roughness: 0.9 }));
    p.position.set(x, y, z); p.rotation.y = r; p.castShadow = true; p.receiveShadow = true; scene.add(p);
  });

  // 뱅커스 램프 (왼쪽 위)
  const brass = new THREE.MeshStandardMaterial({ color: "#d8b05a", metalness: 1, roughness: 0.25 });
  const lamp = new THREE.Group(); lamp.position.set(-3.6, 0, -4.4); scene.add(lamp);
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.2, 40), brass); lb.position.y = 0.1; lb.castShadow = true;
  const ls = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 16), brass); ls.position.y = 1.3; ls.castShadow = true;
  const shadeGeo = new THREE.CylinderGeometry(0.75, 0.75, 2.6, 40, 1, true, 0, Math.PI); shadeGeo.rotateZ(Math.PI / 2);
  const shade = new THREE.Mesh(shadeGeo, new THREE.MeshPhysicalMaterial({ color: "#0f6b3a", roughness: 0.15, clearcoat: 1, side: THREE.DoubleSide, emissive: "#0a4a28", emissiveIntensity: 0.4 }));
  shade.position.set(0.6, 2.5, 0.6); shade.rotation.y = -0.6; shade.castShadow = true;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12), new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#ffd28a", emissiveIntensity: 5 }));
  bulb.position.set(0.6, 2.2, 0.6);
  lamp.add(lb, ls, shade, bulb);
  const spot = new THREE.SpotLight("#ffd9a0", 95, 30, 0.7, 0.8, 1.5);
  spot.position.set(-2.8, 6.5, -3.6); spot.target.position.set(0.4, 0, 0.8);
  spot.castShadow = true; spot.shadow.mapSize.set(shadowSize(1024), shadowSize(1024)); spot.shadow.bias = -0.0004; spot.shadow.radius = 4;
  scene.add(spot, spot.target);
  scene.add(new THREE.HemisphereLight("#5a6aa0", "#2a120a", 0.25));
  const fill = new THREE.PointLight("#ff9a5a", 6, 14, 2); fill.position.set(4, 3, 4); scene.add(fill);

  // 돋보기 (오른쪽 아래)
  const mag = new THREE.Group(); mag.position.set(3.4, 0.18, 4.6); mag.rotation.y = -0.7; scene.add(mag);
  const rimM = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 16, 60), brass); rimM.rotation.x = Math.PI / 2; rimM.castShadow = true;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.05, 48), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0, transmission: 1, thickness: 0.4, ior: 1.5, transparent: true, opacity: 0.6 }));
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 1.4, 8, 16), new THREE.MeshPhysicalMaterial({ color: "#2a120a", roughness: 0.3, clearcoat: 1 }));
  handle.rotation.z = Math.PI / 2; handle.position.x = 1.95; handle.castShadow = true;
  mag.add(rimM, glass, handle);

  // 인주함 + 만년필 + 밀랍 인장
  const inkBox = new THREE.Group(); inkBox.position.set(3.5, 0, -3.8); inkBox.rotation.y = 0.3; scene.add(inkBox);
  const ib = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.25, 40), new THREE.MeshPhysicalMaterial({ color: "#1a1a1e", metalness: 0.6, roughness: 0.3, clearcoat: 1 })); ib.position.y = 0.125; ib.castShadow = true;
  const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.02, 40), new THREE.MeshStandardMaterial({ color: "#b5121b", roughness: 0.9 })); ink.position.y = 0.26;
  inkBox.add(ib, ink);
  const pen = new THREE.Group(); pen.position.set(-3.7, 0.1, 3.2); pen.rotation.y = 0.9; scene.add(pen);
  const pb = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 2.2, 8, 16), new THREE.MeshPhysicalMaterial({ color: "#0b0b0d", clearcoat: 1, roughness: 0.15 })); pb.rotation.z = Math.PI / 2; pb.castShadow = true;
  const pc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.25, 16), brass); pc.rotation.z = Math.PI / 2; pc.position.x = 0.5;
  const nib = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 16), brass); nib.rotation.z = Math.PI / 2; nib.position.x = -1.35;
  pen.add(pb, pc, nib);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 24), new THREE.MeshPhysicalMaterial({ color: "#9a0f18", roughness: 0.4, clearcoat: 0.6 }));
  seal.position.set(2.6, 0.17, 1.6); seal.castShadow = true; scene.add(seal);

  // 빛 속 먼지
  const DN = 140, dp = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) dp.set([(Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 9], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.06, map: glowTex(), color: "#ffe2b0", transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ── 전경: 도장 ──
  const fxR = makeRenderer(fxCanvas, { alpha: true, shadows: false });
  fxR.setClearColor(0x000000, 0);
  const fxScene = new THREE.Scene();
  studioEnv(fxR, fxScene, 0.35);
  applyHDR(fxR, fxScene, "photo_studio_loft_hall", 0.35);
  fxScene.add(new THREE.HemisphereLight("#fff3dc", "#3a2010", 0.55));
  const sun = new THREE.DirectionalLight("#fff0d0", 1.5); sun.position.set(-3, 8, 4); fxScene.add(sun);
  const fxCam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  fxCam.position.set(0, 20, 0); fxCam.up.set(0, 0, -1); fxCam.lookAt(0, 0, 0);
  const stamps = { red: makeStamp("거짓", "#d1262c"), gray: makeStamp("진실", "#6b6b6b") };
  Object.values(stamps).forEach((s) => { s.visible = false; fxScene.add(s); });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ map: glowTex(), color: "#000", transparent: true, opacity: 0, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; fxScene.add(shadow);
  let act = null;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(V3(0, 1, 0), 0), hit = V3(0, 0, 0);

  let W = 1, H = 1;
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false); PP.composer.setPixelRatio(renderer.getPixelRatio()); PP.composer.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix(); PP.u.uAspect.value = W / H;
    fxR.setSize(W, H, false); fxCam.aspect = W / H; fxCam.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();

  const perf = perfGuard(renderer, [PP.composer]), perfFx = perfGuard(fxR);
  let raf = 0, alive = true, last = performance.now(), T = 0, pulse = 0;
  const pulseCol = new THREE.Color("#ffd9a0"), baseCol = new THREE.Color("#ffd9a0");
  function frame() {
    if (!alive) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    // 배경
    spot.intensity = 95 * (0.97 + Math.sin(T * 13) * 0.01 + Math.sin(T * 2.1) * 0.02) * (1 + pulse * 0.4);
    spot.color.copy(baseCol).lerp(pulseCol, pulse); pulse = Math.max(0, pulse - dt * 1.2);
    camera.position.set(CAM.x + Math.sin(T * 0.2) * 0.25, CAM.y, CAM.z + Math.cos(T * 0.17) * 0.2);
    camera.lookAt(0, 0, 0.2);
    for (let i = 0; i < DN; i++) { dp[i * 3 + 1] += dt * 0.08; dp[i * 3] += Math.sin(T + i) * dt * 0.02; if (dp[i * 3 + 1] > 5) dp[i * 3 + 1] = 0; }
    dg.attributes.position.needsUpdate = true;
    PP.u.uTime.value = T;
    perf(dt); PP.composer.render();
    // 전경 도장
    if (act) {
      const k = (now - act.t0) / 1000;
      const s = act.stamp;
      const IMP = 0.2;
      let y, tilt, sq = 1, op = 1;
      if (k < IMP) { const e = ease.out ? Math.pow(k / IMP, 2.2) : k / IMP; y = lerp(7, 0, e); tilt = lerp(0.5, 0, e); }
      else if (k < 0.42) { y = 0; tilt = 0; sq = 1 - Math.sin(((k - IMP) / 0.22) * Math.PI) * 0.12; }
      else { const e = ease.inOut(clamp((k - 0.42) / 0.45, 0, 1)); y = lerp(0, 8, e); tilt = lerp(0, -0.4, e); op = 1 - e; }
      if (k >= IMP && !act.hit) { act.hit = true; act.onImpact?.(); }
      s.position.set(act.p.x, y, act.p.z); s.rotation.set(tilt, act.rot, tilt * 0.5); s.scale.set(act.sc, act.sc * sq, act.sc);
      shadow.position.set(act.p.x + y * 0.08, 0.001, act.p.z + y * 0.05);
      shadow.scale.setScalar(act.sc * (1.6 + y * 0.15)); shadow.material.opacity = 0.55 * (1 - y / 8) * op;
      perfFx(dt); fxR.render(fxScene, fxCam);
      if (k > 0.9) { s.visible = false; shadow.material.opacity = 0; fxR.render(fxScene, fxCam); act.done?.(); act = null; }
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    stamp(x, y, kind, onImpact) {
      return new Promise((done) => {
        Object.values(stamps).forEach((s) => (s.visible = false));
        ray.setFromCamera({ x: (x / W) * 2 - 1, y: -(y / H) * 2 + 1 }, fxCam);
        ray.ray.intersectPlane(plane, hit);
        // 화면에서 약 90px 크기가 되도록
        const worldPerPx = (2 * Math.tan(THREE.MathUtils.degToRad(fxCam.fov / 2)) * fxCam.position.y) / H;
        const st = stamps[kind] || stamps.red; st.visible = true;
        act = { stamp: st, p: hit.clone(), t0: performance.now(), sc: (108 * worldPerPx) / 0.66, rot: (Math.random() - 0.5) * 0.3, onImpact, done, hit: false };
      });
    },
    pulse(color) { pulseCol.set(color); pulse = 1; },
    dispose() { alive = false; cancelAnimationFrame(raf); removeEventListener("resize", resize); disposeScene(scene); disposeScene(fxScene); PP.composer.dispose?.(); renderer.dispose(); fxR.dispose(); },
  };
}
