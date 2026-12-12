import { el, $, $$, esc, sfx, unlockAudio, isMuted, setMuted, gradeOf, fmtTime, wait, buzz, gclock } from "./util.js";
import { net, initNet, createRoom, submitScore, watchScores, myScoreId, deleteScore, resetScores, canManage, watchRoom, claimRoomAdmin, deleteRoomScore, resetRoom, logPlay, fetchPlays, resetPlays } from "./net.js";

// 화질 설정 (gfx.js와 같은 저장 키)
const lowQ = () => { try { return localStorage.getItem("vl-quality") === "low" || !!sessionStorage.getItem("vl-autolow"); } catch { return false; } };
const Q_LABEL = { auto: "화질 자동", high: "화질 높음", low: "화질 낮음" };
const qPref = () => { try { return localStorage.getItem("vl-quality") || "auto"; } catch { return "auto"; } };

let heroReady = Promise.resolve();
const STAGES = {
  clock: {
    lv: "초급", color: "green", emoji: "🕰️", name: "시간을 맞추는 시계공", theme: "시제와 동사 형태",
    load: () => load3d("clock", "clock2d"),
    rules: [
      "멈춘 시계 속 문장의 빈칸에 들어갈 동사 형태를 고르세요.",
      "맞히면 시곗바늘이 그 시제에 맞게 돌아갑니다.",
      "틀리면 문장 속 단서와 해설이 나옵니다.",
      "시계 15개를 고치면 클리어. 제한 시간은 1~5번 26초, 6~10번 25초, 11~14번 24초, 보스 29초입니다.",
    ],
  },
  bad: {
    lv: "중급", color: "yellow", emoji: "🏸", name: "다의어 배드민턴", theme: "고등 다의어",
    load: () => load3d("badminton", "badminton2d"),
    rules: [
      "상대가 친 셔틀콕이 날아오면 화면이 느려집니다.",
      "문장 속 단어의 뜻을 세 개 중에서 고르면 받아칩니다.",
      "틀리거나 시간이 지나면 상대가 점수를 얻습니다.",
      "7점을 먼저 내면 승리. 한 판에 여러 단어가 한 문제씩 나옵니다.",
      "점수가 오를수록 고르는 시간이 23초에서 20초로 줄어듭니다.",
    ],
  },
  forge: {
    lv: "고급", color: "red", emoji: "🔍", name: "거짓 단어 감별소", theme: "문맥상 적절하지 않은 낱말",
    load: () => import("./games/forgery.js"),
    rules: [
      "지문의 밑줄 친 단어 중 반의어로 바뀐 거짓 단어를 찾아 도장을 찍으세요.",
      "찾은 뒤 원래 단어까지 골라야 점수를 다 받습니다.",
      "맞게 쓰인 단어에 도장을 찍으면 10초가 줄어듭니다.",
      "지문은 7개. 1~3번 75초, 4~6번 65초, 마지막 보스 지문은 85초이고 거짓 단어가 1개 또는 2개입니다.",
    ],
  },
};
const ORDER = ["clock", "bad", "forge"];
// 3D 버전을 우선 불러오고, WebGL이 없거나 실패하면 2D 버전으로
function load3d(name, fallback) {
  const fb = () => import(`./games/${fallback}.js`);
  if (!hasWebGL()) return fb();
  return import(`./games/${name}.js`).catch((e) => { console.warn("3D 로드 실패 → 2D", e); return fb(); });
}
function hasWebGL() { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } }

const app = $("#app");
let cleanup = null;
// 학생 정보: 반(학년-반) + 이름. 랭킹은 같은 반끼리만 비교
const nick = () => localStorage.getItem("vl.name") || "";
const MAX_CLS = 11; // 1학년 1~11반
if (+(localStorage.getItem("vl.cls") || "").split("-")[1] > MAX_CLS) localStorage.removeItem("vl.cls");
// 반 링크(이름이 "1학년 N반"인 반)로 들어오면 반이 고정됨
const roomCls = () => { const m = /^1학년\s*(\d{1,2})반$/.exec(net.roomName || ""); return net.mode === "cloud" && net.roomId && m && +m[1] >= 1 && +m[1] <= MAX_CLS ? `1-${+m[1]}` : ""; };
const myCls = () => roomCls() || localStorage.getItem("vl.cls") || "";
const clsLabel = (c) => { const [g, k] = (c || "").split("-"); return g && k ? `${g}학년 ${k}반` : ""; };
// 1학년 전용: 예전에 다른 학년으로 저장된 값은 1학년 같은 반으로 옮김
if (/^[23]-/.test(localStorage.getItem("vl.cls") || "")) localStorage.setItem("vl.cls", "1-" + localStorage.getItem("vl.cls").split("-")[1]);
if (!localStorage.getItem("vl.name") && localStorage.getItem("vl.nick")) localStorage.setItem("vl.name", localStorage.getItem("vl.nick").slice(0, 10)); // 예전 닉네임 이어받기
const bests = () => { try { return JSON.parse(localStorage.getItem("vl.best")) || {}; } catch { return {}; } };

// ── 홈 ──
let heroOff = null;
function disposeHero() { if (heroOff) { try { heroOff(); } catch (e) {} heroOff = null; } }
function home() {
  stopGame(); disposeHero();
  const b = bests();
  const roomChip = net.mode === "cloud" && net.roomId
    ? `<span class="chip live"><i></i>${esc(net.roomName)} 실시간 랭킹</span>`
    : net.mode === "cloud" ? `<span class="chip">반 링크로 들어오면 반 랭킹에 참여합니다</span>` : `<span class="chip">이 기기에만 기록 저장</span>`;
  app.innerHTML = "";
  const s = el("section", { class: "screen home" });
  s.innerHTML = `
    <div class="topbar">${roomChip}<button class="icon-btn q-btn" id="qual" aria-label="화질">${Q_LABEL[qPref()] || Q_LABEL.auto}</button><button class="icon-btn" id="mute" aria-label="소리">${isMuted() ? "🔇" : "🔊"}</button></div>
    <div class="hero" id="hero">
      <header class="logo">
        <div class="logo-en">VOCA<span>LEAGUE</span></div>
        <h1>보카 리그</h1>
        <p>같은 반 친구들과 겨루는 영어 게임</p>
      </header>
    </div>
    <div class="who">
      ${roomCls() ? `<div class="nick cls locked"><span>반</span><b class="grade-fixed">${clsLabel(roomCls())}</b><small>반 링크로 접속해 바꿀 수 없습니다</small></div>` : `<div class="nick cls"><span>반</span>
        <b class="grade-fixed">1학년</b>
        <select id="klass" aria-label="반"><option value="">반</option>${Array.from({ length: MAX_CLS }, (_, i) => i + 1).map((k) => `<option value="${k}" ${myCls().split("-")[1] == k ? "selected" : ""}>${k}반</option>`).join("")}</select>
      </div>`}
      <label class="nick"><span>이름</span><input id="nick" maxlength="10" placeholder="예) 김보카" autocomplete="off" value="${esc(nick())}"></label>
    </div>
    <div class="cards" id="cards"></div>
    <div class="home-actions">
      <button class="btn rank" id="rank">반 랭킹</button>
    </div>
    <button class="teacher-link" id="teacher">선생님 메뉴</button>
    ${net.error ? `<p class="warn">${esc(net.error)}</p>` : ""}`;
  app.append(s);
  const cards = $("#cards", s);
  ORDER.forEach((k, i) => {
    const st = STAGES[k], best = b[k];
    cards.append(el("button", { class: `card c-${st.color}`, style: { animationDelay: i * 90 + "ms" }, onclick: () => go(k) },
      el("div", { class: "card-art", html: art(k) }),
      el("div", { class: "card-body" },
        el("span", { class: "lv" }, st.lv),
        el("b", {}, st.name),
        el("small", {}, st.theme),
        best ? el("span", { class: "best" }, `최고 ${best.score.toLocaleString()}점 (${best.grade})`) : null),
      el("span", { class: "card-go" }, "▶")));
  });
  $("#nick", s).addEventListener("input", (e) => localStorage.setItem("vl.name", e.target.value.trim().slice(0, 10)));
  const saveCls = () => { const k = $("#klass", s).value; localStorage.setItem("vl.cls", k ? `1-${k}` : ""); };
  if ($("#klass", s)) $("#klass", s).onchange = saveCls;
  s.querySelectorAll(".who input, .who select").forEach((i) => i.addEventListener(i.tagName === "INPUT" ? "input" : "change", () => i.closest(".nick").classList.remove("need")));
  $("#qual", s).onclick = (e) => {
    const order = ["auto", "high", "low"], next = order[(order.indexOf(qPref()) + 1) % 3];
    try { localStorage.setItem("vl-quality", next); sessionStorage.removeItem("vl-autolow"); } catch {}
    e.target.textContent = Q_LABEL[next];
    toast(next === "auto" ? "화질 자동: 게임이 느려지면 알아서 화질을 낮춥니다" : next === "high" ? "화질 높음: 최신 폰에 맞는 설정입니다" : "화질 낮음: 화면이 끊길 때 쓰세요");
  };
  $("#mute", s).onclick = (e) => { setMuted(!isMuted()); e.target.textContent = isMuted() ? "🔇" : "🔊"; };
  $("#rank", s).onclick = () => ranking();
  $("#teacher", s).onclick = () => teacher();
  if (hasWebGL()) {
    const host = $("#hero", s);
    heroReady = import("./hero.js").then((m) => { if (host.isConnected && !heroOff) { heroOff = m.mountHero(host); host.classList.add("on"); } }).catch((e) => console.warn(e));
  }
}

function go(k) {
  unlockAudio(); sfx.tap();
  const need = (sel, msg) => { const i = $(sel); i.focus(); const box = i.closest(".nick"); box.classList.remove("need"); void box.offsetWidth; box.classList.add("need"); toast(msg); };
  if (!myCls()) return need("#klass", "반을 선택하세요");
  if (!nick()) return need("#nick", "이름을 입력하세요");
  intro(k);
}

// ── 게임 설명 + 카운트다운 ──
// ASSETS는 intro 시점에 계산 (화질 설정 반영)
const ASSETS = {
  clock: () => ["hdr/studio_small_09_512.hdr"],
  bad: () => ["hdr/school_hall_512.hdr", lowQ() ? "hdr/school_hall_bg_2k.jpg" : "hdr/school_hall_bg.jpg", "models/Xbot.glb"],
  forge: () => ["hdr/photo_studio_loft_hall_512.hdr", "tex/wood_table_001_diff.jpg", "tex/wood_table_001_nor_gl.jpg", "tex/wood_table_001_rough.jpg", "tex/fabric_leather_02_nor_gl.jpg", "tex/fabric_leather_02_rough.jpg"],
};
// 게임 설명을 읽는 동안 실사 에셋을 미리 받아 둠
// ── 스테이지 로딩: 3D 엔진 + 에셋을 진행률과 함께 받아 둠 (브라우저 캐시에 남아 게임에서 바로 사용) ──
const stageJobs = {};
function fetchProgress(url, onBytes) {
  return fetch(url).then(async (r) => {
    if (!r.ok) throw new Error(r.status);
    const total = +r.headers.get("content-length") || 0;
    if (!r.body?.getReader) { await r.arrayBuffer(); return; }
    const rd = r.body.getReader(); let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; onBytes(got, total); }
  });
}
function stageLoad(k) {
  if (stageJobs[k]) return stageJobs[k];
  const files = hasWebGL() ? ASSETS[k]() : [];
  const parts = files.map(() => ({ got: 0, total: 400e3 }));
  const mod = { got: 0, total: hasWebGL() ? 700e3 : 50e3 }; // 게임 코드 + three.js
  const job = { got: 0, total: 1, done: false };
  const upd = () => {
    job.got = parts.reduce((a, p) => a + Math.min(p.got, p.total), 0) + mod.got;
    job.total = parts.reduce((a, p) => a + p.total, 0) + mod.total;
  };
  const pf = files.map((f, i) => fetchProgress(new URL("../assets/" + f, import.meta.url).href, (g, t) => { if (t) parts[i].total = t; parts[i].got = g; upd(); })
    .catch(() => {}).finally(() => { parts[i].got = parts[i].total; upd(); }));
  const pm = STAGES[k].load().catch(() => {}).finally(() => { mod.got = mod.total; upd(); });
  upd();
  job.promise = Promise.all([...pf, pm]).then(() => { job.done = true; });
  return (stageJobs[k] = job);
}
const LOAD_MSG = { clock: "시계를 준비하는 중", bad: "코트를 준비하는 중", forge: "지문을 준비하는 중" };
const TIPS = {
  clock: [
    "as soon as, until, if 뒤에서는 미래의 일도 현재형으로 씁니다.",
    "yesterday, ago가 있거나 When으로 묻는 문장에는 현재완료를 쓰지 않습니다.",
    "had p.p.는 기준이 되는 과거보다 더 앞선 일에 씁니다.",
    "I wish 뒤의 과거형은 지금과 반대되는 소망, had p.p.는 과거와 반대되는 소망입니다.",
    "must have p.p.는 '~했음이 틀림없다', should have p.p.는 '~했어야 했다'라는 뜻입니다.",
    "주어가 동작을 받는 쪽이면 수동태를 먼저 떠올려 보세요.",
  ],
  bad: [
    "먼저 품사를 보세요. 명사인지 동사인지에 따라 뜻이 달라집니다.",
    "뒤에 오는 전치사도 단서입니다. account for는 '차지하다', subject to는 '~받기 쉬운'.",
    "주어가 사람인지 사물인지 보면 뜻을 좁힐 수 있습니다.",
    "연속으로 맞히면 점프 스매시가 나갑니다.",
    "점수가 오를수록 고르는 시간이 짧아집니다.",
  ],
  forge: [
    "but, however, instead 뒤에서는 글의 흐름이 바뀝니다.",
    "근거가 되는 구절을 먼저 찾고, 밑줄 단어를 반대말로 바꿔 읽어 보세요.",
    "거짓 단어는 대부분 원래 단어의 반의어입니다.",
    "맞게 쓰인 단어에 도장을 찍으면 10초가 줄어듭니다. 확실할 때만 찍으세요.",
    "보스 지문에는 거짓 단어가 1개일 수도, 2개일 수도 있습니다.",
  ],
};
async function loading(k) {
  const job = stageLoad(k);
  if (job.done) return;
  const st = STAGES[k], tips = [...TIPS[k]].sort(() => Math.random() - 0.5);
  const o = el("div", { class: `loader c-${st.color}` });
  o.innerHTML = `<div class="ld-art">${art(k)}</div>
    <span class="lv">${st.lv}</span><b class="ld-title">${st.name}</b>
    <p class="ld-sub">${LOAD_MSG[k]}</p>
    <div class="ld-bar"><i></i></div><div class="ld-pct">0%</div>
    <div class="ld-tip"><small>TIP</small><p></p></div>
    <button class="btn ghost ld-skip hidden">기다리지 않고 시작</button>`;
  document.body.append(o);
  const bar = o.querySelector(".ld-bar i"), pct = o.querySelector(".ld-pct"), tipP = o.querySelector(".ld-tip p"), skip = o.querySelector(".ld-skip");
  let ti = 0; const showTip = () => { tipP.innerHTML = tips[ti++ % tips.length]; tipP.classList.remove("in"); void tipP.offsetWidth; tipP.classList.add("in"); };
  showTip(); const tipT = setInterval(showTip, 2800);
  let shown = 0, raf = 0;
  const draw = () => {
    const target = job.done ? 1 : Math.min(0.99, job.got / job.total);
    shown += (target - shown) * 0.12;
    bar.style.width = (shown * 100).toFixed(1) + "%"; pct.textContent = Math.floor(shown * 100) + "%";
    raf = requestAnimationFrame(draw);
  };
  draw();
  const t0 = performance.now();
  const skipT = setTimeout(() => skip.classList.remove("hidden"), 10000);
  await Promise.race([job.promise, new Promise((r) => (skip.onclick = r))]);
  await wait(Math.max(0, 700 - (performance.now() - t0))); // 너무 빨리 깜빡이지 않게
  shown = 1; bar.style.width = "100%"; pct.textContent = "100%"; cancelAnimationFrame(raf);
  clearInterval(tipT); clearTimeout(skipT);
  await wait(220);
  o.classList.add("out"); await wait(280); o.remove();
}

function intro(k) {
  stageLoad(k);
  const st = STAGES[k];
  const m = modal(`intro c-${st.color}`);
  m.box.innerHTML = `
    <div class="intro-art">${art(k)}</div>
    <span class="lv">${st.lv}</span> <span class="intro-theme">${esc(st.theme)}</span>
    <h2>${st.name}</h2>
    <ul>${st.rules.map((r) => `<li>${r}</li>`).join("")}</ul>
    <div class="score-rule">정답 +100점, 남은 시간 1초당 +10점, 클리어 +500점</div>
    <div class="row"><button class="btn ghost" data-x>뒤로</button><button class="btn primary" data-go>시작</button></div>`;
  m.box.querySelector("[data-x]").onclick = () => m.close();
  m.box.querySelector("[data-go]").onclick = async () => { unlockAudio(); m.close(); await loading(k); await countdown(); play(k); };
}

async function countdown() {
  const c = el("div", { class: "countdown" });
  document.body.append(c);
  for (const n of ["3", "2", "1", "GO!"]) {
    c.innerHTML = `<span>${n}</span>`; n === "GO!" ? sfx.good() : sfx.tick(); await wait(n === "GO!" ? 450 : 600);
  }
  c.remove();
}

async function play(k) {
  stopGame(); disposeHero();
  app.innerHTML = "";
  const root = el("section", { class: "screen game" });
  app.append(root);
  const mod = await STAGES[k].load();
  cleanup = mod.start(root, {
    finish: (r) => { stopGame(false); result(r); },
    quit: () => { gclock.pause(); confirmBox("그만둘까요?", "이번 판 기록은 저장되지 않습니다.", "그만두기").then((ok) => { gclock.resume(); if (ok) home(); }); },
  });
}
function stopGame(clear = true) { if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; } resumeGame(); }

// ── 일시정지: 게임 중 다른 앱으로 가거나 화면이 꺼지면 시간을 멈춤 ──
let pauseOv = null;
function pauseGame() {
  if (!cleanup || pauseOv) return;
  gclock.pause();
  pauseOv = el("div", { class: "pause-ov" }, el("div", { class: "pause-box" },
    el("b", {}, "일시정지"),
    el("p", {}, "게임 화면을 벗어나 있는 동안 시간을 멈췄습니다."),
    el("button", { class: "btn primary", onclick: resumeGame }, "계속하기")));
  document.body.append(pauseOv);
}
function resumeGame() { if (pauseOv) { pauseOv.remove(); pauseOv = null; } gclock.resume(); }
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
addEventListener("pagehide", pauseGame);

// ── 결과 ──
async function result(r) {
  disposeHero();
  const st = STAGES[r.stage];
  const acc = r.total ? r.correct / r.total : 0;
  const grade = gradeOf(acc);
  const res = { ...r, acc, grade, nick: nick(), cls: myCls() };
  const b = bests();
  const newBest = r.score > 0 && (!b[r.stage] || b[r.stage].score < r.score);
  if (newBest) { b[r.stage] = { score: r.score, grade }; localStorage.setItem("vl.best", JSON.stringify(b)); }

  app.innerHTML = "";
  const s = el("section", { class: `screen result c-${st.color}` });
  const lost = r.stage === "bad" && !r.cleared;
  s.innerHTML = `
    <div class="res-top"><span class="lv">${st.lv}</span> ${st.name}</div>
    <div class="res-banner ${lost ? "lose" : ""}">${lost ? "패배" : "STAGE CLEAR"}</div>
    <div class="res-grade g-${grade}">${grade}</div>
    <div class="res-score"><b id="cnt">0</b><small>점</small>${newBest ? '<span class="nb">NEW BEST</span>' : ""}</div>
    <div class="res-rank" id="res-rank">랭킹 저장 중</div>
    <div class="res-stats">
      <div><small>정답률</small><b>${Math.round(acc * 100)}%</b></div>
      <div><small>정답</small><b>${r.correct}/${r.total}</b></div>
      <div><small>클리어 타임</small><b>${fmtTime(r.timeMs)}</b></div>
    </div>
    <div class="res-extra">${esc(r.extra || "")}</div>
    <h3 class="res-h">틀린 문제</h3>
    <div class="res-wrongs">${r.wrongs.length ? r.wrongs.slice(0, 3).map(wrongCard).join("") : '<div class="perfect">틀린 문제가 없습니다.</div>'}</div>
    <div class="res-actions">
      <button class="btn rank" data-r>랭킹 보기</button>
      <div class="row"><button class="btn ghost" data-h>홈</button><button class="btn primary" data-a>다시 하기</button></div>
    </div>`;
  app.append(s);
  s.querySelector("[data-r]").onclick = () => ranking(r.stage);
  s.querySelector("[data-h]").onclick = () => home();
  s.querySelector("[data-a]").onclick = () => go(r.stage);
  // 점수 카운트업
  const cnt = $("#cnt", s), t0 = performance.now();
  (function up(now) { const k = Math.min(1, (now - t0) / 1200); cnt.textContent = Math.round(r.score * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(up); })(t0);
  setTimeout(() => { grade === "S" ? sfx.win() : sfx.good(); buzz(40); }, 300);

  logPlay(res).catch((e) => console.warn("학습 기록 저장 실패", e));
  try {
    const sv = await submitScore(res);
    const unsub = watchScores((list) => {
      const arr = sortStage(list, r.stage);
      const i = arr.findIndex((x) => x.id === sv.id);
      $("#res-rank", s).innerHTML = i >= 0 ? `${clsLabel(myCls())} ${arr.length}명 중 <b>${i + 1}위</b>${sv.best ? "" : " <small>(최고 기록 기준)</small>"}` : "";
      setTimeout(() => unsub && unsub(), 0);
    });
  } catch (e) { console.warn(e); $("#res-rank", s).textContent = "랭킹을 저장하지 못했습니다. 인터넷 연결을 확인하세요."; }
}

function wrongCard(w) {
  const q = esc(w.q).replace(/\[([^\]]+)\]/g, "<b>$1</b>").replace(/____/g, "<u>&nbsp;?&nbsp;</u>");
  return `<div class="wcard"><div class="wh">${esc(w.head)}</div><p>${q}</p><div class="wa"><span class="ok">정답 ${esc(w.a)}</span><span class="no">내 답 ${esc(w.mine)}</span></div><small>${esc(w.e)}</small></div>`;
}

// cls를 주면 그 반 기록만 (null이면 전체: 선생님 관리용)
function sortStage(list, stage, cls = myCls()) { return list.filter((x) => x.stage === stage && (cls === null || x.cls === cls)).sort((a, b) => b.score - a.score || a.time - b.time); }

// ── 랭킹 ──
function ranking(stage = "clock") {
  const m = modal("ranking");
  let cur = stage, data = [];
  m.box.innerHTML = `
    <div class="rk-head"><h2>${clsLabel(myCls()) || "우리 반"} 랭킹</h2><button class="icon-btn" data-x>✕</button></div>
    <div class="rk-kings" id="rk-kings"></div>
    <div class="tabs">${ORDER.map((k) => `<button data-t="${k}" class="c-${STAGES[k].color}">${STAGES[k].lv}</button>`).join("")}</div>
    <div class="rk-list" id="rk-list"></div>
    <p class="rk-note">같은 반 학생끼리만 순위를 매기고, 각자 가장 높은 점수만 반영합니다.${net.mode === "cloud" && net.roomId ? "" : " 지금은 이 기기에 저장된 기록만 보입니다."}</p>`;
  m.box.querySelector("[data-x]").onclick = () => m.close();
  m.box.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { cur = b.dataset.t; draw(); }));
  function draw() {
    m.box.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === cur));
    $("#rk-kings", m.box).innerHTML = ORDER.map((k) => {
      const top = sortStage(data, k)[0];
      return `<div class="king c-${STAGES[k].color}"><small>${STAGES[k].lv} 1등</small><b>${top ? esc(top.nick) : "-"}</b><span>${top ? top.score.toLocaleString() : ""}</span></div>`;
    }).join("");
    const arr = sortStage(data, cur), me = myScoreId(cur, nick(), myCls());
    const mi = arr.findIndex((x) => x.id === me);
    const row = (x, i) => `<div class="rk-row ${x.id === me ? "me" : ""}"><span class="rk-n n${i + 1}">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span><b>${esc(x.nick)}</b><span class="rk-g g-${x.grade}">${x.grade}</span><span class="rk-s">${x.score.toLocaleString()}</span><small>${fmtTime(x.time * 1000)}</small></div>`;
    $("#rk-list", m.box).innerHTML = arr.length
      ? arr.slice(0, 10).map(row).join("") + (mi >= 10 ? `<div class="rk-gap">⋯</div>${row(arr[mi], mi)}` : "")
      : myCls() ? `<div class="rk-empty">아직 ${clsLabel(myCls())} 기록이 없습니다.</div>` : `<div class="rk-empty">홈 화면에서 반을 선택하면 반 랭킹이 보입니다.</div>`;
  }
  const unsub = watchScores((list) => { data = list; draw(); });
  m.onclose = () => unsub && unsub();
  draw();
}

// ── 선생님 메뉴 ──
function teacher() {
  const m = modal("teacher");
  const head = `<div class="rk-head"><h2>선생님 메뉴</h2><button class="icon-btn" data-x>✕</button></div>`;
  const bind = () => { const x = m.box.querySelector("[data-x]"); if (x) x.onclick = () => m.close(); };

  if (net.mode === "cloud" && net.roomId && net.isAdmin) {
    const base = location.origin + location.pathname;
    const student = `${base}?room=${net.roomId}`;
    m.box.innerHTML = `${head}
      <p class="t-room"><b>${esc(net.roomName)}</b> 관리 중</p>
      <div class="linkbox"><small>학생용 링크 (QR 코드를 화면에 띄워 주세요)</small><div class="qr" id="qr"></div><input readonly value="${esc(student)}"><button class="btn" data-copy="${esc(student)}">학생 링크 복사</button></div>
      <h3>기록 관리</h3>
      <div class="tabs">${ORDER.map((k) => `<button data-t="${k}" class="c-${STAGES[k].color}">${STAGES[k].lv}</button>`).join("")}</div>
      <div class="mg-list" id="mg"></div>
      <button class="btn" id="stats">학습 통계</button>
      <button class="btn danger" id="reset">전체 기록 초기화</button>
      <p class="hint">주소창의 관리 링크는 비밀번호 역할을 합니다. 학생에게 알려 주지 마세요.</p>`;
    bind(); qr($("#qr", m.box), student); copyBtns(m.box);
    let cur = "clock", data = [];
    const draw = () => {
      m.box.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === cur));
      const arr = sortStage(data, cur, null);
      $("#mg", m.box).innerHTML = arr.length ? arr.map((x, i) => `<div class="mg-row"><span>${i + 1}</span><b>${x.cls ? `<small>${esc(clsLabel(x.cls))}</small> ` : ""}${esc(x.nick)}</b><span>${x.score.toLocaleString()}</span><button data-del="${esc(x.id)}">삭제</button></div>`).join("") : `<div class="rk-empty">기록 없음</div>`;
      m.box.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if (await confirmBox("기록 삭제", "이 기록을 지울까요?", "삭제")) deleteScore(b.dataset.del); }));
    };
    m.box.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { cur = b.dataset.t; draw(); }));
    const unsub = watchScores((l) => { data = l; draw(); });
    m.onclose = () => unsub && unsub();
    $("#reset", m.box).onclick = async () => { if (await confirmBox("전체 초기화", "이 반의 기록을 모두 지웁니다. 되돌릴 수 없습니다.", "초기화")) { await resetScores(data.map((x) => x.id)); toast("초기화했습니다"); } };
    $("#stats", m.box).onclick = () => { unsub && unsub(); m.onclose = null; statsPage(m, bind, { title: `${net.roomName} 학습 통계`, back: () => { m.close(); teacher(); }, load: async () => ({ plays: await fetchPlays(net.roomId) }), reset: () => resetPlays(net.roomId) }); };
    return;
  }

  if (net.mode === "cloud") return hubView(m, head, bind);

  // 로컬 모드
  m.box.innerHTML = `${head}
    <p>지금은 기록이 각 휴대폰에만 저장됩니다. 한 기기를 여러 학생이 쓰면 반과 이름별로 순위가 매겨집니다.</p>
    <p class="hint">반 전체 실시간 랭킹을 쓰려면 <code>js/firebase-config.js</code>에 Firebase 설정을 넣어야 합니다. (README 참고)</p>
    <button class="btn" id="stats">학습 통계 (이 기기)</button>
    <button class="btn danger" id="reset">이 기기 기록 초기화</button>`;
  bind();
  $("#stats", m.box).onclick = () => statsPage(m, bind, { title: "학습 통계 (이 기기)", back: () => { m.close(); teacher(); }, load: async () => ({ plays: await fetchPlays(net.roomId) }), reset: () => resetPlays(net.roomId) });
  $("#reset", m.box).onclick = async () => { if (await confirmBox("초기화", "이 기기의 랭킹 기록을 모두 지웁니다.", "초기화")) { await resetScores([]); localStorage.removeItem("vl.best"); toast("초기화했습니다"); } };
}

// ── 선생님 관리판: 1~11반 링크·QR·기록을 한곳에서 ──
// 모든 반이 같은 관리 키를 써서, 통합 관리 링크 하나로 어느 기기에서든 관리판을 열 수 있음
const HUB = "vl.hub";
const loadHub = () => { try { return JSON.parse(localStorage.getItem(HUB)) || null; } catch { return null; } };
const saveHub = (h) => localStorage.setItem(HUB, JSON.stringify(h));
const siteBase = () => location.origin + location.pathname;
const studentLink = (id) => `${siteBase()}?room=${id}`;
const hubLink = (h) => `${siteBase()}#hub=${h.key}${Object.entries(h.rooms).map(([k, id]) => `~${k}.${id}`).join("")}`;
function hubFromHash() {
  const m = /[#&]hub=([0-9a-f]{32,})((?:~\d{1,2}\.[0-9a-f]{8,})*)/.exec(location.hash);
  if (!m) return null;
  const rooms = {};
  m[2].split("~").filter(Boolean).forEach((x) => { const [k, id] = x.split("."); if (+k >= 1 && +k <= MAX_CLS) rooms[k] = id; });
  return { key: m[1], rooms };
}
const newKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");

function hubView(m, head, bind) {
  let hub = loadHub();
  const counts = {}, unsubs = [];
  const stopAll = () => { unsubs.splice(0).forEach((u) => u && u()); };
  m.onclose = stopAll;

  function grid() {
    stopAll();
    const made = hub ? Object.keys(hub.rooms).length : 0;
    m.box.innerHTML = `${head}
      <p class="hub-intro">반마다 학생용 링크(QR)가 따로 있습니다. 그 링크로 들어온 학생은 반이 고정되고 이름만 입력하면 됩니다.</p>
      <div class="hub-grid">${Array.from({ length: MAX_CLS }, (_, i) => i + 1).map((k) => hub?.rooms[k]
        ? `<button class="hub-tile on" data-k="${k}"><b>${k}반</b><small id="hc-${k}">참여 -</small></button>`
        : `<button class="hub-tile" data-mk="${k}"><b>${k}반</b><small>링크 만들기</small></button>`).join("")}</div>
      ${made ? `<button class="btn" id="stall">1학년 전체 학습 통계</button>` : ""}
      ${made < MAX_CLS ? `<button class="btn primary" id="mkall">${made ? "남은 반 링크 모두 만들기" : "1~" + MAX_CLS + "반 링크 한 번에 만들기"}</button>` : ""}
      ${hub && made ? `<div class="linkbox secret"><small>통합 관리 링크. 다른 기기(교무실 PC 등)에서 이 관리판을 열 때 씁니다. 학생에게 알려 주지 마세요.</small><input readonly value="${esc(hubLink(hub))}"><button class="btn" data-copy="${esc(hubLink(hub))}">통합 관리 링크 복사</button></div>` : ""}`;
    bind(); copyBtns(m.box);
    m.box.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => classView(+b.dataset.k)));
    m.box.querySelectorAll("[data-mk]").forEach((b) => (b.onclick = () => make([+b.dataset.mk], b)));
    const all = $("#mkall", m.box);
    if (all) all.onclick = () => make(Array.from({ length: MAX_CLS }, (_, i) => i + 1).filter((k) => !hub?.rooms[k]), all);
    const st = $("#stall", m.box);
    if (st) st.onclick = () => { stopAll(); statsPage(m, bind, { title: "1학년 전체 학습 통계", back: grid, load: async () => {
      const ent = Object.entries(hub.rooms);
      await Promise.all(ent.map(([, id]) => claimRoomAdmin(id, hub.key)));
      const per = await Promise.all(ent.map(async ([k, id]) => (await fetchPlays(id)).map((p) => ({ ...p, k }))));
      return { plays: per.flat(), byClass: true };
    } }); };
    // 반별 참여 인원 (실시간)
    if (hub) Object.entries(hub.rooms).forEach(([k, id]) => unsubs.push(watchRoom(id, (l) => {
      counts[k] = new Set(l.map((x) => x.uid || x.nick)).size;
      const n = document.getElementById("hc-" + k); if (n) n.textContent = `${counts[k]}명 참여`;
    })));
  }

  async function make(list, btn) {
    if (!list.length) return;
    if (!hub) hub = { key: newKey(), rooms: {} };
    btn.disabled = true;
    try {
      for (const k of list) {
        btn.querySelector("small") ? (btn.querySelector("small").textContent = "만드는 중") : (btn.textContent = `${k}반 만드는 중`);
        const r = await createRoom(`1학년 ${k}반`, hub.key);
        hub.rooms[k] = r.id; saveHub(hub);
      }
      toast(list.length > 1 ? `${list.length}개 반 링크를 만들었습니다` : `${list[0]}반 링크를 만들었습니다`);
    } catch (err) { console.warn(err); toast("링크를 만들지 못했습니다: " + (err.message || err)); }
    grid();
  }

  function classView(k) {
    stopAll();
    const id = hub.rooms[k], link = studentLink(id), name = `1학년 ${k}반`;
    m.box.innerHTML = `<div class="rk-head"><button class="icon-btn back" data-back aria-label="뒤로">‹</button><h2>${name}</h2><button class="icon-btn" data-x>✕</button></div>
      <div class="linkbox"><small>학생용 링크</small><div class="qr" id="qr"></div>
        <div class="row"><button class="btn" id="big">QR 크게 보기</button><button class="btn" data-copy="${esc(link)}">링크 복사</button></div></div>
      <button class="btn" id="stats">${name} 학습 통계</button>
      <h3>기록 관리</h3>
      <div class="tabs">${ORDER.map((s) => `<button data-t="${s}" class="c-${STAGES[s].color}">${STAGES[s].lv}</button>`).join("")}</div>
      <div class="mg-list" id="mg"></div>
      <button class="btn danger" id="reset">${name} 기록 모두 지우기</button>`;
    bind(); copyBtns(m.box); qr($("#qr", m.box), link);
    m.box.querySelector("[data-back]").onclick = grid;
    $("#big", m.box).onclick = () => bigQR(name, link);
    let admin = null;
    const asAdmin = () => (admin ||= claimRoomAdmin(id, hub.key));
    $("#stats", m.box).onclick = () => { stopAll(); statsPage(m, bind, { title: `${name} 학습 통계`, back: () => classView(k), load: async () => { await asAdmin(); return { plays: await fetchPlays(id) }; }, reset: async () => { await asAdmin(); await resetPlays(id); } }); };
    let cur = "clock", data = [];
    const draw = () => {
      m.box.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === cur));
      const arr = sortStage(data, cur, null);
      $("#mg", m.box).innerHTML = arr.length ? arr.map((x, i) => `<div class="mg-row"><span>${i + 1}</span><b>${esc(x.nick)}</b><span>${x.score.toLocaleString()}</span><button data-del="${esc(x.id)}">삭제</button></div>`).join("") : `<div class="rk-empty">기록 없음</div>`;
      m.box.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
        if (!(await confirmBox("기록 삭제", "이 기록을 지울까요?", "삭제"))) return;
        try { b.disabled = true; b.textContent = "삭제 중"; await asAdmin(); await deleteRoomScore(id, b.dataset.del); toast("삭제했습니다"); } catch (e) { console.warn(e); toast("삭제하지 못했습니다"); }
      }));
    };
    m.box.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { cur = b.dataset.t; draw(); }));
    unsubs.push(watchRoom(id, (l) => { data = l; draw(); }));
    $("#reset", m.box).onclick = async () => {
      if (!(await confirmBox(`${name} 초기화`, "이 반의 기록을 모두 지웁니다. 되돌릴 수 없습니다.", "초기화"))) return;
      try { await asAdmin(); await resetRoom(id, data.map((x) => x.id)); toast("초기화했습니다"); } catch (e) { console.warn(e); toast("초기화하지 못했습니다"); }
    };
    draw();
  }

  grid();
}

// 학습 통계 화면 (관리판·반 관리·로컬 모드 공통)
async function statsPage(m, bind, { title, back, load, reset }) {
  m.box.innerHTML = `<div class="rk-head">${back ? '<button class="icon-btn back" data-back aria-label="뒤로">‹</button>' : ""}<h2>${esc(title)}</h2><button class="icon-btn" data-x>✕</button></div>
    <div id="stv"><div class="rk-empty">불러오는 중</div></div>
    ${reset ? '<button class="btn danger" id="st-reset">통계 기록 지우기</button>' : ""}`;
  bind();
  if (back) m.box.querySelector("[data-back]").onclick = back;
  const node = $("#stv", m.box);
  try {
    const [{ renderStats }, data] = await Promise.all([import("./stats.js"), load()]);
    await renderStats(node, data.plays, { byClass: !!data.byClass });
  } catch (e) {
    console.warn(e);
    node.innerHTML = `<div class="rk-empty">${/permission/i.test(e.code || e.message || "") ? "통계를 읽을 권한이 없습니다. Firebase 규칙을 새 버전으로 게시했는지 확인하세요." : "통계를 불러오지 못했습니다."}</div>`;
  }
  const rb = $("#st-reset", m.box);
  if (rb) rb.onclick = async () => {
    if (!(await confirmBox("통계 기록 지우기", "학습 통계에 쓰이는 판별 기록을 모두 지웁니다. 랭킹 기록은 그대로입니다.", "지우기"))) return;
    try { await reset(); toast("지웠습니다"); statsPage(m, bind, { title, back, load, reset }); } catch (e) { console.warn(e); toast("지우지 못했습니다"); }
  };
}

function bigQR(name, link) {
  const o = el("div", { class: "qr-big" });
  o.innerHTML = `<b>${esc(name)}</b><div class="qr" id="qrb"></div><small>휴대폰 카메라로 찍어 들어오세요</small><button class="btn ghost">닫기</button>`;
  document.body.append(o);
  qr(o.querySelector("#qrb"), link);
  o.querySelector("button").onclick = () => o.remove();
}

async function qr(node, text) {
  try {
    if (!window.qrcode) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    node.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  } catch { node.textContent = "QR 생성 실패"; }
}
function copyBtns(root) { root.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast("복사했습니다"); } catch { toast("길게 눌러 복사하세요"); } })); }

// ── 모달 / 토스트 ──
function modal(cls = "") {
  const bg = el("div", { class: "modal-bg" });
  const box = el("div", { class: "modal " + cls });
  bg.append(box); document.body.append(bg);
  requestAnimationFrame(() => bg.classList.add("show"));
  const m = { box, onclose: null, close() { bg.classList.remove("show"); setTimeout(() => bg.remove(), 250); m.onclose && m.onclose(); } };
  bg.addEventListener("click", (e) => { if (e.target === bg) m.close(); });
  return m;
}
function confirmBox(title, msg, yes) {
  return new Promise((res) => {
    const m = modal("confirm");
    m.box.innerHTML = `<h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="row"><button class="btn ghost" data-n>취소</button><button class="btn danger" data-y>${esc(yes)}</button></div>`;
    m.box.querySelector("[data-n]").onclick = () => { m.close(); res(false); };
    m.box.querySelector("[data-y]").onclick = () => { m.close(); res(true); };
  });
}
function toast(t) { const x = el("div", { class: "toast" }, t); document.body.append(x); setTimeout(() => x.classList.add("show"), 10); setTimeout(() => { x.classList.remove("show"); setTimeout(() => x.remove(), 300); }, 1800); }

// ── 카드 일러스트 ──
function art(k) {
  if (k === "clock") return `<svg viewBox="0 0 100 100"><defs><radialGradient id="ga" cx=".35" cy=".35"><stop offset="0" stop-color="#fff6d8"/><stop offset="1" stop-color="#c9a14f"/></radialGradient></defs>
    <g fill="#a87a32" opacity=".9"><circle cx="72" cy="30" r="17"/><circle cx="28" cy="74" r="13"/></g>
    <circle cx="50" cy="52" r="30" fill="url(#ga)" stroke="#6b4a18" stroke-width="4"/>
    <circle cx="50" cy="52" r="24" fill="#fff8ea"/>
    <g stroke="#2b1d0e" stroke-linecap="round"><line x1="50" y1="52" x2="50" y2="34" stroke-width="3.5"/><line x1="50" y1="52" x2="62" y2="58" stroke-width="4.5"/></g>
    <circle cx="50" cy="52" r="3" fill="#b5862f"/></svg>`;
  if (k === "bad") return `<svg viewBox="0 0 100 100"><g transform="rotate(-35 50 50)"><ellipse cx="50" cy="32" rx="17" ry="24" fill="none" stroke="#ffc93c" stroke-width="5"/>
    <g stroke="#fff" stroke-opacity=".6" stroke-width="1"><line x1="40" y1="12" x2="40" y2="52"/><line x1="50" y1="9" x2="50" y2="56"/><line x1="60" y1="12" x2="60" y2="52"/><line x1="35" y1="25" x2="65" y2="25"/><line x1="34" y1="35" x2="66" y2="35"/><line x1="36" y1="45" x2="64" y2="45"/></g>
    <rect x="47" y="56" width="6" height="34" rx="3" fill="#222"/></g>
    <g transform="translate(74 70) rotate(30)"><path d="M-9 -16 L9 -16 L4 2 L-4 2Z" fill="#fff" stroke="#9aa" /><circle cx="0" cy="5" r="5" fill="#fff" stroke="#e8404f" stroke-width="2"/></g></svg>`;
  return `<svg viewBox="0 0 100 100"><rect x="18" y="12" width="54" height="70" rx="4" fill="#f7f0de" stroke="#c9b98f" stroke-width="2"/>
    <g stroke="#9c8f72" stroke-width="2.5" stroke-linecap="round"><line x1="26" y1="26" x2="64" y2="26"/><line x1="26" y1="36" x2="58" y2="36"/><line x1="26" y1="46" x2="64" y2="46"/><line x1="26" y1="56" x2="50" y2="56"/></g>
    <line x1="38" y1="40" x2="56" y2="40" stroke="#ff5a5f" stroke-width="2"/>
    <g transform="rotate(-14 66 64)"><rect x="46" y="52" width="40" height="22" rx="3" fill="none" stroke="#ff5a5f" stroke-width="3.5"/><text x="66" y="68" text-anchor="middle" font-size="12" font-weight="900" fill="#ff5a5f" font-family="sans-serif">거짓</text></g></svg>`;
}

// ── 시작 ──
(async function boot() {
    await initNet();
  // 통합 관리 링크로 열면 이 기기에 관리판을 저장하고 주소에서 키를 지움
  const hh = hubFromHash();
  if (hh) {
    const cur = loadHub();
    saveHub(cur && cur.key === hh.key ? { key: hh.key, rooms: { ...cur.rooms, ...hh.rooms } } : hh);
    history.replaceState(null, "", location.pathname + location.search);
  }
  home();
  if (hh && net.mode === "cloud") teacher();
  // 첫 로딩 화면: 글꼴 + 홈 3D가 준비되면(최대 4초) 사라짐
  const bootEl = document.getElementById("boot");
  if (bootEl) {
    await Promise.race([Promise.all([document.fonts?.ready, heroReady]), wait(4000)]);
    bootEl.classList.add("done"); setTimeout(() => bootEl.remove(), 600);
  }
  // 3D 엔진 미리 받아 두기 (게임 시작 대기 시간 줄이기)
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
  if (hasWebGL()) idle(() => import("three").catch(() => {}));
  document.addEventListener("pointerdown", unlockAudio, { once: true });
})();
