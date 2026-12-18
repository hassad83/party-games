// 큰 화면 스피커용 음악·효과음. 음원 파일 없이 WebAudio 로 직접 합성한다(저작권 걱정 없음).
// 브라우저 정책상 화면을 한 번 클릭해야 소리가 난다 → Sound.unlock() 을 클릭 이벤트에서 부른다.
const Sound = (() => {
  let ac = null, master = null, noise = null, timer = null, plan = null, nextT = 0, step = 0;
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);                 // MIDI 음번호 → 주파수

  function unlock() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ac.createDynamicsCompressor();                     // 여러 소리가 겹쳐도 찢어지지 않게
      master = ac.createGain(); master.gain.value = .75;
      master.connect(comp).connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);        // 스네어·하이햇용 백색잡음 1초
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume();
  }
  const ok = () => !!ac && ac.state === 'running';

  // ---- 악기 ----
  function tone(type, f, t, d, vol, cut) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0005, t + d);
    let n = o; if (cut) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; o.connect(fl); n = fl; }
    n.connect(g).connect(master); o.start(t); o.stop(t + d + .02);
  }
  function kick(t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .12);   // 음높이를 급히 떨어뜨려 '쿵'
    g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(master); o.start(t); o.stop(t + .2);
  }
  function hiss(t, d, vol, hp) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * .5); s.stop(t + d + .02);
  }

  // ---- 배경음악: Am–F–C–G 진행, 16분음표 단위. 템포는 bpmAt(경과초)로 매 박마다 다시 계산 ----
  const CH = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];   // 화음 구성음
  const BASS = [45, 41, 48, 43];                                          // 마디별 베이스 근음
  const ARP = [0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 2, 3, 2, 1];             // 아르페지오 순서(3 = 근음 한 옥타브 위)
  function playStep(i, t, bpm) {
    const s = i % 16, bar = Math.floor(i / 16) % 4, sp = 60 / bpm / 4, hot = bpm >= 175;
    if (s % 4 === 0) kick(t);
    if (hot && s % 4 === 2 && s !== 14) kick(t);                           // 빨라지면 킥을 두 배로
    if (s === 4 || s === 12) hiss(t, .12, .35, 1200);
    if (hot || s % 2 === 0) hiss(t, .03, hot ? .12 : .09, 7000);
    if (s % 2 === 0) tone('sawtooth', mf(BASS[bar] + (s % 4 === 2 ? 12 : 0)), t, sp * 1.8, .22, 700);
    const c = CH[bar], k = ARP[s], m = (k === 3 ? c[0] + 12 : c[k]) + 12;
    tone('square', mf(m), t, sp * .9, hot ? .075 : .06, 3500);
  }
  function sched() {
    if (!plan) return;
    while (nextT < ac.currentTime + .12) {
      const sec = nextT - plan.t0;
      if (sec >= plan.dur) { stopMusic(); return; }
      const bpm = plan.bpmAt(Math.max(0, sec));
      if (sec >= 0) playStep(step++, nextT, bpm);
      nextT += 60 / bpm / 4;
    }
  }
  // delaySec 뒤(음수면 이미 지난 시점)를 0초로 보고 durSec 동안 연주
  function startMusic(bpmAt, durSec, delaySec) {
    if (!ok()) return; stopMusic();
    const t0 = ac.currentTime + delaySec;
    plan = { bpmAt, dur: durSec, t0 }; step = 0; nextT = Math.max(ac.currentTime + .03, t0);
    if (nextT > t0) step = Math.round((nextT - t0) / (60 / bpmAt(0) / 4));   // 중간에 화면을 새로 켠 경우 박자 근사
    timer = setInterval(sched, 25);
  }
  function stopMusic() { plan = null; if (timer) clearInterval(timer); timer = null; }

  // ---- 효과음 ----
  const beep = (f, d = .1, vol = .25) => { if (ok()) tone('square', f, ac.currentTime, d, vol, 4000); };
  const go = () => { if (!ok()) return; const t = ac.currentTime; tone('square', 880, t, .35, .3, 5000); tone('square', 1320, t, .35, .2, 5000); };
  const horn = () => { if (!ok()) return; const t = ac.currentTime; [392, 494, 587].forEach(f => tone('sawtooth', f, t, .9, .18, 2500)); hiss(t, .4, .3, 800); };
  const fanfare = () => {
    if (!ok()) return; const t = ac.currentTime;
    [[60, 0], [64, .14], [67, .28], [72, .42], [67, .62], [72, .76]].forEach(([m, dt]) => {
      tone('square', mf(m + 12), t + dt, dt > .7 ? 1 : .2, .14, 5000); tone('sawtooth', mf(m - 12), t + dt, dt > .7 ? 1 : .2, .14, 1200);
    });
    kick(t); kick(t + .42); kick(t + .76); hiss(t + .76, .6, .25, 3000);
  };
  const tick = () => { if (ok()) hiss(ac.currentTime, .025, .35, 5000); };

  return { unlock, ok, startMusic, stopMusic, beep, go, horn, fanfare, tick };
})();
