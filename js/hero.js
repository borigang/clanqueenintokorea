// 첫 화면 3D 장면: 세 게임의 상징(톱니·셔틀콕·도장)이 떠다니는 무대
import { THREE, V3, makeRenderer, studioEnv, applyHDR, makeComposer, gearGeometry, MAT, makeStamp, glowTex, disposeScene, perfGuard, canvasTex } from "./gfx.js";
import { makeRacket } from "./games/badminton.js";

// 첫 화면용 셔틀콕: 코르크가 아래, 깃털이 위로 펼쳐진 모양 (높이 약 1.3)
function heroShuttle() {
  const g = new THREE.Group();
  const N = 16, R0 = 0.2, R1 = 0.5, H = 0.8, Y0 = 0.08;
  // 깃털: 위쪽이 둥근 물결 모양으로 끝나는 치마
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
  // 코르크: 아래는 둥글고 위는 평평
  const corkMat = new THREE.MeshStandardMaterial({ color: "#fbfbf8", roughness: 0.45, emissive: "#ffffff", emissiveIntensity: 0.12 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), corkMat);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 32), corkMat); neck.position.y = 0.05;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 32, 1, true), new THREE.MeshStandardMaterial({ color: "#e8404f", roughness: 0.4, side: THREE.DoubleSide }));
  band.position.y = 0.06;
  g.add(skirt, dome, neck, band);
  return g;
}

export function mountHero(host) {
  const cv = document.createElement("canvas");
  host.append(cv);
  const renderer = makeRenderer(cv);
  const scene = new THREE.Scene();
  scene.background = null;
  renderer.setClearColor(0x000000, 0);
  studioEnv(renderer, scene, 0.45);
  applyHDR(renderer, scene, "studio_small_09", 0.5);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.2, 9);
  const PP = makeComposer(renderer, scene, camera, { bloom: [0.4, 0.5, 0.9] });
  PP.u.uVig.value = 0; PP.u.uGrain.value = 0; PP.u.uCA.value = 0.001;
  scene.background = new THREE.Color("#0b1020");

  scene.add(new THREE.HemisphereLight("#9fb2ff", "#1a0d20", 0.6));
  const key = new THREE.DirectionalLight("#fff0d8", 1.3); key.position.set(-3, 4, 5); scene.add(key);
  const pink = new THREE.PointLight("#ff5a8a", 20, 14, 2); pink.position.set(4, -1, 3); scene.add(pink);
  const teal = new THREE.PointLight("#3ddc97", 16, 14, 2); teal.position.set(-4, -1.5, 2); scene.add(teal);

  // 톱니 (초급)
  const gear = new THREE.Group();
  const g1 = new THREE.Mesh(gearGeometry({ r: 1, teeth: 40, depth: 0.16, tooth: 0.12, hub: 0.25, spokes: 5, spokeW: 0.14, rim: 0.16 }), MAT.gold());
  const g2 = new THREE.Mesh(gearGeometry({ r: 0.55, teeth: 22, depth: 0.16, tooth: 0.1, hub: 0.18, spokes: 4, spokeW: 0.1, rim: 0.1 }), MAT.rose());
  g2.position.set(1.45, 0, 0.35);
  const jw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 12), MAT.ruby()); jw.position.y = 0.12; jw.scale.y = 0.5;
  gear.add(g1, g2, jw); gear.rotation.x = 1.15; gear.position.set(-2.0, 0.3, 0); gear.scale.setScalar(0.75);
  scene.add(gear);

  // 셔틀콕 + 라켓 (중급)
  const shuttle = new THREE.Group(); const sc = heroShuttle(); shuttle.add(sc); shuttle.position.set(0.05, 0.95, 0.6); scene.add(shuttle);
  const racket = makeRacket("#ffc93c"); racket.scale.setScalar(3.4); racket.position.set(1.0, -0.95, -0.6); racket.rotation.set(0.2, 0.45, 0.55); scene.add(racket);

  // 도장 (고급)
  const stamp = makeStamp("거짓", "#d1262c"); stamp.scale.setScalar(1.3); stamp.position.set(2.05, -0.2, 0); stamp.rotation.set(0.5, -0.5, -0.3); scene.add(stamp);

  // 별가루
  const N = 220, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([(Math.random() - 0.5) * 16, (Math.random() - 0.5) * 8, -2 - Math.random() * 8], i * 3);
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.09, map: glowTex(), color: "#c9d4ff", transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(stars);

  let px = 0, py = 0;
  const onMove = (e) => { const r = host.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width - 0.5) * 2; py = ((e.clientY - r.top) / r.height - 0.5) * 2; };
  addEventListener("pointermove", onMove);

  function resize() {
    const r = host.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    PP.composer.setPixelRatio(renderer.getPixelRatio()); PP.composer.setSize(r.width, r.height);
    camera.aspect = r.width / r.height;
    camera.position.z = r.width / r.height < 1.2 ? 11.5 : 9;
    camera.updateProjectionMatrix(); PP.u.uAspect.value = camera.aspect;
  }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  const perf = perfGuard(renderer, [PP.composer]);
  let raf = 0, alive = true, T = 0, last = performance.now();
  function frame() {
    if (!alive) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    if (!document.hidden) {
      g1.rotation.y += dt * 0.6; g2.rotation.y -= dt * 0.6 * (40 / 22);
      gear.position.y = 0.4 + Math.sin(T * 1.1) * 0.15;
      shuttle.position.y = 0.95 + Math.sin(T * 1.4 + 1) * 0.16; shuttle.rotation.set(0.35 + Math.sin(T * 0.9) * 0.08, 0, -0.35 + Math.sin(T * 0.7) * 0.06); sc.rotation.y = T * 0.9;
      racket.rotation.z = 0.55 + Math.sin(T * 0.9) * 0.06;
      stamp.position.y = -0.2 + Math.abs(Math.sin(T * 1.3)) * 0.3; stamp.rotation.y = -0.5 + Math.sin(T * 0.7) * 0.2;
      stars.rotation.y = T * 0.02;
      camera.position.x += (px * 0.5 - camera.position.x) * dt * 2; camera.position.y += (0.2 - py * 0.3 - camera.position.y) * dt * 2;
      camera.lookAt(0, 0, 0);
      perf(dt);
      PP.composer.render();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", onMove); disposeScene(scene); PP.composer.dispose?.(); renderer.dispose(); cv.remove(); };
}
