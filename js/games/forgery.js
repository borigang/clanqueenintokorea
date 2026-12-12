// 🔴 고급 · 거짓 단어 감별소
import { PASSAGES } from "../data/forgery.js";
import { el, $, esc, shuffle, sfx, buzz, pop, shake, RULE, clamp, gnow, gclock, qid } from "../util.js";

const PLAN = [
  { u: 4, f: 1, sec: 75 }, { u: 4, f: 1, sec: 75 }, { u: 4, f: 1, sec: 75 },
  { u: 5, f: 1, sec: 65 }, { u: 5, f: 1, sec: 65 }, { u: 5, f: 1, sec: 65 },
  { u: 5, f: -1, sec: 85, boss: true },
];
const NUM = ["①", "②", "③", "④", "⑤"];

export function start(root, api) {
  root.innerHTML = "";
  const order = shuffle(PASSAGES).slice(0, PLAN.length);
  const wrap = el("div", { class: "g-forge" });
  const bgCv = el("canvas", { class: "fg-bg" }), fxCv = el("canvas", { class: "fg-fx" });
  wrap.append(bgCv,
    el("div", { class: "hud" },
      el("button", { class: "hud-x", "aria-label": "그만하기", onclick: () => api.quit() }, "✕"),
      el("div", { class: "hud-mid" }, el("div", { class: "hud-title" }, "지문 ", el("b", { id: "fg-n" }, "1"), ` / ${PLAN.length}`), el("div", { class: "fg-time" }, el("i", { id: "fg-bar" }), el("span", { id: "fg-sec" }, "75"))),
      el("div", { class: "hud-score" }, el("small", {}, "SCORE"), el("b", { id: "fg-score" }, "0"))),
    el("div", { class: "fg-scroll", id: "fg-scroll" },
      el("div", { class: "fg-head", id: "fg-head" }),
      el("article", { class: "fg-paper", id: "fg-paper" }),
      el("div", { class: "fg-note", id: "fg-note" })),
    el("div", { class: "fg-sheet", id: "fg-sheet" }),
    el("div", { class: "fg-stamp-layer", id: "fg-stamps" }), fxCv);
  root.append(wrap);

  // 3D 책상·도장 (WebGL이 없으면 2D 연출로 진행)
  let desk = null;
  try {
    if (document.createElement("canvas").getContext("webgl2")) {
      wrap.classList.add("g3d");
      import("./forgeryDesk.js").then((m) => { if (alive) desk = m.createDesk(bgCv, fxCv); }).catch((e) => { console.warn(e); wrap.classList.remove("g3d"); });
    }
  } catch (e) {}

  let idx = -1, score = 0, attempts = 0, correct = 0, alive = true, raf = 0;
  const wrongs = [], log = [];
  const fid = (c) => qid(c.o + "|" + c.f);
  const t0 = gnow();
  let P = null; // 현재 지문 상태

  function load() {
    idx++;
    if (idx >= PLAN.length) return finish();
    const plan = PLAN[idx], src = order[idx];
    const all = [0, 1, 2, 3, 4];
    const shown = plan.u === 5 ? all : shuffle(all).slice(0, 4).sort();
    const nF = plan.f === -1 ? (Math.random() < 0.5 ? 1 : 2) : plan.f;
    const forged = new Set(shuffle(shown).slice(0, nF));
    P = { plan, src, shown, forged, found: new Set(), done: new Set(), endAt: gnow() + plan.sec * 1000, sec: plan.sec, state: "hunt", restoring: null, penalty: 0 };
    $("#fg-n").textContent = idx + 1;
    $("#fg-head").innerHTML = `<div class="fg-no">감정 의뢰서 No.${String(idx + 1).padStart(2, "0")} <span>${esc(src.t)}</span></div>
      <div class="fg-ins">${plan.boss ? "<b>BOSS</b> 거짓 단어가 1개 또는 2개 있습니다. 다 찾았으면 감정 종료를 누르세요." : "다음 글의 밑줄 친 부분 중, 문맥상 낱말의 쓰임이 <b>적절하지 않은</b> 것을 찾아 거짓 도장을 찍으세요."}</div>`;
    render();
    $("#fg-note").innerHTML = "";
    const sheet = $("#fg-sheet"); sheet.className = "fg-sheet"; sheet.innerHTML = "";
    if (plan.boss) {
      sheet.className = "fg-sheet show slim";
      sheet.append(el("button", { class: "btn ghost", onclick: () => bossDone() }, "감정 종료"));
    }
    $("#fg-scroll").scrollTop = 0;
    const paper = $("#fg-paper"); paper.classList.remove("in"); void paper.offsetWidth; paper.classList.add("in");
    sfx.whoosh();
  }

  function wordAt(i) { const c = P.src.c[i]; return P.forged.has(i) && !P.done.has(i) ? c.f : c.o; }

  function render(reveal = false) {
    let n = 0;
    const html = esc(P.src.x).replace(/\{(\d)\}/g, (_, d) => {
      const i = +d;
      if (!P.shown.includes(i)) return esc(P.src.c[i].o);
      const num = NUM[n++];
      const cls = ["u"];
      if (P.found.has(i)) cls.push("forged");
      if (P.done.has(i)) cls.push("restored");
      if (P.bad?.has(i)) cls.push("genuine");
      if (reveal && P.forged.has(i) && !P.found.has(i)) cls.push("missed");
      const word = P.done.has(i) ? `<s>${esc(P.src.c[i].f)}</s> ${esc(P.src.c[i].o)}` : esc(wordAt(i));
      return `<button class="${cls.join(" ")}" data-i="${i}"><sup>${num}</sup>${word}</button>`;
    });
    $("#fg-paper").innerHTML = `<p>${html}</p>`;
    $("#fg-paper").querySelectorAll("button.u").forEach((b) => b.addEventListener("click", (e) => tapWord(+b.dataset.i, b, e)));
  }

  function stampAt(btn, text, cls, onImpact) {
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const mark = (ink) => {
      const s = el("div", { class: "stamp " + cls + (ink ? " ink" : "") }, text);
      s.style.left = x + "px"; s.style.top = y + "px";
      s.style.setProperty("--rot", (Math.random() * 24 - 12).toFixed(1) + "deg");
      $("#fg-stamps").append(s); setTimeout(() => s.remove(), 1500);
    };
    if (desk) {
      let fired = false;
      const hit = () => { if (fired) return; fired = true; mark(true); sfx.stamp(); buzz(30); shake($("#fg-paper"), "thump"); onImpact?.(); };
      desk.stamp(x, y, cls === "red" ? "red" : "gray", hit);
      setTimeout(hit, 450); // 화면이 멈춰 있어도 결과는 반드시 표시
    }
    else { mark(false); sfx.stamp(); buzz(25); onImpact?.(); }
  }

  function tapWord(i, btn) {
    if (!P || P.state !== "hunt") return;
    if (P.found.has(i) || P.bad?.has(i)) return;
    attempts++;
    const r = btn.getBoundingClientRect();
    if (P.forged.has(i)) {
      correct++;
      P.found.add(i);
      score += RULE.correct; upd();
      P.state = "stamping";
      stampAt(btn, "거짓", "red", () => { pop("+100", r.left + r.width / 2, r.top - 10, "good"); render(); });
      setTimeout(() => restore(i), desk ? 800 : 550);
    } else {
      P.bad = P.bad || new Set(); P.bad.add(i);
      P.endAt -= 10000;
      stampAt(btn, "진실", "gray", () => { pop("−10초", r.left + r.width / 2, r.top - 10, "bad"); sfx.bad(); desk?.pulse("#ff3b3b"); });
      wrongs.push({ head: `${P.src.t} 지문`, q: sentenceOf(i), a: `${P.src.c[i].o}는 맞게 쓰인 단어`, mine: "거짓으로 오판", e: "맞게 쓰인 단어에 도장을 찍어 10초가 줄었습니다." });
      render();
    }
  }

  function restore(i) {
    if (!alive || P.state !== "stamping") return;
    P.state = "restore"; P.restoring = i;
    const c = P.src.c[i];
    const sheet = $("#fg-sheet");
    sheet.className = "fg-sheet show";
    sheet.innerHTML = "";
    sheet.append(
      el("div", { class: "sh-h" }, el("b", {}, "복원"), " 거짓으로 바뀐 ", el("s", {}, c.f), " 자리에 들어갈 원래 단어는?"),
      el("div", { class: "sh-opts" }, ...shuffle([c.o, ...c.d]).map((w) => el("button", { class: "rbtn", onclick: (e) => pickRestore(w, e.currentTarget) }, w))));
  }

  function pickRestore(w, btn) {
    if (P.state !== "restore") return;
    const i = P.restoring, c = P.src.c[i];
    attempts++;
    [...$("#fg-sheet").querySelectorAll(".rbtn")].forEach((b) => { b.disabled = true; if (b.textContent === c.o) b.classList.add("ok"); });
    log.push({ id: fid(c), ok: w === c.o ? 1 : 0 });
    if (w === c.o) {
      correct++;
      score += RULE.correct; upd(); sfx.good(); buzz(20);
      btn.classList.add("ok");
      const r = btn.getBoundingClientRect(); pop("+100", r.left + r.width / 2, r.top, "good");
    } else {
      btn.classList.add("no"); sfx.bad(); buzz([40, 30, 40]);
      wrongs.push({ head: `${P.src.t} 지문 복원`, q: sentenceOf(i, c.o), a: c.o, mine: w, e: c.e });
    }
    P.done.add(i);
    setTimeout(() => clue(i), 600);
  }

  function clue(i) {
    if (!alive) return;
    const c = P.src.c[i];
    render();
    highlightClue(c.k);
    const allFound = [...P.forged].every((x) => P.done.has(x));
    const sheet = $("#fg-sheet");
    sheet.className = "fg-sheet show";
    sheet.innerHTML = "";
    sheet.append(
      el("div", { class: "sh-clue" }, el("span", { class: "tag" }, "단서 공개"), el("p", {}, el("b", {}, `${c.f} 대신 ${c.o}`), " ", c.e)));
    if (allFound) {
      P.state = "between";
      passageBonus(); desk?.pulse("#fff0c0");
      sheet.append(el("button", { class: "btn primary", onclick: () => load() }, idx + 1 >= PLAN.length ? "결과 보기" : "다음 지문"));
    } else {
      P.state = "hunt";
      sheet.append(el("div", { class: "sh-more" }, "거짓 단어가 더 있을 수도 있습니다."), el("button", { class: "btn ghost", onclick: () => bossDone() }, "감정 종료"));
    }
  }

  function highlightClue(k) {
    const p = $("#fg-paper p");
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) {
      const j = n.data.indexOf(k);
      if (j >= 0) { const r = document.createRange(); r.setStart(n, j); r.setEnd(n, j + k.length); const m = document.createElement("mark"); r.surroundContents(m); m.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    }
  }

  function passageBonus() {
    const left = Math.max(0, Math.ceil((P.endAt - gnow()) / 1000));
    const b = left * RULE.perSec;
    score += b; upd();
    if (b) pop(`시간 보너스 +${b}`, innerWidth / 2, innerHeight * 0.3, "gold");
    sfx.chime();
  }

  function bossDone() {
    if (!P || P.state === "between" || P.state === "timeout") return;
    const missed = [...P.forged].filter((x) => !P.found.has(x));
    if (missed.length) return timeout(true);
    P.state = "between"; passageBonus(); load();
  }

  function timeout(early = false) {
    P.state = "timeout";
    const missed = [...P.forged].filter((x) => !P.done.has(x));
    missed.forEach((i) => {
      if (!P.found.has(i)) attempts += 2; else attempts += 1;
      const c = P.src.c[i];
      wrongs.push({ head: `${P.src.t} 지문`, q: sentenceOf(i, c.f), a: `${c.f} 대신 ${c.o}`, mine: early ? "놓침" : "시간 초과", e: c.e }); log.push({ id: fid(c), ok: 0 });
    });
    sfx.bad(); buzz([80, 40, 80]); desk?.pulse("#ff3b3b");
    render(true);
    const c = P.src.c[missed[0]];
    if (c) highlightClue(c.k);
    const sheet = $("#fg-sheet");
    sheet.className = "fg-sheet show"; sheet.innerHTML = "";
    sheet.append(
      el("div", { class: "sh-clue bad" }, el("span", { class: "tag" }, early ? "놓친 거짓 단어" : "시간 초과"),
        ...missed.map((i) => el("p", {}, el("b", {}, `${P.src.c[i].f} 대신 ${P.src.c[i].o}`), " ", P.src.c[i].e))),
      el("button", { class: "btn primary", onclick: () => load() }, idx + 1 >= PLAN.length ? "결과 보기" : "다음 지문"));
  }

  function sentenceOf(i, word) {
    const parts = P.src.x.split(/(?<=[.?!])\s+/);
    const s = parts.find((p) => p.includes(`{${i}}`)) || "";
    return s.replace(/\{(\d)\}/g, (_, d) => (+d === i ? `[${word || P.src.c[i].o}]` : P.src.c[+d].o));
  }

  function upd() { $("#fg-score").textContent = score; }

  function finish() {
    if (!alive) return;
    score += RULE.clear; upd();
    alive = false;
    sfx.win();
    api.finish({ stage: "forge", score, correct, total: attempts, timeMs: gnow() - t0, cleared: true, wrongs, log, extra: `${PLAN.length}개 지문 감정 완료` });
  }

  let lastSec = -1;
  function frame(now) {
    now = gnow();
    if (gclock.paused) { raf = requestAnimationFrame(frame); return; }
    if (!alive) return;
    if (P && (P.state === "hunt" || P.state === "restore" || P.state === "stamping")) {
      const left = (P.endAt - now) / 1000;
      const k = clamp(left / P.sec, 0, 1);
      const bar = $("#fg-bar"); bar.style.transform = `scaleX(${k})`; bar.className = k < 0.2 ? "low" : k < 0.5 ? "mid" : "";
      const s = Math.max(0, Math.ceil(left));
      if (s !== lastSec) { $("#fg-sec").textContent = s; if (s <= 5 && s > 0) sfx.warn(); lastSec = s; }
      if (left <= 0) {
        if (P.state === "restore") { const i = P.restoring; P.done.add(i); attempts++; const c = P.src.c[i]; log.push({ id: fid(c), ok: 0 }); wrongs.push({ head: `${P.src.t} 지문 복원`, q: sentenceOf(i, c.o), a: c.o, mine: "시간 초과", e: c.e }); }
        timeout();
      }
    }
    raf = requestAnimationFrame(frame);
  }

  load();
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); desk?.dispose(); };
}
