// Firebase 설정 — 비워 두면(null) "데모 모드": 같은 PC·같은 브라우저 탭끼리만 연결된다.
// 실제 행사에서는 Firebase 콘솔 > 프로젝트 설정 > 웹 앱 의 firebaseConfig 를 그대로 붙여넣는다.
// 큰 화면에 뜨는 행사 이름 · 부제
window.EVENT = { title: '2026 신장내과 송년회', sub: '함께해서 빛났던 한 해, 고맙습니다' };
// QR·링크가 가리킬 실제 사이트 주소(큰 화면을 내 PC 로컬 주소로 열어도 QR 은 항상 이 주소)
window.SITE_URL = 'https://hassad83.github.io/party-games/';

// Firebase 웹 설정(공개용 식별자 — 비밀번호 아님. 접근 제한은 DB 규칙이 담당: rooms/ 만, 2027-01-31 까지)
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyBaOdMKIKUy2vdhWeyNHnBmjrQL_atHbIQ",
  authDomain: "neph-party-2026.firebaseapp.com",
  databaseURL: "https://neph-party-2026-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "neph-party-2026",
  appId: "1:917423153272:web:f0b7cba1dd3b4ac895cd8d"
};
/* 예시
window.FIREBASE_CONFIG = {
  apiKey: "....",
  authDomain: "xxxx.firebaseapp.com",
  databaseURL: "https://xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "xxxx",
  appId: "...."
};
*/
