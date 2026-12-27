import * as T from '../vendor/three.js';
import { LOOP, Track, TRACKS, angDiff, WALL } from '../shared/track.js';
import { TROCKET, newKart, stepKart, bump, botInput, driftLevel } from '../shared/physics.js';
import { buildWorld } from './world.js';
import { makeKart, makeThing, Particles, DRIVERS } from './kart.js';
import * as snd from './audio.js';
import { SERVER } from './mode.js';
import { P2P } from './p2p.js';
import { Pipeline, TIERS } from './post.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), AUTO = Q.has('auto');
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let token; try { token = sessionStorage.kk_token ||= Math.random().toString(36).slice(2) + Date.now().toString(36); } catch { token = Math.random().toString(36).slice(2); }
let backRoom = null; try { backRoom = sessionStorage.kk_room || null; } catch {}
const remember = c => { backRoom = c; try { c ? sessionStorage.kk_room = c : delete sessionStorage.kk_room; } catch {} };

// ---------- 3D-Grundlage ----------
const canvas = $('gl');
let renderer; try { renderer = new T.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance' }); } catch { document.body.innerHTML = '<p style="color:#fff;padding:24px">Dieser Browser unterstützt kein WebGL. Bitte eine aktuelle Version von Chrome, Safari oder Firefox verwenden.</p>'; throw new Error('WebGL fehlt'); }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, .3, 1300), fx = new Particles(scene), pipe = new Pipeline(renderer); cam.layers.enable(1);
// Grafikstufe: 'auto' startet am Handy mittel, am Rechner hoch und regelt bei Ruckeln herunter
let quality = Q.get('q') ?? store('kk_gfx') ?? 'auto', tier, ratio;
const pickTier = () => { tier = quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 1 : 2) : Math.max(0, Math.min(2, +quality || 0)); ratio = Math.min(devicePixelRatio || 1, TIERS[tier].ratio); };
const resize = () => { pipe.setSize(innerWidth, innerHeight, ratio, tier); cam.aspect = innerWidth / innerHeight; world?.setGrass(TIERS[pipe.tier].grass); };
const slower = () => { if (ratio > .95) ratio = Math.max(.95, ratio * .85); else if (tier > 0) { tier--; ratio = Math.min(devicePixelRatio || 1, TIERS[tier].ratio); } else if (ratio > .7) ratio *= .85; else return; resize(); };
addEventListener('resize', () => resize());
let world, track, worldId = -1, envRT, pmrem;
pickTier(); resize();
function loadWorld(id) {
  if (worldId === id) return; if (world) { scene.remove(world.group); world.dispose(); }
  track = new Track(id); world = buildWorld(track); worldId = id; scene.add(world.group);
  scene.fog = new T.Fog(world.theme.fog, ...world.theme.fogD); world.setGrass(TIERS[pipe.tier].grass);
  pmrem ||= new T.PMREMGenerator(renderer); envRT?.dispose(); const es = new T.Scene(), sk = world.sky.clone(); sk.position.set(0, 0, 0); sk.scale.setScalar(.1); es.add(sk); envRT = pmrem.fromScene(es, .02, .1, 200); scene.environment = envRT.texture; scene.environmentIntensity = world.theme.env; renderer.compile(scene, cam); drawMapBase();
}

// ---------- Verbindung ----------
let ws, offset = 0, bestRtt = 1e9, room = null, race = null, urls = [], retry = 0;
let pending = null; // Tipp vor dem Verbindungsaufbau merken
const send = m => {
  if (p2p) { if (p2p.open) p2p.send(m); else if (m.t === 'create' || m.t === 'join') { pending = m; m.t === 'join' ? joinShow(m.code) : toast('Raum wird erstellt …', true); m.t === 'create' ? p2p.host() : p2p.join(m.code); } }
  else if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (m.t === 'create' || m.t === 'join') { pending = m; toast('Verbinde …', true); }
};
const srvNow = () => performance.now() + offset;
const opened = () => { retry = 0; if (p2p && !p2p.local) load.set(.9, 'Verbunden, Raum wird geöffnet …', .98); bestRtt = 1e9; send({ t: 'hello', token, ...profile(), back: backRoom }); for (let i = 0; i < 6; i++) setTimeout(ping, i * 120); toast(''); };
// Waehrend die Strecke gebaut wird, warten Nachrichten kurz
let hold = null; const receive = text => { if (hold) return hold.push(text); const m = JSON.parse(text); on[m.t]?.(m); };
// Alte Startseite aus dem Zwischenspeicher ohne Ladebalken: trotzdem spielbar bleiben
const load = window.KKL || { on: false, set() {}, show() {}, hide() {} }, paint = () => new Promise(ok => { const t = setTimeout(ok, 400); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok(); })); });
const joinShow = code => load.show(`Raum ${String(code).toUpperCase()} wird gesucht …`, .03, () => { pending = autoJoin = null; on.lost(); toast('Abgebrochen'); });
function joinStep(n, again) {
  if (!load.on || race) return;
  if (n === 0) again ? load.set(0, 'Neuer Versuch …', .3) : load.set(.05, 'Vermittlung wird angerufen …', .3);
  if (n === 1) load.set(.3, 'Raum wird gesucht …', .5);
  if (n === 2) load.set(.5, 'Raum gefunden, Handys verbinden sich …', .85);
  if (n === 3) load.set(0, 'Suche einen Weg durch das Netz …', .85);
}
const p2p = SERVER ? null : new P2P({
  opened, receive, step: joinStep,
  lostLink: () => toast('Verbindung unterbrochen, verbinde neu …', true),
  failed: m => { pending = null; on.lost(); toast(m); }, info: m => toast(m),
});
function connect() {
  if (p2p) { if (backRoom && !p2p.wasHost) { joinShow(backRoom); p2p.join(backRoom); } else { remember(null); if (autoJoin) { const code = autoJoin; autoJoin = null; send({ t: 'join', code, ...profile() }); } } return; }
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.onopen = opened; ws.onmessage = e => receive(e.data);
  ws.onclose = () => { toast('Verbindung unterbrochen, verbinde neu …', true); setTimeout(connect, Math.min(3000, 400 + 400 * retry++)); };
}
const ping = () => send({ t: 'ping', a: performance.now() }); setInterval(ping, 4000);
const rndDriver = Math.random() * 6 | 0;
const profile = () => ({ name: $('name').value, driver: +(store('kk_driver') ?? rndDriver) });
let autoJoin = Q.get('raum');
const on = {
  hi(m) { urls = m.urls; if (pending) { send(pending); pending = autoJoin = null; } else if (!backRoom && autoJoin) send({ t: 'join', code: autoJoin, ...profile() }); autoJoin = null; },
  pong(m) { const n = performance.now(), rtt = n - m.a; if (rtt <= bestRtt + 1) { bestRtt = rtt; offset = m.T + rtt / 2 - n; } else bestRtt += .5; },
  rooms(m) { $('rooms').replaceChildren(...m.list.map(r => { const b = document.createElement('button'); b.textContent = r.open ? `Mitfahren bei ${r.host}` : `${r.host} fährt gerade`; const s = document.createElement('span'); s.textContent = `${r.n}/8`; b.append(s); b.disabled = !r.open; b.onclick = () => { tap(); send({ t: 'join', code: r.code, ...profile() }); }; return b; })); },
  err(m) { if (!race) load.hide(); if (!room) p2p?.close(); toast(m.m); }, lost() { hold = null; load.hide(); p2p?.close(); remember(null); endRace(); room = null; show('home'); },
  left() { hold = null; load.hide(); p2p?.close(); room = null; remember(null); endRace(); history.replaceState(null, '', location.pathname); show('home'); },
  room(m) { room = m; remember(m.code); if (m.phase === 'lobby') { endRace(); show('lobby'); renderLobby(); load.hide(); } else if (m.phase === 'results') { load.hide(); renderNext(); } },
  async race(m) {
    const q = hold = []; load.show(`${TRACKS[m.track].name} wird gebaut …`, .1); load.set(.1, '', .4); await paint(); if (hold !== q) return; // inzwischen verlassen
    try { startRace(m); } finally { hold = null; } load.set(.6, 'Gleich geht es los …', .9); if (m.startAt) load.hide(); for (const t of q) receive(t);
  },
  ready(m) { load.set(.6 + .4 * m.n / m.of, m.n < m.of ? `Warte auf Mitspieler: ${m.n} von ${m.of} bereit` : 'Alle bereit!'); },
  go(m) { if (race) race.startAt = m.startAt; load.hide(); },
  snap(m) { onSnap(m); }, ev(m) { onEvent(m); }, results(m) { load.hide(); showResults(m); },
};

// ---------- Menues ----------
const PADW = 70, SENS = { sanft: .72, normal: .88, direkt: 1.15 }; let sens = store('kk_steer') || 'normal'; if (!SENS[sens]) sens = 'normal';
const tap = () => { snd.unlock(); snd.play('click'); };
addEventListener('pointerdown', () => snd.unlock(), true); addEventListener('touchend', () => snd.unlock(), true); addEventListener('keydown', () => snd.unlock(), true);
let screen = 'home';
const show = s => { screen = s; for (const k of ['home', 'lobby', 'hud', 'results']) $(k).hidden = k !== s; $('full').hidden = s === 'hud' || !document.documentElement.requestFullscreen; };
let toastT; const toast = (m, stay) => { clearTimeout(toastT); $('toast').textContent = m || $('toast').textContent; $('toast').classList.toggle('on', !!m); if (m && !stay) toastT = setTimeout(() => $('toast').classList.remove('on'), 3500); };
const face = i => { if (i === 6) return '<svg class="face" viewBox="0 0 32 32" aria-hidden="true"><circle cx="4.5" cy="18" r="3" fill="#e9b08c"/><circle cx="27.5" cy="18" r="3" fill="#e9b08c"/><circle cx="16" cy="18" r="12" fill="#f3c3a0"/><path d="M3.5 17Q2 2 16 2t12.5 15l-3-4-2 1-3-3-2 3-3-3-3 3-2-3-3 4-2-1z" fill="#33241c"/><circle cx="11.5" cy="17.5" r="1.6" fill="#3a2a1c"/><circle cx="20.5" cy="17.5" r="1.6" fill="#3a2a1c"/><path d="M9.5 21.5h13q-1.5 6-6.5 6t-6.5-6z" fill="#fff" stroke="#a5493f"/><path d="M9 31q7-4 14 0z" fill="#6a35d9"/></svg>'; const d = DRIVERS[i], x = ['<path d="M16 6V2" stroke="#23232e" stroke-width="2"/><circle cx="16" cy="2.5" r="2.5" fill="#ffd23f"/>', '<ellipse cx="11" cy="4" rx="5" ry="2.5" fill="#8fd94f" transform="rotate(25 11 4)"/><ellipse cx="21" cy="4" rx="5" ry="2.5" fill="#8fd94f" transform="rotate(-25 21 4)"/>', `<path d="M13 8l3-8 3 8z" fill="${d.trim}" stroke="${d.color}"/>`, `<path d="M4 12 3 2l8 5zM28 12l1-10-8 5z" fill="${d.color}"/>`, `<path d="M8 8l2-7 4 5 2-6 2 6 4-5 2 7z" fill="${d.color}"/>`, `<circle cx="6" cy="7" r="5" fill="${d.color}"/><circle cx="26" cy="7" r="5" fill="${d.color}"/>`, '', '<path d="M16 7V2M5 2h22" stroke="#c77a35" stroke-width="3" stroke-linecap="round"/>'][i]; return `<svg class="face" viewBox="0 0 32 32" aria-hidden="true">${x}<circle cx="16" cy="18" r="13" fill="${d.color}"/><rect x="6" y="12" width="20" height="11" rx="5.5" fill="#23232e"/><circle cx="12" cy="17" r="2.2" fill="#aef8ff"/><circle cx="20" cy="17" r="2.2" fill="#aef8ff"/></svg>`; };
const minis = TRACKS.map(t => { const k = new Track(t.id); let d = ''; for (let i = 0; i < k.n; i += 6) d += `${d ? 'L' : 'M'}${(-k.x[i]).toFixed(0)} ${(-k.z[i]).toFixed(0)}`; return `<svg viewBox="-165 -155 330 310" aria-hidden="true"><path d="${d}Z" fill="none" stroke="#1b1a26" stroke-width="20" stroke-linejoin="round"/></svg>`; });
const li = (p, extra, cls = '') => { const l = document.createElement('li'); l.className = cls; l.innerHTML = face(p.driver); const n = document.createElement('span'); n.className = 'n'; n.textContent = p.name; const s = document.createElement('small'); s.textContent = extra; l.append(n, s); return l; };
let lobbyKarts = [], qrFor = '';
// Mitspieler sehen in der Lobby, wie gut die Verbindung ist
setInterval(async () => {
  if (!p2p || p2p.local || !p2p.open || !room || race) return; const way = await p2p.route(); if (!room || race || p2p.local) return;
  const ms = Math.round(bestRtt); $('invnote').textContent = `Verbindung${way ? ' ' + way : ''}: ${ms} ms, ${ms < 90 ? 'sehr gut' : ms < 180 ? 'gut' : 'langsam, Gegner können ruckeln'}.`;
}, 2000);
const HOSTNOTE = 'Code scannen oder Link teilen. Klappt im WLAN und meist auch über Mobilfunk. Falls nicht: Hotspot einschalten, die anderen gehen hinein. Dein Handy leitet das Rennen: Seite offen lassen.';
function renderLobby() {
  if (p2p?.local) $('invnote').textContent = HOSTNOTE;
 
  const host = room.host === room.you, me = room.players.find(p => p.id === room.you); $('lcode').textContent = room.code;
  const items = room.players.map(p => li(p, [p.id === room.host ? 'Gastgeber' : '', p.points ? p.points + ' P.' : ''].filter(Boolean).join(' · '), p.id === room.you ? 'me' : ''));
  { const n = room.size - items.length, l = document.createElement('li'); l.className = 'empty'; l.textContent = n > 0 && room.bots ? `+ ${n} Computergegner` : items.length < 8 ? 'Platz für Mitspieler' : ''; if (l.textContent) items.push(l); }
  $('size').replaceChildren(...[4, 6, 8].map(n => { const b = document.createElement('button'); b.textContent = n; b.className = room.size === n ? 'on' : ''; b.disabled = !host; b.onclick = () => { tap(); send({ t: 'opt', size: n }); }; return b; })); $('plist').replaceChildren(...items);
  $('drivers').replaceChildren(...DRIVERS.map((d, i) => { const b = document.createElement('button'); b.innerHTML = face(i); b.setAttribute('aria-label', d.name); b.className = me.driver === i ? 'on' : ''; b.disabled = room.players.some(p => p !== me && p.driver === i); b.onclick = () => { tap(); store('kk_driver', i); send({ t: 'driver', driver: i }); }; return b; }));
  $('tracks').replaceChildren(...TRACKS.map((t, i) => { const b = document.createElement('button'); b.innerHTML = `${minis[i]}<span>${t.name}<small>${t.info}</small></span>`; b.className = room.track === i ? 'on' : ''; b.disabled = !host; b.onclick = () => { tap(); send({ t: 'opt', track: i }); }; return b; }));
  $('laps').replaceChildren(...[1, 2, 3, 5].map(n => { const b = document.createElement('button'); b.textContent = n; b.className = room.laps === n ? 'on' : ''; b.disabled = !host; b.onclick = () => { tap(); send({ t: 'opt', laps: n }); }; return b; }));
  $('bots').checked = room.bots; $('bots').disabled = !host; $('start').hidden = !host; $('wait').textContent = host ? '' : 'Der Gastgeber startet das Rennen.';
  const local = SERVER && /^(localhost|127\.|\[::1\])/.test(location.host), base = local && urls[0] || (location.origin + location.pathname).replace(/\/(index\.html)?$/, ''), link = `${base}/?raum=${room.code}`;
  if (qrFor !== link) { qrFor = link; const q = qrcode(0, 'M'); q.addData(link); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); $('url').textContent = base.replace(/^https?:\/\//, ''); $('share').onclick = () => navigator.share({ title: 'Kurvenkracher', text: `Fahr mit! Raumcode ${room.code}`, url: link }).catch(() => {}); }
  loadWorld(room.track); clearKarts(lobbyKarts);
  lobbyKarts = room.players.map((p, i) => { const k = makeKart(p.driver, p.name), g = track.grid(i); scene.add(k.root); k.st = { x: g.x, y: g.y, z: g.z, r: g.h, pitch: 0, v: 0 }; return k; });
}
const clearKarts = a => { for (const k of a) { scene.remove(k.root); k.dispose(); } a.length = 0; };
$('name').value = store('kk_name') || DRIVERS[Math.random() * 6 | 0].name; $('name').onchange = () => store('kk_name', $('name').value); $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('create').onclick = () => { tap(); store('kk_name', $('name').value); send({ t: 'create', ...profile() }); };
$('joinform').onsubmit = e => { e.preventDefault(); tap(); if ($('code').value.trim()) send({ t: 'join', code: $('code').value.trim(), ...profile() }); };
$('leave').onclick = $('rleave').onclick = () => { tap(); send({ t: 'leave' }); }; $('bots').onchange = e => send({ t: 'opt', bots: e.target.checked }); $('start').onclick = () => { tap(); send({ t: 'start' }); }; $('next').onclick = () => { tap(); send({ t: 'next' }); };
const muteIcon = () => { $('mute').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/>${snd.isMuted() ? '<path d="m16 9 6 6m0-6-6 6"/>' : '<path d="M16 9q2 3 0 6M19 6q4 6 0 12"/>'}</svg>`; }; $('mute').onclick = () => { snd.unlock(); snd.setMuted(!snd.isMuted()); muteIcon(); }; muteIcon();
const gfxText = () => { $('gfx').textContent = `Grafik: ${quality === 'auto' ? 'Automatisch' : TIERS[quality]?.name}`; }; gfxText();
$('gfx').onclick = () => { tap(); quality = { auto: '2', 2: '1', 1: '0', 0: 'auto' }[quality] ?? 'auto'; store('kk_gfx', quality); pickTier(); resize(); gfxText(); };
const steerText = () => { $('steerset').textContent = `Lenkung: ${sens[0].toUpperCase() + sens.slice(1)}`; }; steerText();
$('steerset').onclick = () => { tap(); sens = { sanft: 'normal', normal: 'direkt', direkt: 'sanft' }[sens]; store('kk_steer', sens); steerText(); };
// PWA: offline-faehig und installierbar (nur ueber https bzw. localhost moeglich)
let installEv; const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone, ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (!SERVER && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
$('install').hidden = !(ios && !standalone && !SERVER); addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; $('install').hidden = false; }); addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => { tap(); if (installEv) { installEv.prompt(); await installEv.userChoice; installEv = null; $('install').hidden = true; } else toast('In Safari auf „Teilen“ tippen, dann „Zum Home-Bildschirm“.'); };
$('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await window.screen.orientation?.lock?.('landscape'); } } catch {} };

// ---------- Steuerung ----------
const inp = { steer: 0, drift: false, brake: false }, keys = {}; let padId = null, padX = 0, padV = 0;
const pad = $('pad'), padMove = e => { padV = Math.max(-1, Math.min(1, (e.clientX - padX) / PADW)); if (Math.abs(padV) === 1) padX = e.clientX - padV * PADW; $('knob').style.setProperty('--k', padV); };
pad.onpointerdown = e => { if (padId !== null) return; padId = e.pointerId; try { pad.setPointerCapture(padId); } catch {} padX = e.clientX; padV = 0; const r = pad.getBoundingClientRect(); $('knob').style.left = Math.max(80, e.clientX - r.left) + 'px'; $('knob').style.top = e.clientY - r.top + 'px'; pad.classList.add('live'); padMove(e); };
pad.onpointermove = e => { if (e.pointerId === padId) padMove(e); };
const padEnd = e => { if (e && e.pointerId !== padId) return; padId = null; padV = 0; pad.classList.remove('live'); }; pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = padEnd;
const touch = {};
for (const k of ['drift', 'brake', 'item']) { const b = $(k), off = () => { touch[k] = false; b.classList.remove('down'); }; b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} touch[k] = true; b.classList.add('down'); if (k === 'item') send({ t: 'use' }); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; }
addEventListener('keydown', e => { if (e.repeat || screen !== 'hud') return; keys[e.code] = true; if (['Enter', 'KeyE', 'ControlLeft'].includes(e.code)) send({ t: 'use' }); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }); addEventListener('keyup', e => { keys[e.code] = false; });
const release = () => { for (const k in keys) keys[k] = false; for (const k in touch) { touch[k] = false; $(k).classList.remove('down'); } padEnd(); }; addEventListener('blur', release);
for (const ev of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault()); $('hud').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
let lock; const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }; document.addEventListener('visibilitychange', () => { release(); if (!document.hidden) { snd.unlock(); if (race) wake(); } });
function readInput(k) {
  if (AUTO || race.fin) { const a = botInput(k, track, AUTO ? [-3, 3, -1, 1][(room.you || 0) % 4] : 0, race.traps); if (AUTO && !race.fin && race.item >= 1 && race.item < 9 && Math.random() < .02) send({ t: 'use' }); return a; }
  const kb = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  inp.steer = Math.min(1, SENS[sens]) * (kb || Math.sign(padV) * Math.min(1, Math.max(1, SENS[sens]) * (Math.max(0, Math.abs(padV) - .06) / .94) ** 1.5)); inp.assist = true; inp.drift = !!(touch.drift || keys.Space || keys.ShiftLeft); inp.brake = !!(touch.brake || keys.ArrowDown || keys.KeyS); return inp;
}

// ---------- Rennen ----------
const ICONS = { 1: '<path d="M28 3 9 28h12l-4 19 22-27H26z" fill="#ff5a1f" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>', 2: '<g fill="#ffd9f3" stroke="#c2478f" stroke-width="2.5"><circle cx="15" cy="32" r="10"/><circle cx="35" cy="33" r="9"/><circle cx="25" cy="21" r="12"/></g>', 3: '<circle cx="25" cy="25" r="11" fill="#fff6a8" stroke="#1b1a26" stroke-width="2.5"/><ellipse cx="25" cy="25" rx="21" ry="8" fill="none" stroke="#12b9cf" stroke-width="4" transform="rotate(-25 25 25)"/>', 4: '<circle cx="25" cy="25" r="19" fill="#8ff0ff" fill-opacity=".7" stroke="#fff" stroke-width="3"/><path d="M14 21q3-9 12-9" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>' };
ICONS[5] = [[15, 17], [35, 17], [25, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff6a8" stroke="#12b9cf" stroke-width="4"/>`).join('');
ICONS[6] = '<path d="M15 44 19 8h12l4 36z" fill="#fff8ec" stroke="#1b1a26" stroke-width="2.5"/><path d="M18 16h14l1 9H17zM16 34h18l1 9H15z" fill="#ff5a1f"/>';
ICONS[7] = '<path d="M9 8h10v18a6 6 0 0 0 12 0V8h10v18a16 16 0 0 1-32 0z" fill="#e0315a" stroke="#fff" stroke-width="2.5"/><path d="M9 8h10v8H9zM31 8h10v8H31z" fill="#fff"/>';
ICONS[8] = '<g transform="rotate(35 25 25)"><path d="M25 2q9 8 9 17H16q0-9 9-17z" fill="#ffd23f" stroke="#1b1a26" stroke-width="2.5"/><path d="M16 19h18v17H16z" fill="#8a4fe8" stroke="#1b1a26" stroke-width="2.5"/><path d="M16 24h18v5H16z" fill="#3ff0c8"/><path d="M20 37h10l-5 12z" fill="#ff5a1f"/></g>';
const INAMES = { 1: 'Turbo', 2: 'Schaum', 3: 'Funkball', 4: 'Blase', 5: 'Mehrfach-Funkball', 6: 'Straßensperre', 7: 'Magnet', 8: 'Rakete' };
function startRace(m) {
  endRace(); clearKarts(lobbyKarts); loadWorld(m.track); show('hud'); snd.stopMusic(); snd.preload(m.track);
  const g = m.grid.find(a => a[0] === room.you), k = newKart({ x: g[1], z: g[2], h: g[3], y: 0 }), pr = track.project(k.x, k.z); k.y = pr.y; k.s = pr.s; k.i = pr.i;
  race = { ...m, startAt: m.startAt || Infinity, me: k, karts: new Map(), snaps: [], things: new Map(), traps: [], item: 0, fin: 0, lap: 0, count: 9, sendT: 0, engine: new snd.Engine(true) };
  for (const p of room.players) { const own = p.id === room.you, o = makeKart(p.driver, own ? '' : p.name); scene.add(o.root); race.karts.set(p.id, { ...p, o, own, eng: own ? null : new snd.Engine(false), st: { x: 0, y: -50, z: 0, r: 0, v: 0, pitch: 0 } }); }
  for (const a of m.grid) { const p = track.project(a[1], a[2]); Object.assign(race.karts.get(a[0]).st, { x: a[1], z: a[2], y: p.y, r: a[3] }); }
  world.crystals.forEach(c => { c.userData.off = false; }); camH = k.h; setItem(0, true); $('count').textContent = ''; $('msg').style.opacity = 0; $('left').textContent = ''; $('lap').textContent = `Runde 1/${m.laps}`; $('time').textContent = '0:00,0'; wake();
  requestAnimationFrame(() => requestAnimationFrame(() => send({ t: 'loaded' })));
}
function endRace() { if (!race) return; for (const k of race.karts.values()) { scene.remove(k.o.root); k.o.dispose(); k.eng?.stop(); } for (const o of race.things.values()) scene.remove(o.o); race.engine.stop(); race = null; snd.stopMusic(); lock?.release?.().catch(() => {}); }
const fmt = ms => { const t = Math.floor(ms / 100); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')},${t % 10}`; };
let msgT; const flash = (m, ms = 1500) => { $('msg').textContent = m; $('msg').style.opacity = 1; clearTimeout(msgT); msgT = setTimeout(() => { $('msg').style.opacity = 0; }, ms); };
function setItem(i, force, n = 1) { if (!race || (race.item === i && race.ammo === n && !force)) return; race.ammo = n; if (race.item === 9 && i) snd.play('got'); race.item = i; const b = $('item'); b.classList.toggle('has', i > 0 && i < 9); b.innerHTML = i === 9 ? '…' : i ? `<svg viewBox="0 0 50 50">${ICONS[i]}</svg>${n > 1 ? `<b>${n}</b>` : ''}` : 'Item'; b.setAttribute('aria-label', INAMES[i] ? INAMES[i] + ' benutzen' : 'Kein Item'); }
function onSnap(m) {
  if (!race || race.snaps.at(-1)?.T >= m.T) return; race.snaps.push(m);
  { const late = srvNow() - m.T, want = Math.min(380, Math.max(90, late + 45)); race.lag ||= 90; race.lag = want > race.lag ? race.lag + (want - race.lag) * .35 : race.lag + (want - race.lag) * .012; } // unruhiges Netz: mehr Puffer, damit Gegner nicht springen
  if (race.snaps.length > 20) race.snaps.shift();
  world.crystals.forEach((c, i) => { c.userData.off = m.c.includes(i); }); race.traps = m.o.filter(o => o[1] !== 3).map(o => ({ x: o[2], z: o[3] }));
  for (const a of m.k) { const k = race.karts.get(a[0]); if (!k) continue; k.rank = a[7]; k.total = a[6]; k.shield = !!(a[5] & 4); k.slowed = !!(a[5] & 64); if (k.own) { setItem(a[8], false, a[9]); race.fin = !!(a[5] & 32); const lap = Math.floor(a[6] / track.len); if (lap > race.lap && !race.fin) { race.lap = lap; snd.play('lap'); const last = lap === race.laps - 1; flash(last ? 'Letzte Runde!' : `Runde ${lap + 1}`); if (last) snd.setTempo(1.12); } } }
  const seen = new Set(); for (const [id, type, x, z] of m.o) { seen.add(id); let o = race.things.get(id); if (!o) { o = { o: makeThing(type), type, x, z }; scene.add(o.o); o.o.position.set(x, track.project(x, z).y + (type === 3 ? .9 : 0), z); race.things.set(id, o); } o.x = x; o.z = z; } for (const [id, o] of race.things) if (!seen.has(id)) { if (o.type === 3) fx.emit(o.o.position.x, o.o.position.y, o.o.position.z, '#7df3ff', 14, 5, 5); scene.remove(o.o); race.things.delete(id); }
  $('left').textContent = m.left ? `Rennen endet in ${m.left} s` : '';
}
function onEvent(m) {
  if (!race) return; const k = race.karts.get(m.p); if (!k) return; const me = race.me, own = k.own, d = Math.hypot(k.st.x - me.x, k.st.z - me.z), v = own ? 1 : 1 / (1 + d * d / 500);
  const by = race.karts.get(m.by)?.name;
  if (m.k === 'pick') { const c = world.crystals[m.c].position; fx.emit(c.x, c.y, c.z, '#c49bff', 16, 5, 6); if (own) snd.play('pick'); }
  if (m.k === 'turbo') { if (own) me.boost = 1.8; snd.play('boost', v); }
  if (m.k === 'rocket') { if (own) { me.rocket = TROCKET; flash('Rakete!'); navigator.vibrate?.(200); } else if (d < 60) flash(`${k.name} zündet die Rakete!`); snd.play('rocket', own ? 1 : Math.max(v, .3)); }
  if (m.k === 'hit') { if (own) { me.spin = 1.1; race.shake = .5; flash(m.by === m.p ? 'In den eigenen Schaum!' : `Erwischt von ${by}!`); navigator.vibrate?.(180); } else if (m.by === room.you) flash(`${k.name} getroffen!`); fx.emit(k.st.x, k.st.y + 1, k.st.z, '#ffe66b', 26, 7, 7); snd.play('hit', v); }
  if (m.k === 'block') { if (own) flash('Abgewehrt!'); snd.play('block', v); }
  if (m.k === 'mag') { if (own) { me.slow = 3; flash(`${by} bremst dich!`); navigator.vibrate?.(120); } else if (m.by === room.you) flash(`${k.name} wird gebremst!`); snd.play('drop', v); }
  if (m.k === 'wall') { if (m.to === room.you) flash('Achtung, Sperre!'); else if (own) flash(`Sperre vor ${race.karts.get(m.to)?.name}!`); snd.play('block', m.to === room.you ? 1 : v); }
  if (['drop', 'shoot', 'shield'].includes(m.k)) snd.play(m.k, v);
  if (m.k === 'fin' && own) { race.fin = true; race.finT = srvNow() - race.startAt; flash(m.place === 1 ? 'Sieg!' : `Im Ziel: Platz ${m.place}`, 6000); snd.stopMusic(); snd.play(m.place === 1 ? 'win' : 'done'); }
}
function showResults(m) {
  show('results'); snd.stopMusic(); $('rtitle').textContent = `Ergebnis ${TRACKS[m.track].name}`;
  $('rlist').replaceChildren(...m.list.map((p, i) => { const l = li(p, `${p.time ? fmt(p.time) : 'nicht im Ziel'} · +${p.plus} · ${p.points} P.`, p.id === room.you ? 'me' : ''), b = document.createElement('b'); b.textContent = i + 1; l.prepend(b); return l; })); renderNext();
}
const renderNext = () => { const host = room.host === room.you; $('next').hidden = !host; $('rwait').textContent = host ? '' : 'Der Gastgeber macht gleich weiter.'; };

// ---------- Karte ----------
const map = $('map'), mc = map.getContext('2d'), base = document.createElement('canvas'); base.width = base.height = 220; let ms = 1, mx = 0, mz = 0;
const mp = (x, z) => [110 - (x - mx) * ms, 110 - (z - mz) * ms];
function drawMapBase() { const a = Math.min(...track.x), b = Math.max(...track.x), c = Math.min(...track.z), d = Math.max(...track.z); mx = (a + b) / 2; mz = (c + d) / 2; ms = 190 / Math.max(b - a, d - c); const g = base.getContext('2d'); g.clearRect(0, 0, 220, 220); g.lineJoin = 'round'; for (const [w, col] of [[15, 'rgba(27,26,38,.75)'], [8, '#fff']]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let i = 0; i < track.n; i++) g.lineTo(...mp(track.x[i], track.z[i])); g.closePath(); g.stroke(); } const s = mp(track.x[0], track.z[0]); for (const j of [...track.jumps, ...track.loops.map(l => ({ s: l, end: l }))]) { const p = track.at((j.s + j.end) / 2), q = mp(p.x, p.z); g.fillStyle = '#ff9d1c'; g.strokeStyle = '#1b1a26'; g.lineWidth = 3; g.beginPath(); g.arc(q[0], q[1], 7, 0, 7); g.fill(); g.stroke(); } g.fillStyle = '#e0315a'; g.fillRect(s[0] - 4, s[1] - 9, 8, 18); }

// ---------- Hauptschleife ----------
let seq = 0, camH = 0, last = performance.now(), slow = 0, hudT = 0; const camP = new T.Vector3(), look = new T.Vector3();
const lerpA = (a, b, f) => a + angDiff(b, a) * f;
// Nase hoch beim Absprung, runter beim Landen: aus der Hoehenaenderung
const tiltOf = (s, lift, dt) => { const v = Math.max(-.6, Math.min(.5, Math.atan2((lift - (s.lift || 0)) / dt, Math.max(12, Math.abs(s.v || 0))))); s.lift = lift; return s.tilt = (s.tilt || 0) + (v - (s.tilt || 0)) * Math.min(1, dt * 10); };
const pitchAt = (s, r, h) => Math.atan2(track.at(s + 1.5).y - track.at(s - 1.5).y, 3) * Math.cos(angDiff(r, h));
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = Math.min(.1, Math.max(.001, raw)), t = now / 1000;
  // Bei schwachen Handys Aufloesung senken
  slow = slow * .97 + (raw < .25 ? raw : .016) * .03; if (quality === 'auto' && slow > .024 && t > 4 && !document.hidden) { slow = .012; slower(); }
  if (screen === 'home' || screen === 'lobby') snd.menuMusic();
  if (race) updateRace(dt, t); else if (world) { const a = t * .12, g = track.at(-12); camP.set(g.x + Math.sin(a) * 15, g.y + 5.5, g.z + Math.cos(a) * 15); cam.position.copy(camP); cam.fov = 60; cam.up.set(0, 1, 0); cam.lookAt(g.x, g.y + 1, g.z); for (const k of lobbyKarts) k.update(k.st, t, dt); }
  cam.updateProjectionMatrix(); fx.update(dt); world?.update(t, dt, cam.position); if (world && !window.KK_NODRAW) { const c = race ? race.me.y : track.at(-12).y; pipe.render(scene, cam, world, world.plane(c), t); }
}
function updateRace(dt, t) {
  const T0 = srvNow(), run = T0 >= race.startAt, k = race.me, others = [...race.karts.values()];
  // Countdown
  const c = Math.max(0, Math.ceil((race.startAt - T0) / 1000));
  if (c < race.count && c <= 3) {
    if (c > 0) { $('count').textContent = c; snd.play('beep'); }
    else { snd.startMusic(race.track); if (T0 - race.startAt < 1000) { $('count').textContent = 'Los!'; snd.play('go'); } setTimeout(() => { $('count').textContent = ''; }, 900); }
    race.count = c;
  }
  // Andere Karts: 90 ms in der Vergangenheit zwischen zwei Paketen einblenden
  const rt = T0 - (race.lag = race.lag || 90), S = race.snaps; let a = S[0], b = S[S.length - 1]; for (let i = 0; i < S.length - 1; i++) if (S[i].T <= rt && S[i + 1].T >= rt) { a = S[i]; b = S[i + 1]; break; } if (b && rt > b.T) a = S[S.length - 2] || b;
  if (b) { const f = b.T > a.T ? Math.max(0, Math.min(2.5, (rt - a.T) / (b.T - a.T))) : 1; for (const o of others) { if (o.own) continue; const p = a.k.find(q => q[0] === o.id), q = b.k.find(q => q[0] === o.id); if (!p || !q) continue; const s = o.st, oldR = s.r; s.x = p[1] + (q[1] - p[1]) * f; s.z = p[2] + (q[2] - p[2]) * f; s.r = lerpA(p[3], q[3], Math.min(1, f)); s.v = q[4]; const g = track.project(s.x, s.z, o.hint ?? -1); o.hint = g.i; const lp = p[5] & 512, lq = q[5] & 512, e = Math.min(1, f), la = lp || !lq ? p[10] || 0 : 0, lb = lq ? q[10] || 0 : lp ? 6.283 : q[10] || 0; let lift = la + (lb - la) * e, w = 0; if (lp || lq) { w = lift; lift = LOOP * (1 - Math.cos(w)); } s.y = g.y + lift; s.pitch = pitchAt(g.s, s.r, g.h) + (w ? (s.lift = lift, s.tilt = 0, w) : tiltOf(s, lift, dt)); s.boost = q[5] & 1; s.spin = q[5] & 2; s.rocket = q[5] & 256; s.drift = q[5] & 8; s.shield = o.shield; s.steer = (s.steer || 0) * .85 + Math.max(-1, Math.min(1, -angDiff(s.r, oldR) / dt / 1.6)) * .15; } }
  // Eigenes Kart
  if (run) {
    const i = readInput(k), n = Math.ceil(dt / .0125);
    for (let q = 0; q < n; q++) { for (const e of stepKart(k, i, track, dt / n)) { snd.play(e); if (e === 'wall') { race.shake = .25; navigator.vibrate?.(30); } if (e === 'land') { race.shake = .22; fx.emit(k.x, k.y + .3, k.z, world.theme.shoulder, 14, 5, 3); } if (e === 'fall') { flash('Daneben!', 1400); navigator.vibrate?.(150); fx.emit(k.x, k.y - 1, k.z, '#dff3ff', 26, 7, 7); } if (e === 'loop') { flash('Looping!', 1200); navigator.vibrate?.(60); } if (e === 'back') camH = k.h; } for (const o of others) if (!o.own && bump(k, o.st.x, o.st.z, o.st.lift || 0)) { snd.play('bump'); race.shake = .2; } }
    race.sendT += dt; if (race.sendT > .03) { race.sendT = Math.min(.03, race.sendT - .033); send({ t: 's', n: ++seq, x: k.x, z: k.z, h: k.m, r: k.h - k.drift * .22, v: k.v, f: (k.boost > 0 ? 1 : 0) | (k.spin > 0 ? 2 : 0) | (k.drift ? 8 : 0) | (k.off ? 16 : 0) | (k.air || k.fall > 0 || k.loop > 0 ? 128 : 0) | (k.loop > 0 ? 512 : 0) | (k.rocket > 0 ? 256 : 0), y: +(k.loop || k.lift).toFixed(2) }); }
    const j = track.jumps.find(j => j.s - k.s > 0 && j.s - k.s < 75); if (j && !k.rocket && race.jump !== j && k.v > 8) flash('Schanze treffen!', 1300); race.jump = j;
  }
  const own = race.karts.get(room.you), st = own.st; race.slide = (race.slide || 0) + (k.drift * .32 - (race.slide || 0)) * Math.min(1, dt * 9);
  Object.assign(st, { x: k.x, z: k.z, y: k.y + k.lift, r: k.h - race.slide, v: k.v, steer: k.steer, boost: k.boost > 0, spin: k.spin > 0, rocket: k.rocket > 0, drift: k.drift, shield: own.shield, pitch: pitchAt(k.s, k.h, track.at(k.s).h) + (k.loop ? (st.lift = k.lift, st.tilt = 0, k.loop) : tiltOf(st, k.lift, dt)) });
  for (const o of others) {
    o.o.update(o.st, t, dt); const s = o.st, d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z); o.eng?.set(s.v, d, false, false, s.boost); if (o.o.label) o.o.label.visible = d > 7 && d < 90;
    const back = [s.x - Math.sin(s.r) * 1.3, s.y + .3, s.z - Math.cos(s.r) * 1.3];
    if (s.drift && s.v > 8 && Math.random() < dt * 60) { const lvl = o.own ? driftLevel(k) : 1; fx.emit(...back, ['#ffffff', '#4fd8ff', '#ff9d1c'][lvl], 2, 2.5, 3); }
    if (o.slowed && Math.random() < dt * 45) fx.emit(s.x, s.y + 1, s.z, '#ff4f7a', 1, 4, 3, 2);
    if (s.boost && Math.random() < dt * 40) fx.emit(...back, '#ffb52e', 1, 1.5, 1.5, 1);
    if (s.rocket) for (const c of ['#ffd23f', '#8a4fe8', '#3ff0c8', '#ff5a8a']) if (Math.random() < dt * 28) fx.emit(back[0], s.y + 1.8, back[2], c, 1, 5, 4, 2);
    if (o.own && k.off && k.v > 6 && Math.random() < dt * 40) fx.emit(...back, world.theme.shoulder, 2, 2, 3);
  }
  race.engine.set(run ? k.v : (Math.sin(t * 7) > .6 ? 8 : 2), 0, k.drift, k.off, k.boost > 0);
  for (const o of race.things.values()) { const p = o.o.position, f = 1 - Math.exp(-18 * dt); p.x += (o.x - p.x) * f; p.z += (o.z - p.z) * f; if (o.type === 3) { o.hint = track.project(p.x, p.z, o.hint ?? -1).i; p.y = track.y[o.hint] + .9; o.o.rotation.set(t * 5, t * 7, 0); } }
  // Kamera
  camH = lerpA(camH, k.m + angDiff(k.h, k.m) * .5, 1 - Math.exp(-7 * dt)); const port = cam.aspect < 1, dist = port ? 8.2 : 6.6, hi = port ? 4 : 3.1, back = track.project(k.x - Math.sin(camH) * dist, k.z - Math.cos(camH) * dist, k.i);
  race.shake = Math.max(0, (race.shake || 0) - dt); const sh = () => (Math.random() - .5) * race.shake; race.cy = race.cy === undefined ? k.y : race.cy + (Math.max(k.y + (k.loop ? 0 : Math.max(0, k.lift) * .6), back.y - .6) - race.cy) * Math.min(1, dt * 8);
  cam.position.set(k.x - Math.sin(camH) * dist + sh(), race.cy + hi + sh(), k.z - Math.cos(camH) * dist + sh()); look.set(k.x + Math.sin(camH) * 5, k.y + 1.3, k.z + Math.cos(camH) * 5); cam.up.set(0, 1, 0);
  if (k.loop) { // Im Looping dreht die Kamera mit und bleibt auf der Innenseite
    const w = k.loop, b = Math.min(1, w / .7, (6.283 - w) / .7), sn = Math.sin(w), cs = Math.cos(w), sx = Math.sin(k.h), sz = Math.cos(k.h), ds = dist + (5.6 - dist) * b, hh = hi + (3.3 - hi) * b, py = k.y + k.lift;
    cam.up.set(-sx * sn, cs, -sz * sn); cam.position.set(k.x - sx * cs * ds + cam.up.x * hh, py - sn * ds + cam.up.y * hh, k.z - sz * cs * ds + cam.up.z * hh); look.set(k.x + sx * cs * 5 + cam.up.x * 1.3, py + sn * 5 + cam.up.y * 1.3, k.z + sz * cs * 5 + cam.up.z * 1.3); camH = k.h; race.cy = k.y;
  }
  cam.lookAt(look);
  const fov = (port ? 82 : 66) + (k.rocket > 0 ? 24 : k.boost > 0 ? 13 : 0); race.fov = (race.fov || fov) + (fov - (race.fov || fov)) * Math.min(1, dt * 5); cam.fov = race.fov;
  // Anzeige
  if ((hudT -= dt) < 0) {
    hudT = .1; const r = others.filter(o => o.rank).sort((x, y) => x.rank - y.rank); $('place').innerHTML = `<b>${own.rank || 1}</b><small>/${others.length}</small>`; $('lap').textContent = `Runde ${Math.min(race.laps, Math.max(1, Math.floor((own.total || 0) / track.len) + 1))}/${race.laps}`; $('time').textContent = fmt(race.finT ?? Math.max(0, run ? T0 - race.startAt : 0)); $('speed').firstElementChild.textContent = Math.round(Math.abs(k.v) * 3.2);
    const mi = r.findIndex(o => o.own), from = Math.max(0, Math.min(mi - 2, r.length - 5));
    $('order').replaceChildren(...r.slice(from, from + 5).map(o => { const l = document.createElement('li'), i = document.createElement('i'); i.style.background = DRIVERS[o.driver].color; l.append(i, `${o.rank}. ${o.name}`); if (o.own) l.className = 'me'; return l; }));
    const wrong = run && k.v > 5 && Math.cos(angDiff(k.m, track.at(k.s).h)) < -.3; race.wrong = wrong ? (race.wrong || 0) + .1 : 0; if (race.wrong > .8) flash('Falsche Richtung!', 500);
    mc.clearRect(0, 0, 220, 220); mc.drawImage(base, 0, 0); for (const o of [...others].sort((x, y) => x.own - y.own)) { const [x, y] = mp(o.st.x, o.st.z); mc.beginPath(); mc.arc(x, y, o.own ? 11 : 8, 0, 7); mc.fillStyle = DRIVERS[o.driver].color; mc.fill(); mc.lineWidth = 3; mc.strokeStyle = o.own ? '#1b1a26' : '#fff'; mc.stroke(); }
  }
}
if (Q.has('debug')) window.KK = { get race() { return race; }, get room() { return room; }, snd, send, get track() { return track; }, get ratio() { return ratio; }, get tier() { return pipe.tier; }, renderer };
$('share').hidden = !navigator.share; if (p2p) $('invnote').textContent = HOSTNOTE;
show('home'); load.set(.88, 'Strecke wird gebaut …'); await paint(); loadWorld(0); requestAnimationFrame(frame); load.set(.96, 'Gleich fertig …'); await paint(); load.hide(); connect();
