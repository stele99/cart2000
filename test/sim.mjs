// Prueft Streckengeometrie und laesst Bots auf jeder Strecke 3 Runden fahren
import { Track, TRACKS, WALL } from '../shared/track.js';
import { newKart, stepKart, botInput } from '../shared/physics.js';
let bad = 0;
for (const T of TRACKS) {
  const t = new Track(T.id); let minR = 1e9, sep = 1e9, slope = 0, at;
  for (let i = 0; i < t.n; i++) {
    minR = Math.min(minR, 1 / Math.abs(t.k[i])); slope = Math.max(slope, Math.abs(t.y[(i + 1) % t.n] - t.y[i]) / t.step);
    for (let j = i + 30; j < t.n; j++) if (t.n - j + i > 30) { const q = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]); if (q < sep) { sep = q; at = [t.x[i], t.z[i], t.x[j], t.z[j]].map(Math.round); } }
  }
  const g = t.grid(3), k = newKart(g); let total = g.total, last = t.project(k.x, k.z).s, time = 0, walls = 0, jumps = 0, loops = 0, falls = 0, offT = 0, laps = [];
  while (total < 3 * t.len && time < 400) {
    for (const e of stepKart(k, botInput(k, t, 0), t, 1 / 60)) { if (e === 'wall') walls++; if (e === 'jump') jumps++; if (e === 'loop') loops++; if (e === 'fall') falls++; }
    let ds = k.s - last; if (ds > t.len / 2) ds -= t.len; if (ds < -t.len / 2) ds += t.len; total += ds; last = k.s; time += 1 / 60; if (k.off) offT += 1 / 60;
    if (total > (laps.length + 1) * t.len) laps.push(+time.toFixed(1));
  }
  const ok = !falls && loops === 3 * t.loops.length && jumps === 3 * t.jumps.length && minR > WALL && sep > 2 * WALL + 4 && laps.length === 3; if (!ok) bad++;
  console.log(ok ? 'OK ' : 'FEHLER', T.name, { len: Math.round(t.len), minR: +minR.toFixed(1), sep: +sep.toFixed(1), at, slope: +slope.toFixed(3), laps, jumps, loops, falls, walls, offT: +offT.toFixed(1) });
}
// Schanzen: Treffer, daneben, zu langsam, Zeitverlust
for (const T of TRACKS) { const t = new Track(T.id); for (const j of t.jumps) {
  const run = (d, v) => { const p = t.at(j.s - 12, d), k = newKart(p); Object.assign(k, { v, i: p.i, s: j.s - 12, mul: v / 30 }); const ev = []; let time = 0; while (time < 9) { const q = t.at(k.s + 9, d); ev.push(...stepKart(k, { steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(Math.atan2(q.x - k.x, q.z - k.z) - k.h), Math.cos(Math.atan2(q.x - k.x, q.z - k.z) - k.h)) * 3)) }, t, 1 / 60)); time += 1 / 60; if (ev.includes('back')) k.mul = 1; if (k.s > j.end + 90) break; } return { ev, time, d: k.d }; };
  const hit = run(j.d, 30), fast = run(j.d, 41), mag = run(j.d, 21), slow = run(j.d, 11), side = j.d > 0 ? j.d - j.w - 2 : j.d + j.w + 2, miss = run(side, 30);
  const ok = [hit, fast, mag].every(r => r.ev.includes('land') && !r.ev.includes('fall')) && [slow, miss].every(r => r.ev.includes('fall') && r.ev.includes('back')); if (!ok) bad++;
  console.log(ok ? 'OK ' : 'FEHLER', 'Schanze', T.name, 'Zeitverlust daneben', (miss.time - hit.time).toFixed(1), 's', ok ? '' : JSON.stringify({ hit, fast, mag, slow, miss }));
} }
// Looping: aus jeder Spur, langsam, schnell und mit Rakete genau einmal durch, danach wieder links auf der Strasse
for (const T of TRACKS) { const t = new Track(T.id); for (const l of t.loops) for (const [d, v, rocket] of [[-11, 30, 0], [-6, 30, 0], [0, 30, 0], [6, 30, 0], [11, 15, 0], [0, 4, 0], [0, 41, 0], [-4, 64, 3], [3, 64, .5]]) {
  const p = t.at(l - 40, d), k = newKart(p); Object.assign(k, { v, i: p.i, s: l - 40, d, rocket }); let n = 0, top = 0, out = null, time = 0, way = 0, last = k.s;
  while (time < 12) { for (const e of stepKart(k, { steer: 0, assist: true }, t, 1 / 60)) if (e === 'loop') n++; const q = t.project(k.x, k.z), ds = (q.s - last + t.len * 1.5) % t.len - t.len / 2; way += ds; last = q.s; top = Math.max(top, k.lift); if (n && !k.loop && out === null) out = k.d; time += 1 / 60; if (way > 90) break; }
  const ok = n === 1 && top > 17 && out < 0 && out > -8 && way > 90; if (!ok) { bad++; console.log('FEHLER Looping', T.name, { d, v, rocket, n, top, out, way, time }); }
} if (t.loops.length) console.log('Looping geprueft', T.name); }
process.exit(bad ? 1 : 0);
