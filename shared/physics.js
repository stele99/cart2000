// Fahrphysik und Computergegner. Gemeinsam fuer Browser (eigenes Kart) und Server (Bots).
import { ROAD, WALL, LIFT, LOOP, LANE, angDiff } from './track.js';
export const VMAX = 30, VBOOST = 41, VROCKET = 64, TROCKET = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function newKart(g) {
  return { x: g.x, z: g.z, y: g.y, h: g.h, m: g.h, v: 0, i: -1, s: 0, d: 0, steer: 0, drift: 0, charge: 0, boost: 0, spin: 0, bx: 0, bz: 0, off: false, ice: false, wall: false, mul: 1, lift: 0, vy: 0, air: false, fall: 0, rocket: 0, loop: 0, ls: 0, ld: 0 };
}

// inp: {steer -1..1 (rechts = +), brake, drift}. Rueckgabe: Liste von Ereignissen fuer Ton/Effekte
export function stepKart(k, inp, tr, dt) {
  const ev = [];
  if (k.loop > 0) { // Looping: einmal kopfueber herum, die Querlage wandert von rechts nach links
    k.v += (Math.max(k.v, 36) - k.v) * Math.min(1, 5 * dt); k.loop += k.v / LOOP * dt; k.spin = k.slow = 0; k.boost = Math.max(0, k.boost - dt);
    const done = k.loop >= Math.PI * 2, p = tr.loopAt(k.ls, done ? Math.PI * 2 : k.loop, k.ld);
    Object.assign(k, { x: p.x, z: p.z, y: p.y, i: p.i, h: p.h, m: p.h, d: done ? k.ld - 2 * LANE : k.ld, s: done ? k.ls + .5 : tr.project(p.x, p.z, p.i).s, lift: done ? 0 : p.up, steer: 0, drift: 0, charge: 0, bx: 0, bz: 0, off: false, wall: false });
    if (done) { const q = tr.at(k.s, k.d); k.x = q.x; k.z = q.z; k.i = q.i; k.loop = 0; k.boost = Math.max(k.boost, .9); ev.push('boost'); }
    return ev;
  }
  if (k.rocket > 0) { // Rakete: fliegt von selbst der Strecke nach, auch ueber Luecken
    k.rocket -= dt; k.v += (VROCKET - k.v) * Math.min(1, 4 * dt);
    const jump = tr.jumps.find(j => k.s > j.s - 25 && k.s < j.end + 6); if (jump) k.rocket = Math.max(k.rocket, .05);
    const ahead = tr.loops.find(l => k.s <= l && k.s > l - 70), goal = ahead ? LANE : clamp(k.d, -4, 4); k.d += clamp(goal - k.d, -11 * dt, 11 * dt); const s0 = k.s; k.s = (k.s + k.v * dt) % tr.len; if (ahead && s0 <= ahead && k.s > ahead) { startLoop(k, ahead); k.rocket = Math.max(k.rocket, .1); k.lift = 0; ev.push('loop'); return ev; } const p = tr.at(k.s, k.d), up = k.rocket > .25 ? 1.3 : 0;
    k.lift += (up - k.lift) * Math.min(1, 6 * dt); Object.assign(k, { x: p.x, z: p.z, y: p.y, i: p.i, m: p.h, off: false, ice: false, wall: false, air: false, fall: 0, spin: 0, slow: 0, drift: 0, charge: 0, bx: 0, bz: 0, vy: 0 });
    k.h += angDiff(p.h, k.h) * Math.min(1, 12 * dt); k.steer = 0;
    if (k.rocket <= 0) { k.rocket = 0; k.boost = .8; k.v = VBOOST; k.h = p.h; if (k.lift > .1) k.air = true; ev.push('boost'); }
    return ev;
  }
  if (k.fall > 0) { // in die Luecke gestuerzt: kurz weg, dann dahinter wieder auf die Strecke
    k.fall -= dt; k.vy -= 20 * dt; k.lift = Math.max(-7, k.lift + k.vy * dt); k.v = 0;
    if (k.fall <= 0) { const j = tr.gapAt(k.s), p = tr.at(j ? j.end + 4 : k.s, 0); Object.assign(k, { x: p.x, z: p.z, y: p.y, h: p.h, m: p.h, i: p.i, s: j ? j.end + 4 : k.s, d: 0, v: 9, fall: 0, lift: 0, vy: 0, steer: 0, bx: 0, bz: 0, off: false }); ev.push('back'); }
    return ev;
  }
  // Einlenken weich, Zuruecklenken schnell
  const ease = (Math.abs(inp.steer) > Math.abs(k.steer) && inp.steer * k.steer >= 0 ? 4.5 : 9) * dt;
  k.steer += clamp(inp.steer - k.steer, -ease, ease);
  k.slow = Math.max(0, (k.slow || 0) - dt);
  k.boost = Math.max(0, k.boost - dt);
  let target = (k.boost > 0 ? VBOOST : VMAX) * k.mul;
  if (k.off && k.boost <= 0) target *= .52;
  if (k.slow > 0) target *= .7;
  target *= 1 - .07 * Math.abs(k.steer);
  if (k.air) target = Math.max(target, k.v);
  if (k.spin > 0) {
    k.spin = Math.max(0, k.spin - dt); k.drift = 0; k.charge = 0; k.boost = 0;
    k.v *= Math.exp(-3 * dt);
  } else {
    if (inp.brake && !k.air) k.v = Math.max(-8, k.v - (k.v > 0 ? 38 : 12) * dt);
    else if (k.v < target) k.v = Math.min(target, k.v + (k.boost > 0 ? 45 : 17 * (1.15 - .8 * Math.max(0, k.v) / VMAX)) * dt);
    else k.v = Math.max(target, k.v - (k.off ? 32 : 14) * dt);
    // Drift
    if (inp.drift && !k.drift && Math.abs(k.steer) > .3 && k.v > 13) { k.drift = Math.sign(k.steer); k.charge = 0; ev.push('drift'); }
    if (k.drift && (!inp.drift || k.v < 10)) {
      const lvl = driftLevel(k);
      if (!inp.drift && lvl) { k.boost = Math.max(k.boost, lvl === 2 ? 1.5 : .75); ev.push('boost'); }
      k.drift = 0; k.charge = 0;
    }
    let turn = 1.45 * k.steer * clamp(Math.abs(k.v) / 9, 0, 1) * Math.sign(k.v || 1);
    if (k.drift) { turn = k.drift * (1.25 + .8 * k.steer * k.drift); k.charge += dt * (k.steer * k.drift > .3 ? 1.15 : .6); }
    k.h -= turn * (k.air ? .4 : 1) * dt;
    if (inp.assist && !k.drift && k.v > 6) { // Lenkhilfe: ohne Lenken sanft der Strecke folgen, nahe am Rand etwas nach innen
      const q = tr.at(k.s + 6), e = angDiff(q.h + clamp(k.d / WALL, -1, 1) * .22 * (Math.abs(k.d) > 5 ? 1 : 0), k.h);
      if (Math.abs(e) < 1.1) k.h += e * 1.6 * (1 - Math.min(1, Math.abs(k.steer) * 1.6)) * dt;
    }
  }
  const grip = k.ice ? 2.2 : k.drift ? 5 : 11;
  k.m += angDiff(k.h, k.m) * (1 - Math.exp(-grip * dt));
  const bf = Math.exp(-5 * dt); k.bx *= bf; k.bz *= bf;
  k.x += (Math.sin(k.m) * k.v + k.bx) * dt;
  k.z += (Math.cos(k.m) * k.v + k.bz) * dt;

  const from = k.s;
  let p = tr.project(k.x, k.z, k.i);
  const lim = WALL - 1.1;
  if (Math.abs(p.d) > lim) {
    const sd = Math.sign(p.d), into = Math.sin(angDiff(p.h, k.m)) * sd * Math.sign(k.v || 1);
    k.x = p.cx - Math.cos(p.h) * lim * sd; k.z = p.cz + Math.sin(p.h) * lim * sd;
    if (into > 0) {                     // an der Bande entlanggleiten
      const fwd = Math.cos(angDiff(k.m, p.h)) >= 0 ? p.h : p.h + Math.PI;
      if (!k.wall && into > .15) ev.push('wall');
      k.v *= 1 - Math.min(.5, into * (k.wall ? 1.8 * dt : .45));
      k.m += angDiff(fwd, k.m) * Math.min(1, 12 * dt);
      k.h += angDiff(fwd, k.h) * Math.min(1, 5 * dt);
    }
    k.wall = true; p = tr.project(k.x, k.z, p.i);
  } else k.wall = false;
  const lo = tr.funnel(p.s);
  if (p.d < lo) { const q = tr.at(p.s, lo); k.x = q.x; k.z = q.z; k.v *= 1 - Math.min(.5, .5 * dt); k.h += angDiff(p.h - .3, k.h) * Math.min(1, 6 * dt); k.m += angDiff(p.h - .3, k.m) * Math.min(1, 10 * dt); p = tr.project(k.x, k.z, p.i); }
  for (const l of tr.loops) if (from <= l && p.s > l && p.s < l + 8 && k.v > 0) { k.i = p.i; k.s = p.s; k.y = p.y; k.d = p.d; startLoop(k, l); ev.push('loop'); return ev; }
  k.i = p.i; k.s = p.s; k.d = p.d; k.y = p.y; k.off = Math.abs(p.d) > ROAD + .6; k.ice = tr.iceAt(p.s);
  // Schanzen: ueber die Kante springen; wer daneben oder zu langsam ist, stuerzt ab
  for (const j of tr.jumps) if (!k.air && k.v > 0 && from <= j.s && p.s > j.s && p.s < j.s + 8 && Math.abs(p.d - j.d) <= j.w + .3) { k.air = true; k.vy = Math.min(6.5, k.v * .2); k.lift = LIFT; ev.push('jump'); }
  if (k.air) { k.vy -= 16 * dt; k.lift += k.vy * dt; k.off = k.ice = false; if (k.lift <= 0) { k.air = false; k.lift = 0; if (!tr.gapAt(p.s)) ev.push('land'); } }
  else k.lift = tr.rampAt(p.s, p.d);
  if (!k.air && tr.gapAt(p.s)) { Object.assign(k, { fall: 1.5, vy: 0, lift: 0, drift: 0, charge: 0, boost: 0, spin: 0 }); ev.push('fall'); return ev; }
  if (k.air) return ev;
  for (const pad of tr.pads) {
    let ds = p.s - pad.s;
    if (Math.abs(ds) < 3 && Math.abs(p.d - pad.d) < 2.8 && k.spin <= 0) { if (k.boost < .7) ev.push('boost'); k.boost = Math.max(k.boost, 1.0); }
  }
  return ev;
}
const startLoop = (k, l) => { k.loop = .02; k.ls = l; k.ld = clamp(k.d, LANE - 2.7, LANE + 2.7); };
export const driftLevel = k => k.charge > 1.9 ? 2 : k.charge > .85 ? 1 : 0;

// Rempeln: schiebt nur k; der Gegner berechnet seinen Teil selbst
export function bump(k, ox, oz, lift = 0) {
  if (k.fall > 0 || k.rocket > 0 || k.loop > 0 || Math.abs((k.lift || 0) - lift) > 1.1) return false;
  const dx = k.x - ox, dz = k.z - oz, q = Math.hypot(dx, dz);
  if (q > 2.5) return false;
  const nx = q > .01 ? dx / q : 1, nz = q > .01 ? dz / q : 0, push = (2.5 - q) * .5;
  k.x += nx * push; k.z += nz * push;
  const hit = Math.hypot(k.bx, k.bz) < 2;
  if (hit) { k.bx += nx * 7; k.bz += nz * 7; }
  return hit;
}

// Lenkt entlang der Strecke. lane = Wunsch-Querabstand
export function botInput(k, tr, lane = 0, traps = []) {
  const s = k.i < 0 ? tr.project(k.x, k.z).s : k.s;
  const look = 7 + Math.max(0, k.v) * .42;
  for (const t of traps) { const q = tr.project(t.x, t.z); let ds = q.s - s; if (ds < 0) ds += tr.len; if (ds < 26 && Math.abs(q.d - lane) < 3) lane = q.d > 0 ? q.d - 4.5 : q.d + 4.5; }
  const jump = tr.jumps.find(j => j.s - s > -1 && j.s - s < 60); if (jump) lane = jump.d;
  const loop = tr.loops.some(l => l - s > -1 && l - s < 62); if (loop) lane = LANE;
  const ahead = tr.at(s + look + 6);
  const cut = jump || loop ? 0 : clamp(-tr.k[ahead.i] * 130, -4.5, 4.5);   // Kurven innen anfahren
  const p = tr.at(s + look, clamp(lane + cut, -6.3, 6.3));
  const e = angDiff(Math.atan2(p.x - k.x, p.z - k.z), k.h);
  return { steer: clamp(-e * 3.2, -1, 1), brake: Math.abs(e) > .9 && k.v > 16, drift: false };
}
