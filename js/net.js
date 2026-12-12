// 반(룸) · 랭킹 저장소
// firebase-config.js에 설정이 있으면 Firestore(실시간), 없으면 이 기기에만 저장(로컬 모드)
import { firebaseConfig } from "./firebase-config.js";

const V = "10.12.2";
const params = new URLSearchParams(location.search);
const hash = new URLSearchParams(location.hash.slice(1));

export const net = {
  mode: "local",      // local | cloud
  roomId: params.get("room"),
  roomName: null,
  manageKey: hash.get("manage"),
  isAdmin: false,
  uid: null,
  error: null,
};

let fb = null; // { db, auth, fs }

const rid = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
function localId() { let id = localStorage.getItem("vl.pid"); if (!id) { id = rid(8); localStorage.setItem("vl.pid", id); } return id; }

export async function initNet() {
  if (!firebaseConfig || !firebaseConfig.projectId) { net.uid = localId(); return net; }
  try {
    const [{ initializeApp }, auth, fs] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    ]);
    const app = initializeApp(firebaseConfig);
    const a = auth.getAuth(app);
    const cred = await auth.signInAnonymously(a);
    fb = { db: fs.getFirestore(app), fs };
    net.uid = cred.user.uid;
    net.mode = "cloud";
    if (net.roomId) {
      const snap = await fs.getDoc(fs.doc(fb.db, "rooms", net.roomId));
      if (!snap.exists()) { net.error = "없는 반 링크입니다."; net.roomId = null; }
      else {
        net.roomName = snap.data().name;
        if (net.manageKey) await claimAdmin();
      }
    }
  } catch (e) {
    console.warn("Firebase 연결 실패 → 로컬 모드", e);
    net.mode = "local"; net.uid = localId(); net.error = "랭킹 서버에 연결하지 못해 기록을 이 기기에만 저장합니다.";
  }
  return net;
}

async function claimAdmin() {
  const { fs, db } = fb;
  const ref = fs.doc(db, "rooms", net.roomId, "admins", net.uid);
  try {
    const s = await fs.getDoc(ref);
    if (!s.exists()) await fs.setDoc(ref, { k: net.manageKey });
    net.isAdmin = true;
  } catch (e) { console.warn(e); net.isAdmin = false; net.error = "관리 키가 올바르지 않습니다."; }
}

export async function createRoom(name, key = rid(24)) {
  if (net.mode !== "cloud") throw new Error("Firebase 설정이 필요합니다.");
  const { fs, db } = fb;
  const id = rid(12);
  const b = fs.writeBatch(db);
  b.set(fs.doc(db, "rooms", id), { name, owner: net.uid, createdAt: fs.serverTimestamp() });
  b.set(fs.doc(db, "rooms", id, "secret", "key"), { k: key });
  b.set(fs.doc(db, "rooms", id, "admins", net.uid), { k: key });
  await b.commit();
  const base = location.origin + location.pathname;
  return { id, key, student: `${base}?room=${id}`, manage: `${base}?room=${id}#manage=${key}` };
}

// ── 점수 ──
const LKEY = () => `vl.scores.${net.roomId || "local"}`;
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LKEY())) || []; } catch { return []; } };
const localSubs = new Set();

// 같은 사람(클라우드: 기기 uid / 로컬: 반+이름)의 단계별 최고 기록만 남김
export async function submitScore(r) {
  const rec = { nick: r.nick, cls: r.cls || "", stage: r.stage, score: Math.round(r.score), grade: r.grade, acc: Math.round(r.acc * 100), time: Math.round(r.timeMs / 1000), at: Date.now() };
  if (net.mode === "cloud" && net.roomId) {
    const { fs, db } = fb;
    const id = `${net.uid}_${r.stage}`;
    const ref = fs.doc(db, "rooms", net.roomId, "scores", id);
    const old = await fs.getDoc(ref);
    const better = !old.exists() || old.data().score < rec.score;
    const data = better ? { ...rec, uid: net.uid } : { ...old.data(), nick: rec.nick, cls: rec.cls };
    await fs.setDoc(ref, data);
    return { id, best: better };
  }
  const list = readLocal();
  const id = `${rec.cls}_${rec.nick}_${r.stage}`;
  const i = list.findIndex((x) => x.id === id);
  let better = true;
  if (i >= 0) { better = list[i].score < rec.score; if (better) list[i] = { id, ...rec }; }
  else list.push({ id, ...rec });
  localStorage.setItem(LKEY(), JSON.stringify(list));
  localSubs.forEach((f) => f(readLocal()));
  return { id, best: better };
}

// ── 선생님 관리판: 여러 반을 roomId로 직접 다룸 ──
export function watchRoom(roomId, cb) {
  const { fs, db } = fb;
  return fs.onSnapshot(fs.collection(db, "rooms", roomId, "scores"), (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.warn(e); cb([]); });
}
// 관리 키로 이 기기를 그 반의 관리자로 등록 (이미 등록돼 있으면 그대로)
export async function claimRoomAdmin(roomId, key) {
  const { fs, db } = fb;
  const ref = fs.doc(db, "rooms", roomId, "admins", net.uid);
  const s = await fs.getDoc(ref);
  if (!s.exists()) await fs.setDoc(ref, { k: key });
}
export async function deleteRoomScore(roomId, id) { const { fs, db } = fb; return fs.deleteDoc(fs.doc(db, "rooms", roomId, "scores", id)); }
export async function resetRoom(roomId, ids) {
  const { fs, db } = fb;
  for (let i = 0; i < ids.length; i += 400) {
    const b = fs.writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => b.delete(fs.doc(db, "rooms", roomId, "scores", id)));
    await b.commit();
  }
}

export function watchScores(cb) {
  if (net.mode === "cloud" && net.roomId) return watchRoom(net.roomId, cb);
  cb(readLocal());
  localSubs.add(cb);
  return () => localSubs.delete(cb);
}

export function myScoreId(stage, nick, cls = "") { return net.mode === "cloud" && net.roomId ? `${net.uid}_${stage}` : `${cls}_${nick}_${stage}`; }

export async function deleteScore(id) {
  if (net.mode === "cloud" && net.roomId) return deleteRoomScore(net.roomId, id);
  localStorage.setItem(LKEY(), JSON.stringify(readLocal().filter((x) => x.id !== id)));
  localSubs.forEach((f) => f(readLocal()));
}

export async function resetScores(ids) {
  if (net.mode === "cloud" && net.roomId) return resetRoom(net.roomId, ids);
  localStorage.removeItem(LKEY());
  localSubs.forEach((f) => f([]));
}

export const canManage = () => (net.mode === "cloud" ? net.isAdmin : true);

// ── 학습 기록 (선생님 통계용) ──
// 한 판이 끝날 때마다 맞힌 문제·틀린 문제의 id만 저장 (이름은 저장하지 않음)
const PKEY = (roomId) => `vl.plays.${roomId || "local"}`;
const readPlays = (roomId) => { try { return JSON.parse(localStorage.getItem(PKEY(roomId))) || []; } catch { return []; } };
export async function logPlay(r) {
  const log = r.log || [];
  const rec = {
    uid: net.uid, cls: r.cls || "", stage: r.stage, score: Math.round(r.score), acc: Math.round(r.acc * 100),
    ok: log.filter((x) => x.ok).map((x) => x.id).slice(0, 60), ng: log.filter((x) => !x.ok).map((x) => x.id).slice(0, 60), at: Date.now(),
  };
  if (net.mode === "cloud" && net.roomId) {
    const { fs, db } = fb;
    await fs.addDoc(fs.collection(db, "rooms", net.roomId, "plays"), rec);
    return;
  }
  const list = readPlays(net.roomId); list.push(rec);
  localStorage.setItem(PKEY(net.roomId), JSON.stringify(list.slice(-500)));
}
// 반 하나의 학습 기록 전체 (클라우드에서는 관리자만 읽을 수 있음)
export async function fetchPlays(roomId) {
  if (net.mode === "cloud" && roomId) {
    const { fs, db } = fb;
    const snap = await fs.getDocs(fs.collection(db, "rooms", roomId, "plays"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return readPlays(roomId);
}
export async function resetPlays(roomId) {
  if (net.mode === "cloud" && roomId) {
    const { fs, db } = fb;
    const snap = await fs.getDocs(fs.collection(db, "rooms", roomId, "plays"));
    const ids = snap.docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += 400) {
      const b = fs.writeBatch(db);
      ids.slice(i, i + 400).forEach((id) => b.delete(fs.doc(db, "rooms", roomId, "plays", id)));
      await b.commit();
    }
    return;
  }
  localStorage.removeItem(PKEY(roomId));
}
