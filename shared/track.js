// Streckendaten und -geometrie. Wird von Server UND Browser benutzt.
// Richtung h: vorwaerts = (sin h, cos h), rechts = (-cos h, sin h). d > 0 heisst rechts der Mitte.
export const ROAD = 8;      // halbe Fahrbahnbreite
export const WALL = 13;     // halbe Breite bis zur Bande
const STEP = 2;

export const TRACKS = [
  {
    id: 0, name: 'Sonnenbucht', info: 'Leicht · Inselrunde am Meer', theme: 'beach',
    pts: [[-10,-120,2],[50,-122,2],[112,-108,3],[142,-60,5],[128,-8,7],[78,8,6],[42,40,4],[62,88,3],[40,130,2],[-14,132,2],[-44,92,3],[-60,48,5],[-108,28,6],[-138,-18,5],[-128,-74,3],[-78,-112,2]],
    pads: [[.30,-3],[.62,3],[.90,0]], items: [.13,.40,.56,.80], loops: [766], ice: [],
  },
  {
    id: 1, name: 'Frostpass', info: 'Mittel · Bergstraße mit Eisflächen', theme: 'snow',
    pts: [[-20,-140,2],[40,-142,2],[104,-138,4],[146,-104,8],[138,-54,12],[88,-42,14],[36,-52,14],[-8,-34,12],[-2,8,11],[48,20,10],[104,16,9],[146,44,7],[140,96,5],[90,116,4],[36,104,5],[-10,76,7],[-58,92,8],[-108,104,7],[-146,70,5],[-134,22,5],[-94,-14,4],[-112,-60,3],[-118,-108,2],[-76,-138,2]],
    pads: [[.10,0],[.47,3],[.93,-3]], items: [.07,.30,.52,.78], ice: [[.20,.27],[.60,.67]],
  },
  {
    id: 2, name: 'Neonhafen', info: 'Schwer · Enge Kurven bei Nacht', theme: 'neon',
    pts: [[-40,-130,1],[20,-130,1],[80,-130,1],[128,-112,1],[132,-66,2],[92,-46,4],[42,-56,6],[4,-36,7],[18,4,7],[66,10,5],[118,4,3],[150,36,2],[138,82,1],[92,92,1],[56,64,2],[14,58,4],[-8,96,5],[-46,122,4],[-92,110,2],[-104,66,1],[-68,36,1],[-50,-2,1],[-78,-36,1],[-124,-54,1],[-134,-100,1],[-98,-128,1]],
    pads: [[.05,3],[.34,0],[.52,-3],[.86,0]], items: [.10,.31,.50,.74], loops: [422], ice: [],
  },
  {
    id: 3, name: 'Rast', info: 'Mittel · Dorfrunde mit Feldern und Baggersee', theme: 'village',
    pts: [[-30,-135,3],[30,-138,3],[88,-130,4],[128,-98,6],[126,-52,8],[86,-30,9],[48,-44,9],[8,-62,8],[-30,-46,7],[-30,-6,6],[6,20,5],[56,18,5],[104,24,5],[138,58,6],[126,104,7],[80,126,8],[30,110,8],[-14,84,7],[-58,78,6],[-88,110,6],[-130,104,7],[-146,60,8],[-118,24,8],[-98,-14,7],[-122,-54,5],[-128,-98,4],[-88,-130,3]],
    pads: [[.08,0],[.42,3],[.66,-3],[.93,0]], items: [.05,.28,.50,.77], ice: [], lake: [66, 68, 30, 2.4], village: [-62, 28],
  },
  {
    id: 4, name: 'Fridingen', info: 'Mittel · Donautal mit Brücken und Felsen', theme: 'danube',
    pts: [[-40,-135,6],[20,-138,6],[80,-132,6],[124,-106,6],[138,-60,6],[134,-8,7],[140,44,8],[124,90,11],[82,106,14],[42,84,16],[4,64,16],[-32,82,15],[-60,116,13],[-100,122,11],[-134,92,9],[-138,44,7],[-132,-4,6.5],[-138,-56,6],[-124,-104,6],[-88,-130,6]],
    pads: [[.06,3],[.35,0],[.60,-3],[.87,0]], items: [.04,.225,.52,.735], ice: [], village: [6, 8],
    jumps: [[261, 0, 3.8, 14], [731, 2.4, 3.6, 14]],   // Schanzen: [Meter der Kante, Querlage, halbe Breite, Luecke dahinter]
    river: [[-340,-70],[-230,-40],[-135,-2],[-85,8],[-45,-22],[-2,-58],[42,-52],[74,-12],[104,4],[136,-4],[215,-34],[340,10]],
  },
  {
    id: 5, name: 'Pistengaudi', info: 'Schwer · Bergauf und bergab im Skigebiet', theme: 'ski',
    pts: [[-20,-138,4],[44,-140,4],[104,-132,6],[142,-96,10],[138,-48,15],[96,-26,19],[44,-36,22],[-4,-58,24],[-46,-42,26],[-42,2,27],[6,20,26],[62,18,24],[114,34,21],[136,80,17],[100,116,14],[46,104,12],[0,78,11],[-42,92,11],[-86,114,10],[-132,92,9],[-136,40,8],[-108,-4,7],[-122,-52,6],[-136,-98,5],[-88,-134,4]],
    pads: [[.04,0],[.17,3],[.45,-3],[.90,0]], items: [.08,.30,.50,.74], ice: [[.345,.385],[.66,.72]],
    jumps: [[297, 0, 3.8, 13], [511, -2.2, 3.6, 14]],
  },
];

const wrap = (a, n) => ((a % n) + n) % n;
export const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

export const LOOP = 9, LANE = 4, FUNNEL = 32; // Looping: Radius, Querlage der Einfahrt (Ausfahrt gespiegelt), Laenge der Leitbande
export const RAMP = 9, LIFT = 1.4; // Laenge und Hoehe der Schanzen
export class Track {
  constructor(id) {
    const def = this.def = TRACKS[id];
    const P = def.pts, n = P.length, raw = [];
    // Uniformer B-Spline: schneidet Ecken etwas ab, dafuer immer weiche Kurven
    for (let i = 0; i < n; i++) for (let j = 0; j < 40; j++) {
      const t = j / 40, u = 1 - t, a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
      const w = [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
      raw.push([0, 1, 2].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2] + d[k] * w[3]));
    }
    const cum = [0];
    for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    this.len = cum[raw.length];
    const N = this.n = Math.round(this.len / STEP);
    this.step = this.len / N;
    this.x = new Float64Array(N); this.z = new Float64Array(N); this.y = new Float64Array(N); this.h = new Float64Array(N); this.k = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const s = i * this.step; while (cum[j + 1] < s) j++;
      const f = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % raw.length];
      this.x[i] = a[0] + (b[0] - a[0]) * f; this.z[i] = a[1] + (b[1] - a[1]) * f; this.y[i] = a[2] + (b[2] - a[2]) * f;
    }
    for (let i = 0; i < N; i++) { const a = wrap(i - 1, N), b = (i + 1) % N; this.h[i] = Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]); }
    for (let i = 0; i < N; i++) this.k[i] = angDiff(this.h[(i + 2) % N], this.h[wrap(i - 2, N)]) / (4 * this.step);
    this.pads = def.pads.map(([f, d]) => ({ s: f * this.len, d }));
    const snap = v => Math.round(v / this.step) * this.step;
    this.jumps = (def.jumps || []).map(([s, d, w, gap]) => ({ s: snap(s), d, w, end: snap(s + gap) }));
    this.loops = def.loops || [];
    this.crystals = [];
    for (const f of def.items) for (const d of [-5.4, -1.8, 1.8, 5.4]) { const p = this.at(f * this.len, d); this.crystals.push({ x: p.x, z: p.z, y: p.y }); }
  }
  at(s, d = 0) {
    const N = this.n, q = wrap(s, this.len) / this.step, i = Math.floor(q) % N, j = (i + 1) % N, f = q - Math.floor(q);
    const h = this.h[i] + angDiff(this.h[j], this.h[i]) * f;
    return { x: this.x[i] + (this.x[j] - this.x[i]) * f - Math.cos(h) * d, z: this.z[i] + (this.z[j] - this.z[i]) * f + Math.sin(h) * d, y: this.y[i] + (this.y[j] - this.y[i]) * f, h, i };
  }
  // Position -> Streckenmeter s, Querabstand d. hint = letzter Index (nur Umgebung absuchen)
  project(x, z, hint = -1) {
    const N = this.n; let best = 1e9, bi = 0;
    const scan = (from, cnt) => { for (let c = 0; c < cnt; c++) { const i = wrap(from + c, N), q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (q < best) { best = q; bi = i; } } };
    if (hint >= 0) scan(hint - 12, 25);
    if (hint < 0 || best > 26 * 26) { best = 1e9; scan(0, N); }
    let h = this.h[bi];
    const dx = x - this.x[bi], dz = z - this.z[bi], along = dx * Math.sin(h) + dz * Math.cos(h);
    const s = wrap(bi * this.step + along, this.len), c = this.at(s);
    const d = (x - c.x) * -Math.cos(c.h) + (z - c.z) * Math.sin(c.h);
    return { i: bi, s, d, h: c.h, y: c.y, cx: c.x, cz: c.z };
  }
  iceAt(s) { const f = s / this.len; return this.def.ice.some(([a, b]) => f > a && f < b); }
  // Leitbande vor dem Looping: kleinster erlaubter Querabstand
  funnel(s) { for (const l of this.loops) if (s > l - FUNNEL && s <= l) return Math.min(1, (s - l + FUNNEL) / (FUNNEL - 4)) * (WALL + .3) - WALL + .5; return -1e9; }
  // Punkt im Looping: w = Winkel 0..2 Pi, d = Querlage bei der Einfahrt
  loopAt(l, w, d) { const f = w / 6.283185; return { ...this.at(l + LOOP * Math.sin(w), d - 2 * LANE * f * f * (3 - 2 * f)), up: LOOP * (1 - Math.cos(w)) }; }
  gapAt(s) { return this.jumps.find(j => s > j.s && s < j.end); }
  rampAt(s, d) { for (const j of this.jumps) { const f = (s - j.s + RAMP) / RAMP; if (f > 0 && f <= 1 && Math.abs(d - j.d) <= j.w + .3) return f * LIFT; } return 0; }
  // Hindernisse nie auf Anlauf, Luecke oder Landung legen
  clear(s, back = false) { const q = wrap(s, this.len); for (const j of this.jumps) if (q > j.s - 34 && q < j.end + 32) return back ? j.s - 36 : j.end + 34; for (const l of this.loops) if (q > l - 40 && q < l + 14) return back ? l - 42 : l + 16; return s; }
  grid(slot) { const back = 7 + slot * 5; const p = this.at(-back, slot % 2 ? 3.2 : -3.2); return { ...p, total: -back }; }
}
