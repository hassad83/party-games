// 핀볼 경품추첨: 참가자 이름 공을 위에서 떨어뜨려, 결승선을 먼저 지나는 공이 당첨.
// 큰 화면 한 곳에서만 물리 계산을 하고, 당첨자만 서버에 기록한다(폰은 구경).
const Draw = (() => {
  const W = 600;                                // 판 너비(월드 단위). 높이는 참가자 수에 따라 정해짐
  const CFG = { G: 900, DRAG: 1.8, E_PEG: .45, E_BALL: .3, SUB: 8, COURSE: 4200 };
  let cv = null, cx = null, balls = [], pegs = [], segs = [], spin = [], H = 4000, gateY = 0, finY = 0;
  let released = false, winner = null, onWin = null, camY = 0, conf = [], elapsed = 0;

  // ---- 판 만들기 ----
  function setup(list, cb) {
    onWin = cb; winner = null; released = false; conf = []; elapsed = 0; camY = 0;
    const n = list.length;
    const r = n <= 20 ? 15 : n <= 45 ? 12 : n <= 80 ? 10 : 8;               // 사람이 많을수록 공을 작게
    const L = list.slice();
    for (let i = L.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; }   // 입장 순서와 무관하게 섞기
    const gap = 2.3 * r, cols = Math.max(1, Math.floor((W - 20) / gap)), rows = Math.ceil(n / cols);
    gateY = 30 + rows * gap + r;                                              // 출발 칸막이 높이
    balls = L.map((p, i) => ({
      pid: p.pid, n: p.n, r, hue: (i * 137.5) % 360, still: 0, out: false,
      x: 10 + r * 1.2 + (i % cols) * gap + (Math.random() - .5) * 3, y: 30 + Math.floor(i / cols) * gap + r, vx: 0, vy: 0
    }));
    // 핀: 엇갈린 격자 + 약간의 흔들림(매번 다른 판)
    pegs = []; segs = []; spin = [];
    const top = gateY + 120; H = top + CFG.COURSE; finY = H - 40;
    const spinY = [top + 1000, top + 2050, top + 3050];                       // 회전 막대 구간
    for (let y = top, row = 0; y < H - 420; y += 62, row++) {
      if (spinY.some(s => Math.abs(y - s) < 115)) continue;
      const off = row % 2 ? 31 : 0;
      for (let x = 16 + off; x <= W - 12; x += 62) pegs.push({ x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 6, r: 6 });
    }
    spinY.forEach((y, k) => {
      const d = k % 2 ? 1 : -1;
      spin.push({ cx: W * .28, cy: y, len: 100, a: Math.random() * 6, w: 2.3 * d });
      spin.push({ cx: W * .72, cy: y, len: 100, a: Math.random() * 6, w: -2.3 * d });
    });
    // 바닥 깔때기(한 번에 한두 개만 빠져나감 → 마지막까지 역전 가능)
    segs.push({ ax: 0, ay: H - 380, bx: W / 2 - r * 1.7, by: H - 70 }, { ax: W, ay: H - 380, bx: W / 2 + r * 1.7, by: H - 70 });
  }
  const release = () => { if (released) return; released = true; balls.forEach(b => { b.vx = (Math.random() - .5) * 80; }); };

  // ---- 충돌 ----
  // 공 b 와 선분(두께 th) 충돌. (vx0,vy0)는 선분 위 접촉점의 속도(회전 막대용)
  function hitSeg(b, ax, ay, bx, by, th, wv) {
    const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
    let u = ((b.x - ax) * ex + (b.y - ay) * ey) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = ax + ex * u, py = ay + ey * u, dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), m = b.r + th;
    if (d >= m || d === 0) return;
    const nx = dx / d, ny = dy / d; b.x = px + nx * m; b.y = py + ny * m;
    let svx = 0, svy = 0; if (wv) { svx = -wv.w * (py - wv.cy); svy = wv.w * (px - wv.cx); }
    const rvx = b.vx - svx, rvy = b.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx -= (1 + CFG.E_PEG) * vn * nx; b.vy -= (1 + CFG.E_PEG) * vn * ny; }
  }
  function sub(h) {
    for (const s of spin) s.a += s.w * h;
    for (const b of balls) {
      if (b.out) continue;
      b.vy += CFG.G * h; b.vx *= 1 - CFG.DRAG * .5 * h; b.vy *= 1 - CFG.DRAG * h;        // 공기저항 → 너무 빨라지지 않게
      b.x += b.vx * h; b.y += b.vy * h;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .5; }
      if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .5; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * .3; }
      if (!released) hitSeg(b, 0, gateY, W, gateY, 3);
      // 근처 핀만 검사(핀은 y 순으로 쌓여 있음 → 이분탐색)
      let lo = 0, hi = pegs.length; const yMin = b.y - b.r - 8;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (pegs[mid].y < yMin) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < pegs.length && pegs[i].y < b.y + b.r + 8; i++) {
        const p = pegs[i], dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), m = b.r + p.r;
        if (d < m && d > 0) {
          const nx = dx / d, ny = dy / d; b.x = p.x + nx * m; b.y = p.y + ny * m;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= (1 + CFG.E_PEG) * vn * nx + (Math.random() - .5) * 12; b.vy -= (1 + CFG.E_PEG) * vn * ny; }
        }
      }
      for (const s of spin) if (Math.abs(b.y - s.cy) < s.len + b.r) {
        const c = Math.cos(s.a) * s.len, sn = Math.sin(s.a) * s.len;
        hitSeg(b, s.cx - c, s.cy - sn, s.cx + c, s.cy + sn, 5, s);
      }
      if (b.y > H - 400) for (const s of segs) hitSeg(b, s.ax, s.ay, s.bx, s.by, 4);
    }
    // 공끼리: y 로 정렬한 뒤 가까운 것만 비교
    const A = balls.filter(b => !b.out).sort((p, q) => p.y - q.y);
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      for (let j = i + 1; j < A.length && A[j].y - a.y < a.r + A[j].r; j++) {
        const b = A[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
        if (d >= m || d === 0) continue;
        const nx = dx / d, ny = dy / d, o = (m - d) / 2;
        a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) { const k = (1 + CFG.E_BALL) * vn / 2; a.vx += k * nx; a.vy += k * ny; b.vx -= k * nx; b.vy -= k * ny; }
      }
    }
  }
  function step(dt) {
    const h = dt / CFG.SUB;
    for (let i = 0; i < CFG.SUB; i++) sub(h);
    if (released) elapsed += dt;
    for (const b of balls) {
      if (b.out) continue;
      // 핀 위에 얹혀 멈춘 공은 살짝 쳐서 다시 굴린다
      if (released && Math.hypot(b.vx, b.vy) < 10) { b.still += dt; if (b.still > .7) { b.vx = (Math.random() < .5 ? -1 : 1) * 140; b.vy = -80; b.still = 0; } } else b.still = 0;
      if (released && !winner && b.y > finY) { winner = b; burst(b); onWin && onWin(b); }
      if (b.y > H + 60) b.out = true;
    }
    for (const c of conf) { c.vy += 600 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.life -= dt; }
    conf = conf.filter(c => c.life > 0);
  }
  function burst(b) { for (let i = 0; i < 160; i++) { const a = Math.random() * Math.PI * 2, s = 150 + Math.random() * 450; conf.push({ x: b.x, y: finY, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 300, life: 1.5 + Math.random(), hue: Math.random() * 360 }); } }

  // 현재 순위(아래로 많이 내려간 순)
  const order = () => {
    const a = balls.slice().sort((p, q) => q.y - p.y);
    if (winner) { a.splice(a.indexOf(winner), 1); a.unshift(winner); }
    return a;
  };

  // ---- 그리기 ----
  function render() {
    if (!cv) return;
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const sc = Math.min(w / W, h / 520), bw = W * sc, ox = (w - bw) / 2, visH = h / sc;   // 너비에 맞추고 세로는 카메라가 따라감
    const lead = winner || order()[0];
    const tgt = released && lead ? Math.min(Math.max(0, lead.y - visH * .55), H + 40 - visH) : 0;
    camY += (tgt - camY) * .08;
    c.save(); c.translate(ox, 0); c.scale(sc, sc); c.translate(0, -camY);
    // 판
    c.fillStyle = '#2b0c19'; c.fillRect(0, camY - 10, W, visH + 20);
    // 결승선(체크무늬)
    for (let i = 0; i < W / 20; i++) { c.fillStyle = i % 2 ? '#fff' : '#111'; c.fillRect(i * 20, finY, 20, 10); c.fillStyle = i % 2 ? '#111' : '#fff'; c.fillRect(i * 20, finY + 10, 20, 10); }
    c.fillStyle = '#f2c14e'; c.font = 'bold 22px "Noto Sans KR"'; c.textAlign = 'center'; c.fillText('FINISH', W / 2, finY - 12);
    // 핀
    c.fillStyle = '#f2c14e';
    for (const p of pegs) { if (p.y < camY - 20 || p.y > camY + visH + 20) continue; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }
    // 회전 막대
    c.strokeStyle = '#ff4d7d'; c.lineWidth = 10; c.lineCap = 'round';
    for (const s of spin) { const x = Math.cos(s.a) * s.len, y = Math.sin(s.a) * s.len; c.beginPath(); c.moveTo(s.cx - x, s.cy - y); c.lineTo(s.cx + x, s.cy + y); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(s.cx, s.cy, 6, 0, 7); c.fill(); }
    // 깔때기·출발 칸막이
    c.strokeStyle = '#d9d2cf'; c.lineWidth = 8;
    for (const s of segs) { c.beginPath(); c.moveTo(s.ax, s.ay); c.lineTo(s.bx, s.by); c.stroke(); }
    if (!released) { c.strokeStyle = '#ff4d7d'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, gateY); c.lineTo(W, gateY); c.stroke(); }
    // 공 + 이름(앞선 8명은 옆에 이름표, 나머지는 첫 글자)
    const top8 = new Set(order().slice(0, 8));
    for (const b of balls) {
      if (b.y < camY - 40 || b.y > camY + visH + 40) continue;
      c.fillStyle = `hsl(${b.hue},80%,62%)`; c.strokeStyle = b === winner ? '#f2c14e' : '#fff'; c.lineWidth = b === winner ? 5 : 2;
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill(); c.stroke();
      if (released && top8.has(b)) {
        c.font = `900 ${Math.max(13, b.r * 1.15)}px "Noto Sans KR"`; c.textAlign = b.x > W - 140 ? 'right' : 'left';
        const tx = b.x + (c.textAlign === 'left' ? b.r + 4 : -b.r - 4);
        c.lineWidth = 4; c.strokeStyle = '#1c0710'; c.strokeText(b.n, tx, b.y + 5); c.fillStyle = '#fff'; c.fillText(b.n, tx, b.y + 5);
      } else if (b.r * sc >= 12) {
        c.font = `900 ${b.r}px "Noto Sans KR"`; c.textAlign = 'center'; c.fillStyle = '#1c0710'; c.fillText(b.n.slice(0, 1), b.x, b.y + b.r * .38);
      }
    }
    for (const p of conf) { c.fillStyle = `hsl(${p.hue},90%,60%)`; c.fillRect(p.x - 4, p.y - 4, 8, 8); }
    c.restore();
  }

  return {
    mount(el) { cv = el; cx = el.getContext('2d'); },
    setup, release, step, render, order,
    get released() { return released; }, get winner() { return winner; }, get count() { return balls.length; }, get elapsed() { return elapsed; },
    cfg: CFG
  };
})();
