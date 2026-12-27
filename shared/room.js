// Spielleitung: Raeume, Rennen, Items, Ergebnisse. Laeuft im Node-Server ODER im Browser des Gastgebers.
import { Track, TRACKS } from './track.js';
import { TROCKET, newKart, stepKart, bump, botInput } from './physics.js';

const TICK = 1 / 30, MAXP = 8, DRIVERS = 8, SIZES = [4, 6, 8];
const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
// Items: 1 Turbo, 2 Schaum, 3 Funkball, 4 Blase, 5 Dreifach-Funkball, 6 Strassensperre, 7 Magnet
const BOTNAMES = ['Funki', 'Moosi', 'Welli', 'Plumi', 'Zitro', 'Kirsch', 'Zacki', 'Bolle'];
const tracks = TRACKS.map(t => new Track(t.id));


let forcedCode = null, urls = () => [];
export const configure = o => { if ('code' in o) forcedCode = o.code; if (o.urls) urls = o.urls; };
const rooms = new Map(), clients = new Set();
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
const now = () => performance.now();
const send = (c, m) => { if (c) c.out(typeof m === 'string' ? m : JSON.stringify(m)); };

class Room {
  constructor() {
    if (forcedCode) this.code = forcedCode; else do this.code = Array.from({ length: 4 }, () => 'ABCDEFGHKLMNPRSTUVWXYZ'[Math.random() * 22 | 0]).join(''); while (rooms.has(this.code));
    this.players = []; this.track = 0; this.laps = 3; this.bots = true; this.size = 6; this.phase = 'lobby'; this.nextId = 1;
    rooms.set(this.code, this);
  }
  get humans() { return this.players.filter(p => !p.bot); }
  cast(m) { const s = JSON.stringify(m); for (const p of this.players) send(p.client, s); }
  freeDriver(want) { const used = this.players.map(p => p.driver); if (want >= 0 && want < DRIVERS && !used.includes(want)) return want; for (let i = 0; i < DRIVERS; i++) if (!used.includes(i)) return i; return 0; }
  add(client, bot = false) {
    const driver = this.freeDriver(bot ? -1 : client.driver);
    const p = { id: this.nextId++, bot, client, token: client?.token, driver, name: bot ? BOTNAMES[driver] : client.name, points: 0 };
    this.players.push(p); return p;
  }
  sync() {
    const host = this.humans.find(p => p.client)?.id;
    this.host = host;
    for (const p of this.players) send(p.client, { t: 'room', code: this.code, you: p.id, host, track: this.track, laps: this.laps, bots: this.bots, size: Math.max(this.size, this.players.length), phase: this.phase, players: this.players.map(q => ({ id: q.id, name: q.name, driver: q.driver, bot: q.bot, on: q.bot || !!q.client, points: q.points })) });
    lobbyChanged();
  }
  leave(p, forGood) {
    p.client = null;
    if (this.phase === 'lobby' || forGood) {
      if (this.phase === 'lobby') this.players = this.players.filter(q => q !== p); else p.gone = true;
    }
    this.checkEmpty(); if (rooms.has(this.code)) this.sync();
  }
  checkEmpty() {
    if (this.humans.some(p => p.client)) { this.emptySince = 0; return; }
    if (this.phase === 'lobby' || this.humans.every(p => p.gone)) { rooms.delete(this.code); lobbyChanged(); } else this.emptySince ||= now();
  }
  toLobby(advance) {
    this.phase = 'lobby'; this.players = this.players.filter(p => !p.bot && p.client);
    if (advance) this.track = (this.track + 1) % TRACKS.length;
    if (!this.players.length) return this.checkEmpty();
    this.sync();
  }
  start() {
    if (this.phase !== 'lobby') return;
    this.tr = tracks[this.track];
    if (this.bots) while (this.players.length < this.size) this.add(null, true);
    // Startplatz: wer weniger Punkte hat, steht weiter vorn
    const order = [...this.players].sort((a, b) => a.points - b.points || Math.random() - .5);
    order.forEach((p, slot) => {
      const g = this.tr.grid(slot); p.k = newKart(g); p.k.s = this.tr.project(g.x, g.z).s;
      Object.assign(p, { slot, total: g.total, lastS: p.k.s, fin: 0, place: 0, item: 0, rollUntil: 0, nextItem: 0, shieldUntil: 0, safeUntil: 0, loaded: p.bot, vis: 0, fl: 0, lane: [-3, 3, -1, 1, -4, 4, 0, 2][slot], ammo: 0, slowUntil: 0, skill: .93 + Math.random() * .05, useAt: 0 });
    });
    this.crystals = this.tr.crystals.map(() => 0); this.things = []; this.nextThing = 1; this.firstFin = 0;
    this.phase = 'loading'; this.loadBy = now() + 12000; this.startAt = Infinity;
    this.sync();
    this.cast(this.raceMsg());
  }
  raceMsg() { return { t: 'race', track: this.track, laps: this.laps, startAt: Number.isFinite(this.startAt) ? this.startAt : 0, grid: this.players.map(p => [p.id, p.k.x, p.k.z, p.k.h]) }; }
  ranking() { return [...this.players].sort((a, b) => (a.fin || Infinity) - (b.fin || Infinity) || b.total - a.total || a.slot - b.slot); }
  advance(p) { // Streckenfortschritt aus der Position
    const q = this.tr.project(p.k.x, p.k.z, p.k.i); p.k.i = q.i; p.k.s = q.s; p.k.d = q.d;
    let ds = q.s - p.lastS; if (ds > this.tr.len / 2) ds -= this.tr.len; if (ds < -this.tr.len / 2) ds += this.tr.len;
    if (Math.abs(ds) < 100) p.total += ds;
    p.lastS = q.s;
    if (!p.fin && p.total >= this.laps * this.tr.len) {
      p.fin = Math.max(1, now() - this.startAt); if (!this.firstFin && !p.bot) this.firstFin = now();
      p.place = this.players.filter(q => q.fin).length;
      this.cast({ t: 'ev', k: 'fin', p: p.id, place: p.place });
    }
  }
  hit(p, by) {
    const t = now(); if (t < p.safeUntil || p.fin || p.fl & 256 || t < p.rocketUntil) return;
    if (t < p.shieldUntil) { p.shieldUntil = 0; p.safeUntil = t + 600; this.cast({ t: 'ev', k: 'block', p: p.id }); return; }
    p.safeUntil = t + 2800; if (!p.client) p.k.spin = 1.1;
    this.cast({ t: 'ev', k: 'hit', p: p.id, by });
  }
  ahead(p, max) { // naechster Gegner davor
    let best = null, near = max; for (const q of this.players) { const d = q.total - p.total; if (q !== p && !q.fin && d > 0 && d < near) { near = d; best = q; } } return best;
  }
  shoot(p, t) { this.things.push({ id: this.nextThing++, type: 3, s: p.k.s + 3.5, d: p.k.d, x: p.k.x, z: p.k.z, by: p.id, armed: 0, dies: t + 5000 }); this.cast({ t: 'ev', k: 'shoot', p: p.id }); }
  // Lohnt sich der Einsatz fuer einen Computergegner gerade?
  wants(p) {
    const near = (a, b) => this.players.some(q => q !== p && !q.fin && q.total - p.total > a && q.total - p.total < b);
    return p.item === 2 ? near(-25, -3) : p.item === 3 || p.item === 5 ? near(3, 42) : p.item === 6 ? near(0, 1e9) : p.item === 7 ? !!this.ahead(p, 120) : p.item === 1 ? !p.k.off : true;
  }
  use(p) {
    const t = now(); if (!p.item || t < p.rollUntil || this.phase !== 'race' || p.fin) return;
    const it = p.item; if (t < p.nextItem) return;
    if (it === 7 && !this.ahead(p, 120)) return; // niemand in Reichweite: behalten
    if ((it === 5 || it === 3) && --p.ammo > 0) { p.nextItem = t + 300; return this.shoot(p, t); }
    p.item = 0; p.nextItem = t + 700;
    if (it === 1) { if (!p.client) p.k.boost = 1.8; this.cast({ t: 'ev', k: 'turbo', p: p.id }); }
    if (it === 2) { const s = this.tr.clear(p.k.s - 4, true), c = this.tr.at(s, p.k.d); this.things.push({ id: this.nextThing++, type: 2, x: c.x, z: c.z, by: p.id, armed: t + 500, dies: t + 45000 }); this.cast({ t: 'ev', k: 'drop', p: p.id }); }
    if (it === 3 || it === 5) this.shoot(p, t);
    if (it === 6) { // Sperre vor dem Fuehrenden, eine Spur bleibt frei
      const lead = this.ranking().find(q => q !== p && !q.fin) || p, free = Math.random() * 4 | 0;
      [-5.4, -1.8, 1.8, 5.4].forEach((d, i) => { if (i === free) return; const c = this.tr.at(this.tr.clear(lead.k.s + 58), d); this.things.push({ id: this.nextThing++, type: 6, x: c.x, z: c.z, by: p.id, armed: Infinity, dies: t + 11000 }); });
      this.cast({ t: 'ev', k: 'wall', p: p.id, to: lead.id });
    }
    if (it === 7) { const q = this.ahead(p, 120); if (t < q.shieldUntil) { q.shieldUntil = 0; this.cast({ t: 'ev', k: 'block', p: q.id }); } else { q.slowUntil = t + 3000; if (!q.client) q.k.slow = 3; this.cast({ t: 'ev', k: 'mag', p: q.id, by: p.id }); } }
    if (it === 8) { p.rocketUntil = t + 4300; if (!p.client) p.k.rocket = TROCKET; this.cast({ t: 'ev', k: 'rocket', p: p.id }); }
    if (it === 4) { p.shieldUntil = t + 8000; this.cast({ t: 'ev', k: 'shield', p: p.id }); }
  }
  // Munition: der Letzte bekommt mehr Schuesse, der Vorletzte (ab 4 Fahrern) etwas mehr
  ammoFor(item, rank) {
    const n = this.players.length, last = n > 1 && rank === n - 1, low = n > 3 && rank === n - 2;
    return item === 5 ? (last ? 5 : low ? 4 : 3) : item === 3 ? (last ? 2 : 1) : 1;
  }
  rollItem(rank, gap = 0) {
    // Rakete: nur fuer den Letzten, wenn er deutlich zurueckliegt
    if (this.players.length > 2 && rank === this.players.length - 1 && gap > 60 && Math.random() < .4) return 8;
    // hinten: mehr Turbo/Funkball, vorn: eher Schaum/Blase
    const f = rank / Math.max(1, this.players.length - 1), w = rank === 0 ? [1, 4, 0, 4, 0, 0, 0] : f < .5 ? [3, 1, 5, 2, 2, 1, 2] : [5, 1, 3, 1, 4, 3, 3];
    let r = Math.random() * w.reduce((a, b) => a + b); for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i + 1; return 1;
  }
  tick() {
    const t = now();
    if (this.emptySince && t - this.emptySince > 60000) { rooms.delete(this.code); lobbyChanged(); return; }
    if (this.phase === 'loading' && (this.players.every(p => p.loaded || !p.client) || t > this.loadBy)) { this.phase = 'race'; this.startAt = t + 4200; this.cast({ t: 'go', startAt: this.startAt }); }
    if (this.phase !== 'race' && this.phase !== 'results') return;
    const run = t >= this.startAt, rank = this.ranking();
    if (run) {
      const traps = this.things.filter(o => o.type !== 3);
      const lead = Math.max(...this.humans.map(p => p.total), -1e9);
      for (const p of this.players) {
        if (!p.client) { // Bot, Verbindung weg, oder jemand hat das Rennen verlassen
          const gap = p.total - lead;
          p.k.mul = p.skill + (gap > 25 ? -.05 : gap < -40 ? .06 : 0);
          for (let i = 0; i < 2; i++) { stepKart(p.k, botInput(p.k, this.tr, p.lane, traps), this.tr, TICK / 2); for (const q of this.players) if (q !== p) bump(p.k, q.k.x, q.k.z, q.k.lift); }
          p.vis = p.k.h; p.fl = (p.k.boost > 0 ? 1 : 0) | (p.k.spin > 0 ? 2 : 0) | (p.k.off ? 16 : 0) | (p.k.air || p.k.fall > 0 || p.k.loop > 0 ? 128 : 0) | (p.k.loop > 0 ? 512 : 0) | (p.k.rocket > 0 ? 256 : 0);
          if (p.item && t > p.rollUntil) { p.useAt ||= t + 700 + Math.random() * 2500; if (t > p.useAt && (this.wants(p) || t > p.useAt + 12000)) { p.useAt = p.ammo > 1 ? t + 700 : 0; this.use(p); } }
        }
        this.advance(p);
        if (p.fl & 256 && !p.fin) this.ram(p);
        // Kristalle einsammeln
        if (!p.item && !p.fin && t > p.nextItem) for (let i = 0; i < this.crystals.length; i++) {
          const c = this.tr.crystals[i];
          if (this.crystals[i] < t && (c.x - p.k.x) ** 2 + (c.z - p.k.z) ** 2 < 5.8) { this.crystals[i] = t + 4000; p.item = this.rollItem(rank.indexOf(p), this.ranking()[0].total - p.total); p.ammo = this.ammoFor(p.item, rank.indexOf(p)); p.rollUntil = t + 1100; this.cast({ t: 'ev', k: 'pick', p: p.id, c: i }); break; }
        }
      }
      for (const o of this.things) {
        if (o.type === 3) { // Funkball: folgt der Strecke und zieht zum naechsten Gegner davor
          for (let i = 0; i < 2 && !o.dead; i++) {
            let goal = null, near = 45;
            for (const q of this.players) { if (q.id === o.by || q.fin) continue; let ds = q.k.s - o.s; if (ds < -this.tr.len / 2) ds += this.tr.len; if (ds > this.tr.len / 2) ds -= this.tr.len; if (ds > -2 && ds < near) { near = ds; goal = q; } }
            if (goal) o.d += Math.max(-14 * TICK / 2, Math.min(14 * TICK / 2, goal.k.d - o.d));
            o.s += 52 * TICK / 2; const c = this.tr.at(o.s, o.d); o.s = o.s % this.tr.len; o.x = c.x; o.z = c.z;
            this.touch(o, t);
          }
        } else this.touch(o, t);
      }
      this.things = this.things.filter(o => !o.dead && o.dies > t);
      if (this.phase === 'race') {
        const open = this.humans.filter(p => p.client && !p.fin);
        if (!open.length || (this.firstFin && t - this.firstFin > 40000)) { this.endAt ||= t + (open.length ? 0 : 2500); if (t >= this.endAt) this.finish(); } else this.endAt = 0;
      }
    }
    const r2 = this.ranking();
    this.cast({ t: 'snap', T: t, k: this.players.map(p => [p.id, +p.k.x.toFixed(2), +p.k.z.toFixed(2), +p.vis.toFixed(3), +p.k.v.toFixed(1), p.fl | (t < p.shieldUntil ? 4 : 0) | (p.fin ? 32 : 0) | (t < p.slowUntil ? 64 : 0), +p.total.toFixed(1), r2.indexOf(p) + 1, p.item ? (t < p.rollUntil ? 9 : p.item) : 0, p.ammo, +(p.k.loop || p.k.lift || 0).toFixed(2)]), o: this.things.map(o => [o.id, o.type, +o.x.toFixed(2), +o.z.toFixed(2)]), c: this.crystals.flatMap((x, i) => x > t ? [i] : []), left: this.firstFin && this.phase === 'race' ? Math.max(0, Math.ceil(40 - (t - this.firstFin) / 1000)) : 0 });
  }
  ram(p) { // Raketenflug schubst Gegner im Weg an
    for (const q of this.players) if (q !== p && !(q.fl & 384) && (q.k.x - p.k.x) ** 2 + (q.k.z - p.k.z) ** 2 < 7) this.hit(q, p.id);
  }
  touch(o, t) {
    for (const p of this.players) {
      if (o.dead || p.fl & 128 || (p.id === o.by && (o.type === 3 || t < o.armed))) continue;
      if ((p.k.x - o.x) ** 2 + (p.k.z - o.z) ** 2 < 4.4) { o.dead = true; this.hit(p, o.by); }
    }
  }
  finish() {
    this.phase = 'results'; this.endAt = 0;
    const list = this.ranking().map((p, i) => { const plus = POINTS[i] || 0; p.points += plus; return { id: p.id, name: p.name, driver: p.driver, bot: p.bot, time: p.fin, plus, points: p.points }; });
    this.results = { t: 'results', list, track: this.track }; this.cast(this.results); this.sync();
  }
}

function lobbyChanged() { const m = JSON.stringify(roomList()); for (const c of clients) if (!c.p) send(c, m); }
const roomList = () => ({ t: 'rooms', list: [...rooms.values()].filter(r => r.humans.some(p => p.client)).map(r => ({ code: r.code, host: r.humans.find(p => p.client)?.name, n: r.humans.length, open: r.phase === 'lobby' && r.players.length < MAXP })) });

function enter(c, room) {
  if (!room) return send(c, { t: 'err', m: 'Diesen Raum gibt es nicht (mehr).' });
  const back = room.players.find(p => p.token === c.token && !p.bot && !p.client && !p.gone);
  if (!back && room.phase !== 'lobby') return send(c, { t: 'err', m: 'Dort läuft gerade ein Rennen. Bitte gleich noch einmal versuchen.' });
  if (!back && room.players.length >= MAXP) return send(c, { t: 'err', m: 'Der Raum ist schon voll (8 Spieler).' });
  const p = back || room.add(c); p.client = c; p.seq = 0; c.p = p; c.room = room; room.emptySince = 0;
  room.sync();
  if (back && room.phase !== 'lobby') { send(c, room.raceMsg()); if (room.phase === 'results') send(c, room.results); }
}
const drop = (c, forGood) => { if (c.p) { const { room, p } = c; c.p = c.room = null; room.leave(p, forGood); } };

// out(text) schickt an dieses Geraet. Rueckgabe: { receive(text), close() }
export const testRooms = rooms; // nur fuer Tests
export function connect(out) {
  const c = { out, name: 'Gast', driver: 0, token: '', p: null, room: null };
  clients.add(c);
  return {
    receive(raw) {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      const r = c.room, p = c.p, host = r && r.host === p.id;
      const profile = () => { if (typeof m.name === 'string') c.name = m.name.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 12) || 'Gast'; if (Number.isInteger(m.driver)) c.driver = m.driver; };
      switch (m.t) {
        case 'hello': c.token = String(m.token || '').slice(0, 40); profile(); send(c, { t: 'hi', urls: urls() }); send(c, roomList());
          if (m.back && c.token) { const b = rooms.get(m.back); if (b?.players.some(q => q.token === c.token && !q.client && !q.gone)) enter(c, b); else send(c, { t: 'lost' }); } break;
        case 'ping': send(c, { t: 'pong', a: m.a, T: now() }); break;
        case 'create': if (!p) { profile(); enter(c, new Room()); } break;
        case 'join': if (!p) { profile(); enter(c, rooms.get(String(m.code || '').toUpperCase())); } break;
        case 'leave': drop(c, true); send(c, { t: 'left' }); send(c, roomList()); break;
        case 'driver': if (r?.phase === 'lobby' && Number.isInteger(m.driver)) { c.driver = m.driver; const free = !r.players.some(q => q !== p && q.driver === m.driver); if (free && m.driver >= 0 && m.driver < DRIVERS) p.driver = m.driver; r.sync(); } break;
        case 'opt': if (host && r.phase === 'lobby') { if (TRACKS[m.track]) r.track = m.track; if (SIZES.includes(m.size)) r.size = m.size; if ([1, 2, 3, 5].includes(m.laps)) r.laps = m.laps; if (typeof m.bots === 'boolean') r.bots = m.bots; r.sync(); } break;
        case 'start': if (host) r.start(); break;
        case 'next': if (host && r.phase === 'results') r.toLobby(true); break;
        case 'loaded': if (p && r.phase === 'loading') { p.loaded = true; const l = r.players.filter(q => q.client); r.cast({ t: 'ready', n: l.filter(q => q.loaded).length, of: l.length }); } break;
        case 'use': if (p) r.use(p); break;
        case 's': if (p?.k && (r.phase === 'race' || r.phase === 'results') && now() >= r.startAt) { if (m.n && m.n < p.seq) break; p.seq = num(m.n); p.k.x = num(m.x, p.k.x); p.k.z = num(m.z, p.k.z); p.vis = num(m.r); p.k.h = p.k.m = num(m.h); p.k.v = num(m.v); p.fl = num(m.f) & 923; p.k.lift = Math.max(-7, Math.min(7, num(m.y))); } break;
      }
    },
    close() { if (clients.delete(c)) drop(c, false); },
  };
}
export function renameRoom(code) { const [r] = rooms.values(); forcedCode = code; if (r) { rooms.delete(r.code); r.code = code; rooms.set(code, r); r.sync(); } }
export function closeAll() { rooms.clear(); clients.clear(); }
export function run() { // fester 30-Hz-Takt ohne Drift; Rueckgabe beendet ihn
  let next = now();
  const id = setInterval(() => {
    let n = 0; while (now() >= next && n++ < 4) { next += TICK * 1000; for (const r of rooms.values()) { try { r.tick(); } catch (e) { console.error('Fehler in Raum', r.code, e); } } }
    if (now() - next > 500) next = now();
  }, 8);
  return () => clearInterval(id);
}
