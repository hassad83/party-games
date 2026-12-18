// 공통: 방 번호 · 백엔드(Firebase 또는 데모) · 게임 정의 · 순위 계산
const QS = new URLSearchParams(location.search);
const ROOM = (QS.get('room') || 'icu2026').replace(/[^\w-]/g, '');      // 방 이름(영문·숫자만)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
// 참가자·큰 화면 주소의 기준. config 의 SITE_URL 이 있으면 그걸 쓴다(로컬로 열어도 QR 이 실제 사이트로 가도록)
const SITE = window.SITE_URL || new URL('.', location.href).href;

// ---- 데모 백엔드: localStorage 하나를 DB처럼 쓰고 탭끼리 BroadcastChannel/storage 이벤트로 알린다 ----
function makeLocal() {
  const KEY = 'pg_localdb';
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('pg') : null;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const clone = v => v == null ? null : JSON.parse(JSON.stringify(v));
  const getAt = (o, p) => { for (const k of p.split('/').filter(Boolean)) { if (o == null) return null; o = o[k]; } return o ?? null; };
  const setAt = (o, p, v) => {
    const ks = p.split('/').filter(Boolean); let c = o;
    ks.slice(0, -1).forEach(k => { if (typeof c[k] !== 'object' || c[k] === null) c[k] = {}; c = c[k]; });
    const last = ks[ks.length - 1];
    if (v === null || v === undefined) delete c[last]; else c[last] = v;
  };
  let db = load(); const subs = [];
  const fire = () => subs.forEach(s => s.cb(clone(getAt(db, s.path))));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} bc && bc.postMessage(1); fire(); };
  const refresh = () => { db = load(); fire(); };
  if (bc) bc.onmessage = refresh;
  addEventListener('storage', e => { if (e.key === KEY) refresh(); });
  const base = p => 'rooms/' + ROOM + '/' + p;
  return {
    mode: 'demo', offset: () => 0,
    set(p, v) { db = load(); setAt(db, base(p), v); save(); },
    update(p, o) { db = load(); for (const k in o) setAt(db, base(p) + '/' + k, o[k]); save(); },
    on(p, cb) { const s = { path: base(p), cb }; subs.push(s); cb(clone(getAt(db, s.path))); return () => subs.splice(subs.indexOf(s), 1); }
  };
}

// ---- Firebase 실시간 DB 백엔드 ----
function makeFirebase() {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  const d = firebase.database(); let off = 0;
  d.ref('.info/serverTimeOffset').on('value', s => off = s.val() || 0);   // 서버 시계와의 차이 → 모든 폰이 같은 순간에 시작
  const r = p => d.ref('rooms/' + ROOM + '/' + p);
  return {
    mode: 'firebase', offset: () => off,
    set: (p, v) => r(p).set(v),
    update: (p, o) => r(p).update(o),
    on(p, cb) { const h = s => cb(s.val()); r(p).on('value', h); return () => r(p).off('value', h); }
  };
}

const B = (window.FIREBASE_CONFIG && window.firebase) ? makeFirebase() : makeLocal();
const now = () => Date.now() + B.offset();

// ---- 게임 정의 ----
const GAMES = {
  tap:   { name: '연타왕',     dur: 10, hint: '화면 아무 데나 최대한 빨리 두드리세요. 손가락 여러 개 OK.' },
  shake: { name: '흔들기',     dur: 10, hint: '폰을 꽉 쥐고 마구 흔드세요. 떨어뜨리지 않게!' },
  rub:   { name: '문지르기왕', dur: 10, hint: '화면을 최대한 많이 문지르세요. 여러 손가락 OK.' },
  mole:  { name: '두더지잡기', dur: 20, hint: '두더지를 잡으세요. 10초 뒤부터 엄청 빨라지고, 헛손질하면 0.5초 정지!' },
  timer: { name: '초 맞히기',  dur: 0,  timed: true, hint: '' },
  draw:  { name: '핀볼 경품추첨', dur: 600, draw: true, hint: '입장한 모든 분의 이름 공이 떨어집니다. 맨 먼저 바닥에 닿는 공이 당첨! 큰 화면을 보세요.' }
};

// 초 맞히기인지 / 핀볼 추첨인지
const isT = g => !!(GAMES[g] && GAMES[g].timed);
const isD = g => !!(GAMES[g] && GAMES[g].draw);
// 시계를 몇 초까지 보여줄지(사회자가 0~3초 선택, 0 = 블라인드). 값이 없던 예전 라운드는 3초
const revealOf = st => (st && st.reveal != null) ? +st.reveal : 3;
// 게임 이름 뒤에 붙는 설명(초 맞히기: 목표 초 + 블라인드 여부)
const tLabel = st => isT(st && st.game) ? ` · 목표 ${st.target}초${revealOf(st) ? '' : ' · 블라인드'}` : '';
// 안내문: 초 맞히기는 공개 시간에 따라 문구가 달라진다
const hintOf = st => {
  const g = GAMES[st && st.game]; if (!g) return '';
  if (!isT(st.game)) return g.hint;
  const rv = revealOf(st);
  return rv ? `시계는 ${rv}초까지만 보입니다. 목표 초라고 생각될 때 딱 한 번 터치!` : '시계가 처음부터 안 보입니다. 속으로 세다가 목표 초에 딱 한 번 터치!';
};

// 순위: 일반 게임은 점수 내림차순, 초 맞히기는 오차(ms) 오름차순
function ranking(scores, game) {
  const a = Object.entries(scores || {}).map(([pid, v]) => ({ pid, ...v }));
  if (isT(game)) return a.filter(x => typeof x.e === 'number').sort((x, y) => x.e - y.e);
  return a.filter(x => typeof x.s === 'number').sort((x, y) => y.s - x.s);
}
const fmtSec = ms => (ms / 1000).toFixed(2);

const MOLE_SVG = `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="62" rx="40" ry="38" fill="#8a5a3c"/><ellipse cx="50" cy="72" rx="26" ry="22" fill="#c99872"/><circle cx="36" cy="50" r="6" fill="#1c0710"/><circle cx="64" cy="50" r="6" fill="#1c0710"/><circle cx="38" cy="48" r="2" fill="#fff"/><circle cx="66" cy="48" r="2" fill="#fff"/><ellipse cx="50" cy="64" rx="9" ry="7" fill="#f08aa2"/><rect x="44" y="74" width="5" height="7" rx="1" fill="#fff"/><rect x="51" y="74" width="5" height="7" rx="1" fill="#fff"/></svg>`;
