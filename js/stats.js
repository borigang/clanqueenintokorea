// 선생님용 학습 통계
// 판마다 저장된 기록(plays: 맞힌 문제 id·틀린 문제 id)을 모아 반, 문제 유형, 문제별 정답률을 보여 줌
import { esc, qid } from "./util.js";

let IDX = null;
async function index() {
  if (IDX) return IDX;
  const [{ TENSE, TENSE_BOSS, POINTS }, { POLY }, { PASSAGES }] = await Promise.all([import("./data/tense.js"), import("./data/poly.js"), import("./data/forgery.js")]);
  const clock = new Map(), bad = new Map(), forge = new Map();
  [...TENSE, ...TENSE_BOSS].forEach((q) => clock.set(qid(q.s), { group: POINTS[q.p], q }));
  POLY.forEach((w) => w.s.forEach(([s, mi]) => bad.set(qid(s), { group: w.w, w, s, mi })));
  const seen = {};
  PASSAGES.forEach((P) => {
    seen[P.t] = (seen[P.t] || 0) + 1;
    const label = seen[P.t] > 1 ? `${P.t} ${seen[P.t]}` : P.t;
    P.c.forEach((c) => forge.set(qid(c.o + "|" + c.f), { group: label, P, c }));
  });
  IDX = { clock, bad, forge };
  return IDX;
}

const STAGE = { clock: { lv: "초급", color: "green", by: "유형별 정답률" }, bad: { lv: "중급", color: "yellow", by: "단어별 정답률 (낮은 순)" }, forge: { lv: "고급", color: "red", by: "지문별 정답률 (낮은 순)" } };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const tone = (p) => (p < 50 ? "bad" : p < 75 ? "mid" : "good");

function tally(plays, stage, map) {
  const qs = new Map(), groups = new Map();
  const add = (id, wrong) => {
    const info = map.get(id); if (!info) return; // 지금 문제 은행에 없는 문제(삭제·수정됨)는 건너뜀
    const q = qs.get(id) || { id, info, n: 0, ng: 0 }; q.n++; q.ng += wrong; qs.set(id, q);
    const g = groups.get(info.group) || { label: info.group, n: 0, ng: 0 }; g.n++; g.ng += wrong; groups.set(info.group, g);
  };
  plays.filter((p) => p.stage === stage).forEach((p) => { (p.ok || []).forEach((id) => add(id, 0)); (p.ng || []).forEach((id) => add(id, 1)); });
  return { qs: [...qs.values()], groups: [...groups.values()] };
}

function bars(groups, limit) {
  const arr = groups.map((g) => ({ ...g, p: pct(g.n - g.ng, g.n) })).sort((a, b) => a.p - b.p || b.n - a.n).slice(0, limit);
  return `<div class="st-bars">${arr.map((g) => `<div class="st-bar"><span>${esc(g.label)}</span><b>${g.p}%</b><small>${g.n}회 출제</small><i><em class="${tone(g.p)}" style="width:${Math.max(3, g.p)}%"></em></i></div>`).join("")}</div>`;
}

function qText(stage, info) {
  if (stage === "clock") return { q: esc(info.q.s).replace(/____/g, "<u>&nbsp;?&nbsp;</u>"), a: info.q.o[0], tag: info.group };
  if (stage === "bad") return { q: esc(info.s).replace(/\[([^\]]+)\]/g, "<b>$1</b>"), a: info.w.m[info.mi], tag: info.w.w };
  return { q: `<s>${esc(info.c.f)}</s> 대신 <b>${esc(info.c.o)}</b>`, a: info.c.e, tag: `${info.group} 지문` };
}

function topMissed(stage, qs) {
  const arr = qs.filter((q) => q.ng > 0).sort((a, b) => b.ng - a.ng || b.ng / b.n - a.ng / a.n).slice(0, 5);
  if (!arr.length) return `<div class="rk-empty">틀린 문제가 아직 없습니다.</div>`;
  return arr.map((x) => { const t = qText(stage, x.info); return `<div class="st-q"><div class="st-qh"><span>${esc(t.tag)}</span><b>${x.n}회 중 ${x.ng}회 틀림 · 오답률 ${pct(x.ng, x.n)}%</b></div><p>${t.q}</p><small>${stage === "forge" ? "해설" : "정답"}: ${esc(t.a)}</small></div>`; }).join("");
}

// node에 통계를 그림. plays에 k(반 번호)가 있으면 반별 비교표도 보여 줌
export async function renderStats(node, plays, { byClass = false } = {}) {
  const I = await index();
  if (!plays.length) { node.innerHTML = `<div class="rk-empty">아직 기록이 없습니다. 학생들이 게임을 한 판 끝내면 여기에 모입니다.</div>`; return; }
  const students = new Set(plays.map((p) => p.uid)).size;
  const cards = Object.keys(STAGE).map((s) => {
    const ps = plays.filter((p) => p.stage === s);
    return `<div class="st-card c-${STAGE[s].color}"><small>${STAGE[s].lv}</small><b>${ps.length ? Math.round(avg(ps.map((p) => p.acc))) + "%" : "-"}</b><span>평균 정답률</span><em>${ps.length}판 · 평균 ${Math.round(avg(ps.map((p) => p.score))).toLocaleString()}점</em></div>`;
  }).join("");
  let table = "";
  if (byClass) {
    const ks = [...new Set(plays.map((p) => +p.k))].sort((a, b) => a - b);
    table = `<h3>반별 비교 <small>평균 정답률</small></h3><div class="st-table"><div class="st-tr st-th"><span>반</span><span>참여</span><span>초급</span><span>중급</span><span>고급</span></div>${ks.map((k) => {
      const pk = plays.filter((p) => +p.k === k);
      const cell = (s) => { const ps = pk.filter((p) => p.stage === s); if (!ps.length) return "<span>-</span>"; const v = Math.round(avg(ps.map((p) => p.acc))); return `<span class="${tone(v)}">${v}%</span>`; };
      return `<div class="st-tr"><span>${k}반</span><span>${new Set(pk.map((p) => p.uid)).size}명</span>${cell("clock")}${cell("bad")}${cell("forge")}</div>`;
    }).join("")}</div>`;
  }
  node.innerHTML = `
    <p class="st-sum">참여 학생 <b>${students}명</b> · 플레이 <b>${plays.length}판</b></p>
    <div class="st-cards">${cards}</div>
    ${table}
    <div class="tabs st-tabs">${Object.keys(STAGE).map((s) => `<button data-st="${s}" class="c-${STAGE[s].color}">${STAGE[s].lv}</button>`).join("")}</div>
    <div id="st-body"></div>
    <p class="hint">학생 이름 없이 문제별 정답 여부만 모아 계산합니다. 같은 학생이 여러 판 하면 판마다 따로 셉니다.</p>`;
  const draw = (s) => {
    node.querySelectorAll("[data-st]").forEach((b) => b.classList.toggle("on", b.dataset.st === s));
    const t = tally(plays, s, I[s]);
    node.querySelector("#st-body").innerHTML = t.qs.length
      ? `<h3>${STAGE[s].by}</h3>${bars(t.groups, s === "clock" ? 8 : 10)}<h3>많이 틀린 문제</h3>${topMissed(s, t.qs)}`
      : `<div class="rk-empty">${STAGE[s].lv} 기록이 아직 없습니다.</div>`;
  };
  node.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => draw(b.dataset.st)));
  draw("clock");
}
