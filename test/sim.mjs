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
  const g = t.grid(3), k = newKart(g); let total = g.total, last = t.project(k.x, k.z).s, time = 0, walls = 0, offT = 0, laps = [];
  while (total < 3 * t.len && time < 400) {
    for (const e of stepKart(k, botInput(k, t, 0), t, 1 / 60)) if (e === 'wall') walls++;
    let ds = k.s - last; if (ds > t.len / 2) ds -= t.len; if (ds < -t.len / 2) ds += t.len; total += ds; last = k.s; time += 1 / 60; if (k.off) offT += 1 / 60;
    if (total > (laps.length + 1) * t.len) laps.push(+time.toFixed(1));
  }
  const ok = minR > WALL && sep > 2 * WALL + 4 && laps.length === 3; if (!ok) bad++;
  console.log(ok ? 'OK ' : 'FEHLER', T.name, { len: Math.round(t.len), minR: +minR.toFixed(1), sep: +sep.toFixed(1), at, slope: +slope.toFixed(3), laps, walls, offT: +offT.toFixed(1) });
}
process.exit(bad ? 1 : 0);
