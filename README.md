# 보카 리그 · VOCA LEAGUE

같은 반 친구들과 겨루는 고교 영어 3종 리그. 휴대폰 세로 화면용 웹 게임입니다.

| 단계 | 게임 | 주제 | 문제 은행 |
|---|---|---|---|
| 🟢 초급 | 시간을 맞추는 시계공 | 시제·동사 형태 어법 (7개 포인트) | 95문항 (유형 7 × 난이도 3, 고르게 출제) + 보스 12 |
| 🟡 중급 | 다의어 배드민턴 | 고등 다의어 | 48단어 × 뜻 3 × 문장 4 = 576문장 (한 판에 서로 다른 단어 13개, 7점 선승) |
| 🔴 고급 | 거짓 단어 감별소 | 문맥상 적절하지 않은 낱말 | 자체 제작 모의고사형 지문 30개 (후보 150개) |

**점수:** 정답 +100 · 남은 1초당 +10 · 단계 클리어 +500 · 등급 S/A/B/C(정답률)

## 1. GitHub Pages로 공개하기

1. 저장소가 **Public**인지 확인 (Settings → General → 맨 아래 Danger Zone → Change visibility)
2. **Settings → Pages**
3. Source: **Deploy from a branch**, Branch: **main** / **/(root)** → Save
4. 1~2분 뒤 `https://borigang.github.io/clanqueenintokorea/` 에서 접속

Firebase 설정 전에도 바로 플레이할 수 있어요 (랭킹은 각 기기에만 저장되는 **로컬 모드**).

## 2. 반 실시간 랭킹 켜기 (Firebase, 무료)

1. <https://console.firebase.google.com> → **프로젝트 추가** (이름 예: voca-league, 애널리틱스 꺼도 됨)
2. 왼쪽 **빌드 → Authentication → 시작하기 → 로그인 방법 → 익명** 사용 설정
3. **빌드 → Firestore Database → 데이터베이스 만들기** → 위치 `asia-northeast3 (서울)` → 프로덕션 모드
4. Firestore **규칙** 탭에 이 저장소의 `firestore.rules` 내용을 붙여 넣고 **게시**
5. 프로젝트 설정(⚙️) → **내 앱 → 웹(</>)** 앱 등록 → 나오는 `firebaseConfig`를 `js/firebase-config.js`에 붙여 넣기
6. Authentication → 설정 → **승인된 도메인**에 `borigang.github.io` 추가

## 3. 수업/발표에서 쓰는 법

1. 첫 화면 아래 **선생님 메뉴** → 관리판에서 **1~11반 링크 한 번에 만들기** (반별 칸을 눌러 하나씩 만들어도 됨)
2. 반 칸을 누르면 그 반의 **학생용 링크·QR**(크게 보기 가능)과 기록 목록이 나옴 → 학생은 반이 고정되고 이름만 입력 → 랭킹은 그 반 기록만 표시
3. **통합 관리 링크**(`#hub=…`)는 선생님만 보관 — 다른 기기에서 열면 같은 관리판이 열리고 기록 삭제·반별 초기화 가능
4. **학습 통계**: 관리판의 "1학년 전체 학습 통계"(반별 비교) 또는 반 화면의 "학습 통계" — 단계별 평균 정답률, 초급 유형별·중급 단어별·고급 지문별 정답률, 많이 틀린 문제 TOP 5. 학생 이름 없이 문제별 정답 여부만 모읍니다.
5. 게임 중 다른 앱으로 가거나 화면이 꺼지면 자동으로 일시정지되고, 돌아와서 "계속하기"를 누르면 이어집니다.
6. 🏆 반 랭킹: 단계별 1등, TOP 10, 내 순위 (각자 최고 기록만 반영, 실시간)

## 파일 구조

```
index.html            진입점
css/style.css         디자인
js/app.js             홈·결과·랭킹·선생님 메뉴·일시정지
js/stats.js           선생님용 학습 통계
js/net.js             Firebase / 로컬 저장소
js/firebase-config.js Firebase 설정 (비우면 로컬 모드)
js/games/*.js         세 게임
js/data/*.js          문제 은행 (수정·추가 가능)
vendor/three/         three.js r170 (외부 CDN 없이 3D가 뜨도록 직접 포함, MIT)
firestore.rules       Firestore 보안 규칙
```

문제를 추가하려면 `js/data/` 파일에 같은 형식으로 한 줄씩 넣으면 됩니다.

## 그래픽 에셋 출처
- HDRI·텍스처(`assets/hdr`, `assets/tex`): [Poly Haven](https://polyhaven.com) — CC0 (school_hall, studio_small_09, photo_studio_loft_hall, wood_table_001, fabric_leather_02). HDR은 밝기 정보를 유지한 채 512px로 줄여 용량을 약 1/4로 줄였습니다.
- 상대 선수 모델(`assets/models/Xbot.glb`): three.js 예제 모델 (Mixamo 리그). 다른 Mixamo 캐릭터(.glb)로 바꾸려면 `assets/models/`에 넣고 `js/games/badminton.js`의 `HUMAN` 값을 파일 이름으로 바꾸면 됩니다. (기본 모델은 애니메이션을 빼고 meshopt로 압축해 2.9MB → 0.37MB)
- 화질: 홈 화면 오른쪽 위 버튼으로 ⚡자동 / ✨고화질 / 🔋저사양 전환. 자동은 프레임이 떨어지면 해상도를 스스로 낮춥니다.
