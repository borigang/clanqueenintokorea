// Firebase 웹 앱 설정 (콘솔 → 프로젝트 설정 → 내 앱 → SDK 설정 및 구성)
// 이 값은 웹사이트에 공개되어도 괜찮은 값입니다. 데이터 보안은 firestore.rules가 담당합니다.
// null로 바꾸면 랭킹이 각 기기에만 저장되는 "로컬 모드"로 동작합니다.
export const firebaseConfig = {
  apiKey: "AIzaSyCKEvWExC-Y1I1yR-CKg9Xuo2OJaPKu0ss",
  authDomain: "clanqueen-11058.firebaseapp.com",
  projectId: "clanqueen-11058",
  storageBucket: "clanqueen-11058.firebasestorage.app",
  messagingSenderId: "1061689899420",
  appId: "1:1061689899420:web:2d3008eda5db90cb503059",
  measurementId: "G-783RK2X6TW",
};
