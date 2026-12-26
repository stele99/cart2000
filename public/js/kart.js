// Kart-Modell, Fahrfiguren (eigene Roboter-Figuren) und Partikel
import * as T from '../vendor/three.js';
export const DRIVERS = [
  { name: 'Funki', color: '#ff7a1a', trim: '#ffe0b8' }, { name: 'Moosi', color: '#3fae4a', trim: '#dcf5b8' }, { name: 'Welli', color: '#2b86e8', trim: '#c9ecff' },
  { name: 'Plumi', color: '#9a4fe0', trim: '#efd4ff' }, { name: 'Zitro', color: '#f5c518', trim: '#fff6c4' }, { name: 'Kirsch', color: '#e0315a', trim: '#ffd0da' },
];
const G = {}; const geo = (k, f) => G[k] ||= f();
const M = {}; const mat = (c, basic) => M[c + basic] ||= new (basic ? T.MeshBasicMaterial : T.MeshLambertMaterial)({ color: c });
const part = (p, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };

export function makeKart(di, name) {
  const d = DRIVERS[di], root = new T.Group(), tilt = new T.Group(), body = new T.Group(); root.add(tilt); tilt.add(body);
  const C = mat(d.color), W = mat(d.trim), K = mat('#23232e'), S = mat('#b9c0cc'), box = (a, b, c) => geo(`b${a},${b},${c}`, () => new T.BoxGeometry(a, b, c));
  part(body, box(1.3, .3, 2.5), C, 0, .42, 0);
  part(body, geo('nose', () => new T.CylinderGeometry(.35, .62, .9, 6)), C, 0, .52, 1.35, Math.PI / 2);
  part(body, box(1.7, .12, .35), W, 0, .36, 1.75);
  for (const s of [-1, 1]) { part(body, box(.34, .4, 1.3), W, s * .82, .46, -.05); part(body, geo('ex', () => new T.CylinderGeometry(.11, .14, .6, 8)), S, s * .38, .68, -1.4, Math.PI / 2 + .25); }
  part(body, box(1.1, .75, .22), K, 0, .9, -.75, -.15); part(body, box(1.0, .4, .5), S, 0, .72, -1.1); part(body, box(1.7, .1, .45), C, 0, 1.28, -1.3); for (const s of [-1, 1]) part(body, box(.08, .5, .3), K, s * .6, 1.05, -1.3);
  part(body, geo('sw', () => new T.TorusGeometry(.25, .05, 6, 14)), K, 0, .98, .5, -.5);
  // Figur
  const dr = new T.Group(); dr.position.set(0, .7, -.2); body.add(dr);
  part(dr, geo('torso', () => new T.CylinderGeometry(.32, .42, .65, 10)), W, 0, .3, 0);
  for (const s of [-1, 1]) part(dr, geo('arm', () => new T.CylinderGeometry(.09, .09, .7, 6)), W, s * .36, .42, .3, Math.PI / 2 - .25, 0, s * .25);
  const head = new T.Group(); head.position.y = 1; dr.add(head);
  part(head, geo('head', () => new T.SphereGeometry(.47, 16, 12)), C, 0, 0, 0);
  part(head, geo('vis', () => new T.SphereGeometry(.4, 14, 10).scale(1, .62, .7)), K, 0, .03, .23);
  for (const s of [-1, 1]) part(head, geo('eye', () => new T.SphereGeometry(.075, 8, 6)), mat('#aef8ff', true), s * .15, .06, .5);
  const ball = geo('ball', () => new T.SphereGeometry(.13, 8, 6)), cone = geo('cone', () => new T.ConeGeometry(.16, .45, 8));
  if (di === 0) { part(head, geo('ant', () => new T.CylinderGeometry(.03, .03, .4, 5)), K, 0, .62, 0); part(head, ball, mat('#ffe66b', true), 0, .85, 0); }
  if (di === 1) for (const s of [-1, 1]) part(head, geo('leaf', () => new T.SphereGeometry(.24, 8, 6).scale(1, .25, .55)), mat('#8fd94f'), s * .2, .56, 0, 0, 0, s * .5);
  if (di === 2) part(head, box(.08, .42, .6), W, 0, .5, -.12, -.35);
  if (di === 3) for (const s of [-1, 1]) part(head, cone, W, s * .33, .45, 0, 0, 0, -s * .5);
  if (di === 4) for (const z of [-.25, 0, .25]) part(head, cone, W, 0, .55 - Math.abs(z) * .3, z, z * 1.4);
  if (di === 5) for (const s of [-1, 1]) part(head, geo('bun', () => new T.SphereGeometry(.22, 10, 8)), C, s * .36, .4, -.05);
  // Raeder
  const tyre = geo('ty', () => new T.CylinderGeometry(.42, .42, .36, 14).rotateZ(Math.PI / 2)), hub = geo('hub', () => new T.CylinderGeometry(.2, .2, .38, 6).rotateZ(Math.PI / 2)), wheels = [];
  for (const [x, z] of [[-.95, 1.05], [.95, 1.05], [-.98, -.95], [.98, -.95]]) { const p = new T.Group(), r = new T.Group(); p.position.set(x, .42, z); r.add(new T.Mesh(tyre, K), new T.Mesh(hub, W)); p.add(r); tilt.add(p); wheels.push({ p, r, front: z > 0 }); }
  const shadow = new T.Mesh(geo('sh', () => new T.CircleGeometry(1, 20)), M.sh ||= new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .32, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.35, 1.9, 1); shadow.position.y = .06; tilt.add(shadow);
  const flames = [-1, 1].map(s => { const f = part(body, geo('fl', () => new T.ConeGeometry(.2, 1.1, 8)), mat('#ffb52e', true), s * .38, .74, -2.1, -Math.PI / 2); f.visible = false; return f; });
  const bubble = new T.Mesh(geo('bu', () => new T.SphereGeometry(2, 20, 14)), M.bu ||= new T.MeshLambertMaterial({ color: '#8ff0ff', emissive: '#2aa7d8', transparent: true, opacity: .3, depthWrite: false })); bubble.position.y = .9; bubble.visible = false; root.add(bubble);
  let label = null;
  if (name) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '800 34px system-ui,sans-serif'; const w = Math.min(250, x.measureText(name).width + 34); x.fillStyle = d.color; x.beginPath(); x.roundRect(128 - w / 2, 6, w, 50, 25); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.45)'; x.strokeText(name, 128, 32, 220); x.fillText(name, 128, 32, 220); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; label = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: true })); label.scale.set(4, 1, 1); label.position.y = 3.5; root.add(label); }
  let roll = 0, spin = 0, lean = 0;
  return {
    root, label,
    // s: {x,y,z,r (Blickrichtung), pitch, v, steer, boost, spin, shield, drift}
    update(s, t, dt) {
      root.position.set(s.x, s.y, s.z); root.rotation.y = s.r;
      tilt.rotation.x = -s.pitch;
      spin = s.spin ? spin + dt * 13 : 0; body.rotation.y = spin;
      lean += ((s.steer || 0) * (s.drift ? .13 : .07) - lean) * Math.min(1, dt * 10); body.rotation.z = lean; head.rotation.y = -(s.steer || 0) * .5;
      body.position.y = Math.abs(s.v) > 1 ? Math.sin(t * 38) * .018 : Math.sin(t * 22) * .012;
      roll += s.v * dt / .42; for (const w of wheels) { w.r.rotation.x = roll; if (w.front) w.p.rotation.y = -(s.steer || 0) * .4; }
      for (const f of flames) { f.visible = !!s.boost; f.scale.setScalar(.8 + Math.random() * .7); }
      bubble.visible = !!s.shield; bubble.scale.setScalar(1 + Math.sin(t * 6) * .03);
    },
    dispose() { if (label) { label.material.map.dispose(); label.material.dispose(); } },
  };
}

export function makeThing(type) {
  const g = new T.Group();
  if (type === 2) { const b = geo('foam', () => new T.IcosahedronGeometry(.6, 1)), m = M.foam ||= new T.MeshLambertMaterial({ color: '#ffd9f3', emissive: '#d06ab0', emissiveIntensity: .3 }); for (const [x, y, z, s] of [[0, .4, 0, 1.2], [.75, .25, .2, .8], [-.7, .25, .35, .85], [.1, .25, -.75, .8], [.1, .95, .1, .6]]) { const o = new T.Mesh(b, m); o.position.set(x, y, z); o.scale.setScalar(s); g.add(o); } }
  else { g.add(new T.Mesh(geo('sb', () => new T.IcosahedronGeometry(.55, 1)), mat('#fff6a8', true)), new T.Mesh(geo('sr', () => new T.TorusGeometry(.95, .09, 6, 18)), mat('#3ff0ff', true))); }
  return g;
}

export class Particles {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-999); this.c = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.g = new Float32Array(n);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('color', new T.BufferAttribute(this.c, 3)); this.geo = g;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'), r = x.createRadialGradient(16, 16, 2, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
    const m = new T.Points(g, new T.PointsMaterial({ size: .65, map: new T.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m); this.col = new T.Color();
  }
  emit(x, y, z, color, n = 1, spd = 3, upv = 2, grav = 6) { for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % this.n, b = i * 3; this.p.set([x, y, z], b); this.v.set([(Math.random() - .5) * spd * 2, Math.random() * upv + .5, (Math.random() - .5) * spd * 2], b); this.col.set(color); this.c.set([this.col.r, this.col.g, this.col.b], b); this.life[i] = .35 + Math.random() * .35; this.g[i] = grav; } }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; const b = i * 3; this.life[i] -= dt; if (this.life[i] <= 0) { this.p[b + 1] = -999; continue; } this.v[b + 1] -= this.g[i] * dt; for (let k = 0; k < 3; k++) this.p[b + k] += this.v[b + k] * dt; } this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; }
}
