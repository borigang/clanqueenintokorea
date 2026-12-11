// Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) → SDK 설정의 firebaseConfig를 아래에 붙여 넣으세요.
// 비워 두면(null) 랭킹이 각 기기에만 저장되는 "로컬 모드"로 동작합니다.
// (이 값은 공개되어도 괜찮은 값입니다. 보안은 firestore.rules가 담당합니다.)
export const firebaseConfig = null;

/* 예시
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "voca-league.firebaseapp.com",
  projectId: "voca-league",
  storageBucket: "voca-league.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef",
};
*/
