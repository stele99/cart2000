// Aller Ton wird live erzeugt: Motoren, Effekte und eigene Musik (Step-Sequencer)
let ac, master, music, sfx, noiseBuf, muted = false;
try { muted = localStorage.getItem('kk_mute') === '1'; } catch {}
export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = muted ? 0 : .8; master.connect(comp);
    music = ac.createGain(); music.gain.value = .3; music.connect(master); sfx = ac.createGain(); sfx.gain.value = .75; sfx.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume();
}
export const isMuted = () => muted;
export function setMuted(m) { muted = m; try { localStorage.setItem('kk_mute', m ? '1' : '0'); } catch {} if (master) master.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .02); }
export const state = () => ac?.state;
let an; // Messpunkt fuer Tests: Lautstaerke am Ausgang
export function level() { if (!ac) return 0; if (!an) { an = ac.createAnalyser(); an.fftSize = 2048; master.connect(an); } const b = new Float32Array(2048); an.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((a, x) => a + x * x, 0) / 2048); }

function tone(f0, f1, dur, type = 'square', vol = .2, at = 0, out = sfx) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02); }
function noise(dur, f0, f1, vol = .3, at = 0, type = 'bandpass', out = sfx) { if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + .02); }
export const play = (k, v = 1) => {
  if (!ac || v < .03) return;
  switch (k) {
    case 'click': tone(520, 780, .07, 'triangle', .25); break;
    case 'beep': tone(440, 440, .22, 'square', .2); break;
    case 'go': tone(880, 880, .6, 'square', .22); tone(1320, 1320, .6, 'triangle', .2); break;
    case 'rocket': noise(3.6, 300, 3800, .3 * v); tone(180, 1500, 1.1, 'sawtooth', .14 * v); tone(90, 260, 3.4, 'triangle', .2 * v); break;
    case 'loop': noise(1.5, 400, 2600, .22 * v); tone(220, 880, .75, 'triangle', .16 * v); tone(880, 330, .8, 'triangle', .12 * v, .75); break;
    case 'jump': tone(260, 760, .35, 'triangle', .22 * v); noise(.3, 700, 2400, .2 * v); break;
    case 'land': tone(120, 50, .18, 'sine', .4 * v); noise(.16, 900, 250, .3 * v); break;
    case 'fall': tone(620, 90, .9, 'triangle', .25 * v); break;
    case 'back': tone(330, 660, .25, 'triangle', .18 * v); break;
    case 'boost': noise(.7, 500, 3200, .4 * v); tone(140, 620, .5, 'sawtooth', .16 * v); break;
    case 'pick': [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => tone(600 + (i * 5 % 7) * 90, 600 + (i * 5 % 7) * 90, .09, 'triangle', .16 * v, i * .13)); break;
    case 'got': tone(784, 784, .1, 'triangle', .28); tone(1175, 1175, .22, 'triangle', .28, .09); break;
    case 'hit': noise(.4, 2400, 200, .55 * v, 0, 'lowpass'); tone(700, 90, .75, 'sawtooth', .2 * v); break;
    case 'block': tone(1400, 500, .3, 'sine', .3 * v); break;
    case 'drop': tone(500, 160, .22, 'sine', .35 * v); noise(.2, 900, 300, .2 * v); break;
    case 'shoot': tone(1300, 220, .3, 'sawtooth', .2 * v); break;
    case 'shield': tone(300, 900, .4, 'sine', .3 * v); tone(450, 1350, .4, 'sine', .15 * v, .08); break;
    case 'wall': noise(.18, 700, 150, .5, 0, 'lowpass'); break;
    case 'bump': tone(190, 70, .16, 'triangle', .45); break;
    case 'lap': [659, 880, 1109].forEach((f, i) => tone(f, f, .16, 'square', .15, i * .1)); break;
    case 'win': [523, 659, 784, 659, 784, 1047].forEach((f, i) => { tone(f, f, i === 5 ? .7 : .18, 'square', .17, i * .14); tone(f / 2, f / 2, .2, 'triangle', .25, i * .14); }); break;
    case 'done': [440, 523, 494, 392].forEach((f, i) => tone(f, f, .3, 'triangle', .25, i * .18)); break;
  }
};

// Dauergeraeusche: ein Motor pro Kart, dazu Driftquietschen
export class Engine {
  constructor(own) { this.own = own; if (!ac) return; this.a = ac.createOscillator(); this.b = ac.createOscillator(); this.a.type = 'sawtooth'; this.b.type = 'square'; this.f = ac.createBiquadFilter(); this.f.type = 'lowpass'; this.g = ac.createGain(); this.g.gain.value = 0; this.a.connect(this.f); this.b.connect(this.f); this.f.connect(this.g).connect(sfx); this.a.start(); this.b.start(); if (own) { this.n = ac.createBufferSource(); this.n.buffer = noiseBuf; this.n.loop = true; this.nf = ac.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.Q.value = 5; this.nf.frequency.value = 1500; this.ng = ac.createGain(); this.ng.gain.value = 0; this.n.connect(this.nf).connect(this.ng).connect(sfx); this.n.start(); } }
  set(v, dist, drift, off, boost) { if (!this.g) return; const t = ac.currentTime, r = Math.min(1.35, Math.abs(v) / 30), gear = r < .33 ? r * 3 : r < .66 ? .35 + (r - .33) * 2.2 : .45 + (r - .66) * 1.7, f = 48 + gear * 75 + (boost ? 30 : 0); this.a.frequency.setTargetAtTime(f, t, .05); this.b.frequency.setTargetAtTime(f * .5, t, .05); this.f.frequency.setTargetAtTime(260 + r * 900, t, .05); this.g.gain.setTargetAtTime(this.own ? .1 : .11 / (1 + dist * dist / 90), t, .06); if (this.ng) { this.ng.gain.setTargetAtTime(drift ? .16 : off && v > 5 ? .1 : 0, t, .04); this.nf.frequency.setTargetAtTime(drift ? 1500 : 320, t, .04); } }
  stop() { if (!this.g) return; const t = ac.currentTime; for (const g of [this.g, this.ng]) g?.gain.setTargetAtTime(0, t, .05); for (const o of [this.a, this.b, this.n]) o?.stop(t + .4); this.g = null; }
}

// Musik: Akkorde je Takt, Melodie in 16teln (Halbtoene ueber Grundton, '.' = Pause)
const SONGS = [
  { bpm: 126, root: 48, ch: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], lead: ['7..9..12.9.7..4.', '9..12..9..7.4...', '5.9..12.14..12.9.', '11..7..14.11..7..'], wave: 'triangle', swing: .16 },
  { bpm: 138, root: 45, ch: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], lead: ['12...15.14.12.7..', '8..12...15.12....', '10..7.10.15..14.', '14..10..17.14.10.'], wave: 'square', swing: 0 },
  { bpm: 148, root: 41, ch: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [3, 7, 10]], lead: ['12.12..10.7..3.5.', '7...3.5.7..10....', '12.8..5.8.12..15.', '14..10.7..10.3...'], wave: 'sawtooth', swing: 0 },
  { bpm: 132, root: 43, ch: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: ['12..7.4.7.12..14.', '9...12.9.5...7..', '11.14..11.7..9.11.', '12..16.14.12.....'], wave: 'triangle', swing: .22 },
  { bpm: 128, root: 50, ch: [[0, 4, 7], [9, 12, 16], [2, 5, 9], [7, 11, 14]], lead: ['7..11.12..16..14.', '16...12..9..12...', '14..9..5..9.14...', '11.14..19.14..11.'], wave: 'triangle', swing: .1 },
  { bpm: 146, root: 45, ch: [[0, 4, 7], [7, 11, 14], [5, 9, 12], [0, 4, 7]], lead: ['12.12.16..12..7..', '14.14.19..14..11.', '17..16.14.12..9..', '7..12.16.19..12..'], wave: 'square', swing: .12 },
];
const parse = s => { const out = []; for (const m of s.matchAll(/\d+|\./g)) out.push(m[0] === '.' ? null : +m[0]); while (out.length < 16) out.push(null); return out.slice(0, 16); };
for (const s of SONGS) s.lead = s.lead.map(parse);
const hz = n => 440 * 2 ** ((n - 69) / 12);
let timer = 0, tempo = 1;
// Eingespielte Stuecke (Suno) mit taktgenauer Schleife in Sekunden; Strecken ohne Datei nutzen den Sequencer
const FILES = { neon: [6, 104.96908], turbo: [6, 65.17267], valley: [6, 33.56617], sunlit: [6, 105.45075] }, TRACK = ['turbo', null, 'neon', null, 'valley', 'sunlit'];
let song = null, wanted = 0, loaded = {};
const load = name => {
  if (loaded.name !== name) { // immer nur ein Stueck im Speicher
    const me = loaded = { name }; me.buf = fetch(new URL(`../music/${name}.mp3`, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no)));
    me.buf.catch(() => { if (loaded === me) loaded = {}; });
  }
  return loaded.buf;
};
export const preload = id => { if (ac && TRACK[id]) load(TRACK[id]).catch(() => {}); };
function playFile(name, vol, fallback) {
  const turn = wanted; load(name).then(buf => {
    if (turn !== wanted) return; const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; src.loop = true; [src.loopStart, src.loopEnd] = FILES[name];
    src.playbackRate.value = tempo; g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(vol, ac.currentTime + .15); src.connect(g).connect(music); src.start(0, FILES[name][0]); song = { src, g, name };
  }).catch(() => { if (turn === wanted) fallback?.(); });
}
export const playing = () => song?.name || (timer ? 'sequencer' : menuOn ? 'laedt' : null);
let menuOn = false;
export function menuMusic() { if (!ac || menuOn) return; stopMusic(); tempo = 1; menuOn = true; playFile('turbo', .9, () => { menuOn = false; }); }
export const setTempo = v => { tempo = v; song?.src.playbackRate.setTargetAtTime(1 + (v - 1) * .5, ac.currentTime, .3); };
export function startMusic(id) { stopMusic(); if (!ac) return; tempo = 1; TRACK[id] ? playFile(TRACK[id], 1.5, () => sequencer(id)) : sequencer(id); }
function sequencer(id) {
  const s = SONGS[id]; let step = 0, at = ac.currentTime + .1;
  const run = () => {
    if (ac.state !== 'running') return; if (at < ac.currentTime - .2) at = ac.currentTime + .05;
    while (at < ac.currentTime + .25) {
      const d = 60 / s.bpm / 4 / tempo, bar = (step >> 4) % 4, i = step & 15, sec = (step >> 6) % 4, c = s.ch[bar], o = at - ac.currentTime + (i % 2 ? d * s.swing : 0);
      if (i % 4 === 0) { tone(130, 42, .16, 'sine', .75, o, music); } if (i % 8 === 4) noise(.13, 1900, 900, .5, o, 'bandpass', music); if (i % 2 === 0) noise(.035, 8000, 7000, i % 4 === 2 ? .3 : .14, o, 'highpass', music);
      if ([0, 3, 6, 8, 11, 14].includes(i)) { const n = hz(s.root - 12 + c[0] % 12 + (i === 6 || i === 14 ? 12 : 0)); tone(n, n, d * 1.8, 'sawtooth', .24, o, music); }
      if (sec !== 1 && i % 4 === 2) for (const n of c) tone(hz(s.root + 12 + n), hz(s.root + 12 + n), d * 1.5, 'triangle', .13, o, music);
      if (sec) { const n = s.lead[bar][sec === 2 ? i : (i + (bar === 3 ? 0 : 0))]; if (n !== null) { const f = hz(s.root + 24 + n + (sec === 3 && i > 11 ? 12 : 0)); tone(f, f, d * 2.4, s.wave, s.wave === 'triangle' ? .34 : .15, o, music); } } else { const f = hz(s.root + 24 + c[i % 3]); tone(f, f, d, 'triangle', .13, o, music); }
      at += d; step++;
    }
  };
  timer = setInterval(run, 60); run();
}
export function stopMusic() { wanted++; menuOn = false; clearInterval(timer); timer = 0; if (song) { const { src, g } = song, t = ac.currentTime; song = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .08); src.stop(t + .5); } }
