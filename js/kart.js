// Kart-Modell, Fahrfiguren (eigene Roboter-Figuren) und Partikel
import * as T from '../vendor/three.js';
import { maps, glow } from './pbr.js';
export const DRIVERS = [
  { name: 'Funki', color: '#ff7a1a', trim: '#ffe0b8' }, { name: 'Moosi', color: '#3fae4a', trim: '#dcf5b8' }, { name: 'Welli', color: '#2b86e8', trim: '#c9ecff' },
  { name: 'Plumi', color: '#9a4fe0', trim: '#efd4ff' }, { name: 'Zitro', color: '#f5c518', trim: '#fff6c4' }, { name: 'Kirsch', color: '#e0315a', trim: '#ffd0da' }, { name: 'Zacki', color: '#12a594', trim: '#cbb6ff' }, { name: 'Bolle', color: '#54687f', trim: '#ffcf9e' },
];
const G = {}; const geo = (k, f) => G[k] ||= f();
const M = {}; const mat = (c, basic) => M[c + basic] ||= basic ? glow(c, 2.2) : new T.MeshStandardMaterial(c === '#b9c0cc' ? { color: c, metalness: 1, roughness: .28 } : c === '#23232e' ? { color: c, roughness: .8, ...maps('asphalt'), map: null } : { color: c, roughness: 1, metalness: .15, ...maps('paint'), map: null });
const part = (p, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };

// Feste Teile einer Gruppe je Material zu einem Netz verschmelzen: spart viele Zeichenaufrufe
const merged = {};
function bake(group, key) {
  const parts = group.children.filter(o => o.isMesh && !o.userData.live), by = new Map(); group.updateMatrix();
  for (const o of parts) { group.remove(o); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); }
  let n = 0; for (const [m, list] of by) {
    const g = merged[key + n++] ||= (() => { const a = { position: [], normal: [], uv: [] }; for (const o of list) { o.updateMatrix(); const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); for (const k in a) for (const v of q.attributes[k].array) a[k].push(v); q.dispose(); } const r = new T.BufferGeometry(); for (const k in a) r.setAttribute(k, new T.Float32BufferAttribute(a[k], k === 'uv' ? 2 : 3)); return r; })();
    group.add(new T.Mesh(g, m));
  }
}
// Zickzack-Trikot fuer Zacki
const jersey = () => M.jersey ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#4a22b0'; x.fillRect(0, 0, 128, 128); x.lineWidth = 9; ['#8a5cf0', '#6a35d9', '#a02a8a', '#8a5cf0'].forEach((k, i) => { x.strokeStyle = k; x.beginPath(); for (let j = -1; j <= 9; j++) x.lineTo(j * 16, i * 32 + (j & 1 ? 20 : 4)); x.stroke(); }); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return new T.MeshStandardMaterial({ map: t, roughness: .7 }); })();
function zackiHead(head) {
  const skin = mat('#ffd0b0'), hair = M.hair ||= new T.MeshStandardMaterial({ color: '#2e2019', ...maps('leaf'), map: null }), dark = mat('#2a1b12'), sph = (n, a, b, c) => geo('z' + n, () => new T.SphereGeometry(1, 16, 12).scale(a, b, c));
  part(head, sph('h', .45, .48, .45), skin, 0, 0, 0);
  for (const s of [-1, 1]) { part(head, sph('ear', .07, .12, .1), skin, s * .46, -.02, 0); part(head, sph('ew', .085, .07, .04), mat('#fdfaf5'), s * .16, .04, .41); part(head, sph('ei', .045, .05, .03), dark, s * .16, .04, .445); part(head, geo('zbrow', () => new T.BoxGeometry(.17, .035, .04)), dark, s * .17, .155, .425, 0, 0, s * -.12); }
  part(head, sph('no', .055, .05, .06), skin, 0, -.06, .46);
  const grin = (n, k, dz) => geo(n, () => { const q = new T.Shape(); q.moveTo(-.17 * k, 0); q.lineTo(.17 * k, 0); q.quadraticCurveTo(.12 * k, -.13 * k, 0, -.13 * k); q.quadraticCurveTo(-.12 * k, -.13 * k, -.17 * k, 0); return new T.ExtrudeGeometry(q, { depth: dz, bevelEnabled: false }); });
  part(head, grin('zlip', 1.18, .05), mat('#b4584e'), 0, -.155, .385); part(head, grin('zteeth', 1, .06), mat('#fffaf0'), 0, -.165, .385);
  part(head, geo('zcap', () => new T.SphereGeometry(.5, 18, 12, 0, 6.3, 0, 1.75).scale(1, 1.06, 1)), hair, 0, .05, -.05, -.42);
  const lock = geo('zlock', () => new T.ConeGeometry(.11, .3, 6)); for (const [x, y, rz] of [[-.32, .27, .35], [-.17, .27, .15], [0, .26, -.1], [.15, .28, -.2], [.31, .27, -.35]]) part(head, lock, hair, x, y, .36 - Math.abs(x) * .35, Math.PI - .25, 0, rz);
  for (const [x, z] of [[-.15, .05], [.1, -.05], [.02, .2], [-.05, -.22]]) part(head, lock, hair, x, .56, z, .5 - z, 0, -x * 2);
}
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
  const human = di === 6, body2 = human ? jersey() : W;
  part(dr, geo('torso', () => new T.CylinderGeometry(.32, .42, .65, 10)), body2, 0, .3, 0);
  for (const s of [-1, 1]) part(dr, geo('arm', () => new T.CylinderGeometry(.09, .09, .7, 6)), body2, s * .36, .42, .3, Math.PI / 2 - .25, 0, s * .25);
  const head = new T.Group(); head.position.y = 1; dr.add(head);
  if (human) zackiHead(head); else {
  part(head, geo('head', () => new T.SphereGeometry(.47, 16, 12)), C, 0, 0, 0);
  part(head, geo('vis', () => new T.SphereGeometry(.4, 14, 10).scale(1, .62, .7)), K, 0, .03, .23);
  for (const s of [-1, 1]) part(head, geo('eye', () => new T.SphereGeometry(.075, 8, 6)), mat('#aef8ff', true), s * .15, .06, .5);
  }
  const ball = geo('ball', () => new T.SphereGeometry(.13, 8, 6)), cone = geo('cone', () => new T.ConeGeometry(.16, .45, 8));
  if (di === 0) { part(head, geo('ant', () => new T.CylinderGeometry(.03, .03, .4, 5)), K, 0, .62, 0); part(head, ball, mat('#ffe66b', true), 0, .85, 0); }
  if (di === 1) for (const s of [-1, 1]) part(head, geo('leaf', () => new T.SphereGeometry(.24, 8, 6).scale(1, .25, .55)), mat('#8fd94f'), s * .2, .56, 0, 0, 0, s * .5);
  if (di === 2) part(head, box(.08, .42, .6), W, 0, .5, -.12, -.35);
  if (di === 3) for (const s of [-1, 1]) part(head, cone, W, s * .33, .45, 0, 0, 0, -s * .5);
  if (di === 4) for (const z of [-.25, 0, .25]) part(head, cone, W, 0, .55 - Math.abs(z) * .3, z, z * 1.4);
  if (di === 7) { part(head, geo('hatB', () => new T.CylinderGeometry(.05, .05, .25, 6)), K, 0, .55, 0); for (const s of [-1, 1]) part(head, box(.5, .04, .16), W, s * .27, .68, 0, s * .3); }
  if (di === 5) for (const s of [-1, 1]) part(head, geo('bun', () => new T.SphereGeometry(.22, 10, 8)), C, s * .36, .4, -.05);
  bake(dr, `dr${di}_`); bake(head, `he${di}_`); bake(body, `bo${di}_`);
  // Raeder
  const tyre = geo('ty', () => new T.CylinderGeometry(.42, .42, .36, 14).rotateZ(Math.PI / 2)), hub = geo('hub', () => new T.CylinderGeometry(.2, .2, .38, 6).rotateZ(Math.PI / 2)), wheels = [];
  for (const [x, z] of [[-.95, 1.05], [.95, 1.05], [-.98, -.95], [.98, -.95]]) { const p = new T.Group(), r = new T.Group(); p.position.set(x, .42, z); r.add(new T.Mesh(tyre, K), new T.Mesh(hub, W)); p.add(r); tilt.add(p); wheels.push({ p, r, front: z > 0 }); }
  const shadow = new T.Mesh(geo('sh', () => new T.CircleGeometry(1, 20)), M.sh ||= new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .32, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.35, 1.9, 1); shadow.position.y = .06; tilt.add(shadow);
  const flames = [-1, 1].map(s => { const f = part(body, geo('fl', () => new T.ConeGeometry(.2, 1.1, 8)), mat('#ffb52e', true), s * .38, .74, -2.1, -Math.PI / 2); f.visible = false; return f; });
  // Silvesterrakete auf dem Dach, nur waehrend des Raketenflugs sichtbar
  const rocket = new T.Group(); rocket.position.set(0, 1.95, -.95); rocket.visible = false; body.add(rocket);
  const tube = (n, r1, r2, h, z, c, lit) => part(rocket, geo(n, () => new T.CylinderGeometry(r1, r2, h, 14)), mat(c, lit), 0, 0, z, Math.PI / 2);
  tube('rkA', .42, .42, 1.5, 0, '#8a4fe8'); tube('rkB', .44, .44, .3, .35, '#3ff0c8', true); tube('rkC', .44, .44, .3, -.35, '#3ff0c8', true); tube('rkN', .02, .52, .9, 1.2, '#ffd23f'); tube('rkS', .05, .05, 2.4, -1.3, '#c89a5b');
  const jet = part(rocket, geo('rkF', () => new T.ConeGeometry(.36, 2, 10)), mat('#ffb52e', true), 0, 0, -1.7, -Math.PI / 2);
  const bubble = new T.Mesh(geo('bu', () => new T.SphereGeometry(2, 20, 14)), M.bu ||= new T.MeshStandardMaterial({ roughness: .05, color: '#8ff0ff', emissive: '#2aa7d8', transparent: true, opacity: .3, depthWrite: false })); bubble.position.y = .9; bubble.visible = false; root.add(bubble);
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
      rocket.visible = !!s.rocket; if (s.rocket) { jet.scale.setScalar(.8 + Math.random() * .5); rocket.rotation.z = t * 9; }
      bubble.visible = !!s.shield; bubble.scale.setScalar(1 + Math.sin(t * 6) * .03);
    },
    dispose() { if (label) { label.material.map.dispose(); label.material.dispose(); } },
  };
}

export function makeThing(type) {
  const g = new T.Group();
  if (type === 2) { const b = geo('foam', () => new T.IcosahedronGeometry(.6, 1)), m = M.foam ||= new T.MeshStandardMaterial({ roughness: .25, color: '#ffd9f3', emissive: '#d06ab0', emissiveIntensity: .3 }); for (const [x, y, z, s] of [[0, .4, 0, 1.2], [.75, .25, .2, .8], [-.7, .25, .35, .85], [.1, .25, -.75, .8], [.1, .95, .1, .6]]) { const o = new T.Mesh(b, m); o.position.set(x, y, z); o.scale.setScalar(s); g.add(o); } }
  else if (type === 6) { // Sperre: gestreifte Tonne mit Blinklicht
    const m = M.barr ||= (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#fff8ec' : '#ff5a1f'; x.fillRect(0, i * 16, 8, 16); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: t, roughness: .5 }); })();
    const a = new T.Mesh(geo('bar', () => new T.CylinderGeometry(.75, 1.05, 1.9, 14)), m), l = new T.Mesh(geo('barl', () => new T.SphereGeometry(.28, 10, 8)), mat('#ffb52e', true)); a.position.y = .95; l.position.y = 2.1; g.add(a, l);
  } else { g.add(new T.Mesh(geo('sb', () => new T.IcosahedronGeometry(.55, 1)), mat('#fff6a8', true)), new T.Mesh(geo('sr', () => new T.TorusGeometry(.95, .09, 6, 18)), mat('#3ff0ff', true))); }
  return g;
}

export class Particles {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-999); this.c = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.g = new Float32Array(n);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('color', new T.BufferAttribute(this.c, 3)); this.geo = g;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'), r = x.createRadialGradient(16, 16, 2, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
    const m = this.points = new T.Points(g, new T.PointsMaterial({ size: .65, map: new T.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m); this.col = new T.Color();
  }
  emit(x, y, z, color, n = 1, spd = 3, upv = 2, grav = 6) { for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % this.n, b = i * 3; this.p.set([x, y, z], b); this.v.set([(Math.random() - .5) * spd * 2, Math.random() * upv + .5, (Math.random() - .5) * spd * 2], b); this.col.set(color).multiplyScalar(color[1] === 'f' || color === '#4fd8ff' ? 1.6 : 1); this.c.set([this.col.r, this.col.g, this.col.b], b); this.life[i] = .35 + Math.random() * .35; this.g[i] = grav; } }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; const b = i * 3; this.life[i] -= dt; if (this.life[i] <= 0) { this.p[b + 1] = -999; continue; } this.v[b + 1] -= this.g[i] * dt; for (let k = 0; k < 3; k++) this.p[b + k] += this.v[b + k] * dt; } this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; }
}
