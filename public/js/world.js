// Baut aus den Streckendaten eine 3D-Welt. Alles wird im Code erzeugt, keine Bilddateien.
import * as T from '../vendor/three.js';
import { ROAD, WALL } from '../shared/track.js';
import { pbr, tiled, glow, reflective } from './pbr.js';

export const THEMES = {
  beach: { sky: ['#2f8fe0', '#cdeefb'], fog: '#cdeefb', fogD: [140, 520], sun: '#fff1cf', sunI: 2.4, amb: ['#d9f1ff', '#d9b77c'], ambI: 1.5, road: '#a3a6ad', line: '#ffffff', shoulder: '#eccf90', ground: '#f0d597', ground2: '#79b84f', kerb: ['#ff6b4a', '#fff7e6'], wall: ['#1fb5a8', '#fff7e6'], dir: [.62, .5, .6], sunK: 14, env: .55, floor: 'sand', look: { expo: 1, bloom: .5, rays: 1.1, lift: [.0, .012, .03], gain: [1.03, 1, .96], con: 1.07, sat: 1.14, vig: .35 } },
  snow: { sky: ['#5c86bd', '#f3e4e6'], fog: '#e6e6f0', fogD: [110, 460], sun: '#ffe3c4', sunI: 2, amb: ['#dfeaff', '#a9b6d6'], ambI: 1.6, road: '#8d97a6', line: '#ffd84d', shoulder: '#eef4fb', ground: '#f7faff', ground2: '#b9cbe2', kerb: ['#3468d8', '#ffffff'], wall: ['#c9503f', '#fbf4ea'], dir: [-.6, .34, .72], sunK: 14, env: .55, floor: 'snow', look: { expo: .92, bloom: .5, rays: 1.3, lift: [.0, .012, .045], gain: [1.05, 1, .95], con: 1.08, sat: 1.1, vig: .4 } },
  neon: { sky: ['#0a0820', '#4a1f63'], fog: '#2a1545', fogD: [90, 420], sun: '#a9b4ff', sunI: 1.1, amb: ['#8a7cff', '#2c1c4d'], ambI: 2.4, road: '#50557a', line: '#48f0e0', shoulder: '#5b4a86', ground: '#1c1832', ground2: '#2a2247', kerb: ['#ff3d9a', '#2b2145'], wall: ['#48f0e0', '#231a3f'], glow: true, dir: [.5, .42, .75], sunK: 5, env: .8, floor: 'concrete', look: { expo: 1.12, bloom: .95, rays: .5, lift: [.015, .0, .045], gain: [1.03, .98, 1.05], con: 1.1, sat: 1.18, vig: .6 } },
};
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const tex = (w, h, draw, rx = false, ry = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rx) t.wrapS = T.RepeatWrapping; if (ry) t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function buildWorld(tr) {
  const th = THEMES[tr.def.theme], g = new T.Group(), rnd = rng(77 + tr.def.id * 1000), N = tr.n, anim = [];
  const bag = []; const keep = o => { bag.push(o); return o; };
  const lam = (color, extra, kind = 'concrete', rx, ry) => { const m = pbr(color, kind, extra, rx, ry); for (const k of ['map', 'normalMap', 'roughnessMap']) keep(m[k]); return keep(m); };
  const lit = (color, k, extra) => keep(glow(color, k, extra));
  const sunDir = new T.Vector3(...th.dir).normalize(), sunCol = new T.Color(th.sun);
  const front = o => { o.layers.set(1); return o; }; // nicht im Spiegelbild

  // Himmel, Licht
  const sky = new T.Mesh(keep(new T.SphereGeometry(900, 24, 12)), keep(new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { sd: { value: sunDir }, sc: { value: sunCol }, sk: { value: th.sunK }, a: { value: new T.Color(th.sky[0]) }, b: { value: new T.Color(th.sky[1]) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b,sd,sc;uniform float sk;varying vec3 p;void main(){vec3 d=normalize(p);float c=max(dot(d,sd),0.);vec3 k=mix(b,a,smoothstep(-.02,.5,d.y));k+=sc*(pow(c,1400.)*sk+pow(c,60.)*.22+pow(c,8.)*.1);gl_FragColor=vec4(k,0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })));
  sky.renderOrder = -1; g.add(sky);
  g.add(new T.HemisphereLight(th.amb[0], th.amb[1], th.ambI * (th.glow ? .45 : .95)));
  const sun = new T.DirectionalLight(th.sun, th.sunI); sun.position.copy(sunDir).multiplyScalar(200); g.add(sun);

  // Fahrbahn-Baender
  const strip = (cols, mat, vScale = 8, from = 0, to = N) => {
    const pos = [], uv = [], idx = [], W = cols.length;
    for (let q = from; q <= to; q++) { const i = q % N, c = Math.cos(tr.h[i]), s = Math.sin(tr.h[i]); cols.forEach(([d, y, u]) => { pos.push(tr.x[i] - c * d, tr.y[i] + y, tr.z[i] + s * d); uv.push(u, q * tr.step / vScale); }); }
    for (let q = 0; q < to - from; q++) for (let c = 0; c < W - 1; c++) { const a = q * W + c, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const geo = keep(new T.BufferGeometry()); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new T.Mesh(geo, mat); g.add(m); return m;
  };
  const roadTex = keep(tex(256, 256, (c, w, h) => {
    c.fillStyle = th.road; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { c.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; c.fillRect(rnd() * w, rnd() * h, 2, 3); }
    c.fillStyle = th.line; c.globalAlpha = .9; c.fillRect(9, 0, 5, h); c.fillRect(w - 14, 0, 5, h); c.fillRect(w / 2 - 3, 0, 6, h * .45);
  }, false, true));
  const two = (a, b) => keep(tex(8, 64, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h / 2); c.fillStyle = b; c.fillRect(0, h / 2, w, h / 2); }, false, true));
  const D = T.DoubleSide;
  const asp = tiled('asphalt', 4, 2); for (const k in asp) keep(asp[k]);
  const roadM = keep(new T.MeshStandardMaterial({ map: roadTex, normalMap: asp.normalMap, roughnessMap: asp.roughnessMap, roughness: 1, side: D })); if (th.glow) { reflective(roadM, { strength: .85, puddles: true, distort: .035 }); }
  front(strip([[-ROAD, 0, 0], [ROAD, 0, 1]], roadM));
  const band = c => th.glow ? lit('#ffffff', 1.7, { map: two(...c), side: D }) : keep(new T.MeshStandardMaterial({ map: two(...c), roughness: .55, side: D }));
  const kerbM = band(th.kerb);
  const shM = lam(th.shoulder, { side: D }, th.floor, 1, 2);
  const wallM = band(th.wall);
  for (const s of [-1, 1]) {
    strip([[s * ROAD, .01, 0], [s * (ROAD + .45), .1, .5], [s * (ROAD + .9), .01, 1]], kerbM, 4);
    front(strip([[s * (ROAD + .9), 0, 0], [s * WALL, -.02, 1]], shM));
    strip([[s * WALL, -4, 0], [s * WALL, .8, 0], [s * (WALL + .35), .8, 1], [s * (WALL + .35), -4, 1]], wallM, 6);
  }
  const iceM = reflective(lam('#a5e4ff', { side: D, transparent: true, opacity: .8, emissive: '#2f6f96', emissiveIntensity: .2, roughness: .25 }, 'snow', 2, 1), { strength: .9, distort: .05 });
  for (const [a, b] of tr.def.ice) front(strip([[-ROAD + .6, .03, 0], [ROAD - .6, .03, 1]], iceM, 8, Math.round(a * N), Math.round(b * N)));

  // Gelaende
  const near = (x, z) => { let q = 1e12, b = 0; for (let i = 0; i < N; i += 2) { const e = (tr.x[i] - x) ** 2 + (tr.z[i] - z) ** 2; if (e < q) { q = e; b = i; } } return [Math.sqrt(q), tr.y[b]]; };
  const noise = (x, z) => Math.sin(x * .031 + 1.3) * Math.cos(z * .027) + .5 * Math.sin(x * .071 + z * .053);
  const theme = tr.def.theme;
  const ground = (x, z) => {
    const [d, y] = near(x, z), out = smooth(WALL + 6, 80, d); let far;
    if (theme === 'beach') far = d > 45 ? 3 - smooth(45, 95, d) * 14 : 3 + noise(x, z) * 1.5;
    else if (theme === 'snow') far = 8 + noise(x, z) * 7 + smooth(50, 200, d) * 45;
    else far = -.5;
    return [y - .9 + (far - y) * out, d];
  };
  const R = 330, S = 110, guv = [], hd = new Uint16Array((S + 1) * (S + 1) * 4), HF = T.DataUtils.toHalfFloat, gp = [], gc = [], gi = [], ca = new T.Color(th.ground), cb = new T.Color(th.ground2), cc = new T.Color();
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { const x = (i / S - .5) * 2 * R, z = (j / S - .5) * 2 * R, [y, d] = ground(x, z); gp.push(x, y, z); guv.push(x / 7, z / 7); const m = theme === 'beach' ? smooth(16, 26, d) * smooth(1, 2.6, y) : theme === 'snow' ? smooth(.2, 1.4, noise(x * 2.3, z * 2.1)) * .8 : rnd() * .8; { const k = (j * (S + 1) + i) * 4; hd[k] = HF(y); hd[k + 1] = HF(smooth(WALL + 5, WALL + 9, d) * (theme === 'beach' ? smooth(.4, .8, m) : theme === 'snow' ? .55 : .8)); hd[k + 3] = HF(1); } cc.copy(ca).lerp(cb, m); gc.push(cc.r, cc.g, cc.b); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; gi.push(a, b, a + 1, a + 1, b, b + 1); }
  const gg = keep(new T.BufferGeometry()); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); gg.setAttribute('uv', new T.Float32BufferAttribute(guv, 2)); gg.setAttribute('color', new T.Float32BufferAttribute(gc, 3)); gg.setIndex(gi); gg.computeVertexNormals();
  g.add(front(new T.Mesh(gg, lam('#ffffff', { vertexColors: true }, th.floor))));
  // Prozedurales Instancing: Halme entstehen im Vertex-Shader rund um die Kamera, die CPU verschiebt nichts
  const hTex = keep(new T.DataTexture(hd, S + 1, S + 1, T.RGBAFormat, T.HalfFloatType)); hTex.minFilter = hTex.magFilter = T.LinearFilter; hTex.needsUpdate = true;
  const MAXG = 4000, blade = keep(new T.InstancedBufferGeometry()), bp = [], bi = []; for (let k = 0; k < 4; k++) { const a = k * 1.9, c = Math.cos(a), n = Math.sin(a), o = k * 3; bp.push(-c * .07 + n * .12, 0, -n * .07 + c * .12, c * .07 + n * .12, 0, n * .07 + c * .12, n * .45, 1, c * .45); bi.push(o, o + 1, o + 2); }
  blade.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); blade.setIndex(bi); const sd = new Float32Array(MAXG * 3); for (let i = 0; i < sd.length; i++) sd[i] = rnd(); blade.setAttribute('seed', new T.InstancedBufferAttribute(sd, 3)); blade.instanceCount = 0;
  const gCol = { beach: ['#3f8f35', '#a6d860', 1], snow: ['#8b7d5a', '#e8dfc0', .8], neon: ['#1c1440', '#38e8ff', 1.1] }[theme], gU = { hT: { value: hTex }, eye: { value: new T.Vector3() }, time: { value: 0 }, c0: { value: new T.Color(gCol[0]) }, c1: { value: new T.Color(gCol[1]) }, fc: { value: new T.Color(th.fog) }, size: { value: gCol[2] } };
  if (theme === 'neon') gU.c1.value.multiplyScalar(2);
  const grass = front(new T.Mesh(blade, keep(new T.ShaderMaterial({ side: T.DoubleSide, uniforms: gU, vertexShader: `attribute vec3 seed;uniform sampler2D hT;uniform vec3 eye;uniform float time,size;varying float vh,vf;
void main(){const float R=42.;vec2 c=mod(seed.xy*2.*R-eye.xz+R,2.*R)-R;vec2 w=eye.xz+c;vec4 h=texture2D(hT,(w/660.+.5)*(110./111.)+.5/111.);float d=length(c);float s=step(seed.z,h.g)*(1.-smoothstep(R*.65,R,d))*size*(.6+seed.z*1.1);
vec3 p=position*vec3(1.6,1.,1.6);float a=seed.z*40.;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;p.xz+=position.y*position.y*vec2(sin(time*1.9+w.x*.35),cos(time*1.4+w.y*.3))*.16;p*=s;vh=position.y;vf=smoothstep(R*.5,R,d);
gl_Position=projectionMatrix*viewMatrix*vec4(w.x+p.x,h.r-.12+p.y,w.y+p.z,1.);}`, fragmentShader: `uniform vec3 c0,c1,fc;varying float vh,vf;void main(){gl_FragColor=vec4(mix(mix(c0,c1,vh*vh),fc,vf*.35),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })))); grass.frustumCulled = false; g.add(grass); anim.push((t, dt, cam) => { gU.eye.value.copy(cam); gU.time.value = t; });

  // Deko: viele gleiche Teile als Instanzen
  // Je 200-m-Kachel ein eigener Stapel: was nicht im Bild ist, wird komplett uebersprungen
  const inst = (geo, mat, list) => { // list: [x,y,z,rotY,sx,sy,sz,color?]
    keep(geo); const cells = new Map(), o = new T.Object3D(), c = new T.Color();
    for (const p of list) { const k = list.length < 60 ? 0 : Math.floor(p[0] / 200) + ',' + Math.floor(p[2] / 200); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    for (const part of cells.values()) {
      const m = new T.InstancedMesh(geo, mat, part.length);
      part.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[3] || 0, 0); o.scale.set(p[4] ?? 1, p[5] ?? p[4] ?? 1, p[6] ?? p[4] ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p[7]) m.setColorAt(i, c.set(p[7])); });
      m.computeBoundingSphere(); g.add(m); keep(m);
    }
  };
  const scatter = (n, dMin, dMax, ok = () => true) => { const out = []; for (let t = 0; t < n * 30 && out.length < n; t++) { const x = (rnd() - .5) * 560, z = (rnd() - .5) * 560, [y, d] = ground(x, z); if (d > dMin && d < dMax && ok(y)) out.push([x, y, z, rnd() * 6.3, .8 + rnd() * .6]); } return out; };
  const up = (geo, y) => geo.translate(0, y, 0);

  if (theme === 'beach') {
    const sea = new T.Mesh(keep(new T.CircleGeometry(880, 40)), reflective(lam('#1ba7c9', { transparent: true, opacity: .9, emissive: '#0a5c86', emissiveIntensity: .3, normalScale: new T.Vector2(.5, .5) }, 'water', 110), { strength: .85, distort: .06, sea: true })); sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; front(sea); g.add(sea); anim.push(t => { sea.material.normalMap.offset.set(t * .02, t * .013); sea.position.y = -1.2 + Math.sin(t * .8) * .18; });
    const palms = scatter(120, WALL + 4, 60, y => y > .6);
    inst(up(new T.CylinderGeometry(.22, .42, 7, 6), 3.5), lam('#a3764a', {}, 'wood'), palms);
    const leaf = new T.BufferGeometry(), lp = [], li = []; for (let a = 0; a < 7; a++) { const r = a / 7 * 6.283, c = Math.cos(r), s = Math.sin(r), k = lp.length / 3; lp.push(0, 7, 0, c * 2 - s * .75, 7.6, s * 2 + c * .75, c * 2 + s * .75, 7.6, s * 2 - c * .75, c * 4.3, 5.7, s * 4.3); li.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } leaf.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); leaf.setIndex(li); leaf.computeVertexNormals();
    inst(leaf, lam('#3aa14c', { side: D }, 'leaf'), palms);
    const um = scatter(40, WALL + 3, 40, y => y > .3), cols = ['#ff6b4a', '#ffd23f', '#1fb5a8', '#f25f9c'];
    inst(up(new T.CylinderGeometry(.07, .07, 2.6, 5), 1.3), lam('#fff7e6'), um);
    inst(up(new T.ConeGeometry(1.9, .9, 8), 2.8), lam('#ffffff', { flatShading: true }), um.map((p, i) => [...p.slice(0, 5), p[4], p[4], cols[i % 4]]));
    const huts = scatter(16, WALL + 7, 42, y => y > 1);
    inst(up(new T.BoxGeometry(4.4, 3.4, 4), 1.7), lam('#ffffff'), huts.map((p, i) => [...p.slice(0, 4), 1, 1, 1, ['#ffd9a0', '#a8e3dc', '#ffb7a3'][i % 3]]));
    inst(up(new T.ConeGeometry(3.9, 2, 4).rotateY(Math.PI / 4), 4.4), lam('#c65f3d', { flatShading: true }, 'wood'), huts.map(p => [...p.slice(0, 4), 1]));
    const boats = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + rnd(), r = 270 + rnd() * 130; boats.push([Math.cos(a) * r, -1.4, Math.sin(a) * r, rnd() * 6, 1.8]); }
    inst(up(new T.CylinderGeometry(1.4, .8, 1.3, 6).scale(1, 1, 2.6), .5), lam('#fff7e6'), boats);
    inst(up(new T.ConeGeometry(2.2, 7, 3), 5), lam('#ff8f6b'), boats.map(p => [...p.slice(0, 4), 1, 1.8, 1.8]));
    const clouds = []; for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = 330 + rnd() * 250; for (let k = 0; k < 3; k++) clouds.push([Math.cos(a) * r + k * 22, 90 + rnd() * 70, Math.sin(a) * r + rnd() * 14, 0, 16 + rnd() * 10, 7 + rnd() * 5, 12]); }
    inst(new T.IcosahedronGeometry(1, 1), lit('#ffffff', 1.25, { fog: false }), clouds);
  } else if (theme === 'snow') {
    const trees = scatter(330, WALL + 4, 95);
    inst(up(new T.CylinderGeometry(.35, .45, 2, 5), 1), lam('#6b4a35', {}, 'wood'), trees);
    inst(up(new T.ConeGeometry(2.6, 4, 7), 3.6), lam('#2d6655', { flatShading: true }, 'leaf'), trees);
    inst(up(new T.ConeGeometry(2, 3.4, 7), 5.7), lam('#3a7a66', { flatShading: true }, 'leaf'), trees);
    inst(up(new T.ConeGeometry(1.3, 2.4, 7), 7.6), lam('#f7fbff', { flatShading: true }, 'snow'), trees);
    const huts = scatter(12, WALL + 9, 40);
    inst(up(new T.BoxGeometry(6, 3.6, 5), 1.8), lam('#8a5a3c', {}, 'wood'), huts.map(p => [...p.slice(0, 4), 1]));
    inst(up(new T.BoxGeometry(1.2, 1.2, 5.2), 2), lit('#ffd97a', 2.2), huts.map(p => [...p.slice(0, 4), 1]));
    inst(up(new T.CylinderGeometry(.1, 4.9, 2.8, 4).rotateY(Math.PI / 4), 5), lam('#f7fbff', { flatShading: true }, 'snow'), huts.map(p => [...p.slice(0, 4), 1]));
    const rocks = scatter(60, WALL + 3, 70); inst(new T.DodecahedronGeometry(1.5), lam('#7d8ba3', { flatShading: true }, 'rock'), rocks);
    const peaks = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = 370 + rnd() * 70, s = 70 + rnd() * 70; peaks.push([Math.cos(a) * r, 0, Math.sin(a) * r, rnd() * 6, s, 90 + rnd() * 90, s]); }
    inst(up(new T.ConeGeometry(1, 1, 5), .5), lam('#8fa5c9', { flatShading: true }, 'rock', 3), peaks);
    inst(up(new T.ConeGeometry(.42, .42, 5), .8), lam('#ffffff', { flatShading: true }, 'snow', 3), peaks);
    const n = 900, sp = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) sp[i] = (rnd() - .5) * 60;
    const sg = keep(new T.BufferGeometry()); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); const flakes = new T.Points(sg, keep(new T.PointsMaterial({ color: '#ffffff', size: .2, map: keep(tex(16, 16, c => { c.fillStyle = '#fff'; c.beginPath(); c.arc(8, 8, 7, 0, 7); c.fill(); })), alphaTest: .4 }))); flakes.frustumCulled = false; g.add(flakes);
    anim.push((t, dt, cam) => { for (let i = 0; i < n; i++) { const b = i * 3, wr = (v, c) => { while (v < c - 30) v += 60; while (v > c + 30) v -= 60; return v; }; sp[b] = wr(sp[b] + dt * 2, cam.x); sp[b + 1] = wr(sp[b + 1] - dt * 5, cam.y); sp[b + 2] = wr(sp[b + 2], cam.z); } sg.attributes.position.needsUpdate = true; });
  } else {
    const win = [0, 1, 2].map(k => keep(tex(64, 128, (c, w, h) => { c.fillStyle = ['#17142c', '#1d1535', '#101a30'][k]; c.fillRect(0, 0, w, h); for (let y = 4; y < h - 4; y += 9) for (let x = 5; x < w - 5; x += 9) if (rnd() > .42) { c.fillStyle = ['#ffd98a', '#7df3ea', '#ff8cc6'][rnd() > .75 ? (rnd() * 3 | 0) : k === 1 ? 1 : 0]; c.globalAlpha = .45 + rnd() * .55; c.fillRect(x, y, 5, 5); c.globalAlpha = 1; } })));
    const tow = scatter(190, WALL + 11, 190); win.forEach((m, k) => inst(up(new T.BoxGeometry(1, 1, 1), .5), lit('#ffffff', 1.7, { map: m }), tow.filter((_, i) => i % 3 === k).map(p => { const s = 9 + rnd() * 6; return [p[0], -1, p[2], (rnd() * 4 | 0) * Math.PI / 2, s, 14 + rnd() * 42, s]; })));
    const cont = scatter(130, WALL + 3, 22); inst(up(new T.BoxGeometry(2.6, 2.6, 6), 1.3), lam('#ffffff', { emissive: '#ffffff', emissiveIntensity: .06 }, 'metal'), cont.map((p, i) => [p[0], p[1], p[2], p[3], 1, 1, 1, ['#d8478c', '#2a9fb0', '#e8a13a', '#6a55d6'][i % 4]]));
    const stars = []; for (let i = 0; i < 500; i++) { const a = rnd() * 6.28, e = .15 + rnd() * 1.3; stars.push(Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800); } const sg = keep(new T.BufferGeometry()); sg.setAttribute('position', new T.Float32BufferAttribute(stars, 3)); g.add(new T.Points(sg, keep(new T.PointsMaterial({ color: '#ffffff', size: 1.8, sizeAttenuation: false, fog: false }))));
    // Leuchtboegen ueber der Strecke und Laternen
    const cols = ['#48f0e0', '#ff3d9a', '#ffd23f']; for (let k = 0; k < 9; k++) { const p = tr.at((k + .5) / 9 * tr.len), a = new T.Mesh(keep(new T.TorusGeometry(WALL + .4, .28, 6, 28, Math.PI)), lit(cols[k % 3], 2.6)); a.position.set(p.x, p.y, p.z); a.rotation.y = p.h; g.add(a); }
    const lamps = []; for (let s = 0; s < tr.len; s += 26) for (const d of [-WALL - .9, WALL + .9]) { const p = tr.at(s, d); lamps.push([p.x, p.y - .5, p.z, p.h]); }
    inst(up(new T.CylinderGeometry(.1, .14, 6, 5), 3), lam('#5d5488', {}, 'metal'), lamps); inst(up(new T.SphereGeometry(.42, 8, 6), 6.2), lit('#fff0b8', 3), lamps);
    // Volumetrische Lichtkegel unter den Laternen
    const cone = new T.ConeGeometry(3.4, 6.6, 20, 1, true).translate(0, 2.9, 0), n0 = g.children.length;
    inst(cone, keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: D, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color('#ffd9a0') } }, vertexShader: 'varying vec3 n,v;varying float y;void main(){vec4 w=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*mat3(instanceMatrix)*normal);v=normalize(-w.xyz);y=uv.y;gl_Position=projectionMatrix*w;}', fragmentShader: 'uniform vec3 c;varying vec3 n,v;varying float y;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,f*f*y*y*.34);\n#include <colorspace_fragment>\n}' })), lamps); for (const o of g.children.slice(n0)) front(o);
  }
  // Kurvenschilder aussen
  const arrow = keep(tex(128, 64, (c, w, h) => { c.fillStyle = th.kerb[0]; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 11; for (const x of [22, 58, 94]) { c.beginPath(); c.moveTo(x, 12); c.lineTo(x + 16, 32); c.lineTo(x, 52); c.stroke(); } }));
  const signs = { 1: [], '-1': [] }; let lastS = -99;
  for (let i = 0; i < N; i++) if (Math.abs(tr.k[i]) > 1 / 38 && i - lastS > 6) { lastS = i; const left = tr.k[i] > 0 ? 1 : -1; const p = tr.at(i * tr.step, left * (WALL + 1)); signs[left].push([p.x, p.y + 1.75, p.z, p.h + Math.PI + left * .5]); }
  for (const k of ['1', '-1']) { const geo = new T.PlaneGeometry(3.4, 1.7); if (k === '1') { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); } inst(geo, keep(new T.MeshBasicMaterial({ map: arrow, side: D })), signs[k]); }

  // Start/Ziel
  const st = tr.at(0), arch = new T.Group(); arch.position.set(st.x, st.y, st.z); arch.rotation.y = st.h;
  const check = (nx, ny) => keep(tex(nx * 16, ny * 16, c => { for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { c.fillStyle = (x + y) % 2 ? '#15141c' : '#ffffff'; c.fillRect(x * 16, y * 16, 16, 16); } }));
  const line = new T.Mesh(keep(new T.PlaneGeometry(ROAD * 2, 2.4)), keep(new T.MeshStandardMaterial({ map: check(16, 3), roughness: .7 }))); line.rotation.x = -Math.PI / 2; line.position.y = .04; arch.add(line);
  for (const s of [-1, 1]) { const p = new T.Mesh(keep(new T.CylinderGeometry(.4, .5, 9, 8)), lam(th.wall[0], {}, 'metal')); p.position.set(s * (WALL + .8), 3.6, 0); arch.add(p); }
  const ban = keep(tex(1024, 128, (c, w, h) => { c.fillStyle = '#1b1a26'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { c.fillStyle = (x / 32) % 2 ? '#fff' : '#1b1a26'; c.fillRect(x, 0, 32, 14); c.fillRect(x + 32, h - 14, 32, 14); } c.fillStyle = '#ffd23f'; c.font = '900 72px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KURVENKRACHER', w / 2, h / 2 + 4); }));
  const bm = keep(new T.MeshBasicMaterial({ map: ban })); for (const r of [0, Math.PI]) { const b = new T.Mesh(keep(new T.PlaneGeometry((WALL + 1) * 2, 3.2)), bm); b.position.set(0, 7, r ? -.05 : .05); b.rotation.y = r; arch.add(b); }
  g.add(arch);

  // Turbo-Streifen
  const padT = keep(tex(64, 64, (c, w, h) => { c.fillStyle = '#ff9d1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff6b0'; c.lineWidth = 10; for (const y of [0, 32, 64]) { c.beginPath(); c.moveTo(6, y + 20); c.lineTo(32, y); c.lineTo(58, y + 20); c.stroke(); } }, false, true));
  const padM = lit('#ffffff', 1.9, { map: padT, side: D }); anim.push(t => { padT.offset.y = -(t * 1.6 % 1); });
  for (const p of tr.pads) { const q = tr.at(p.s, p.d), nx = tr.at(p.s + 3), pv = tr.at(p.s - 3), m = new T.Mesh(keep(new T.PlaneGeometry(4.6, 6)), padM), o = new T.Group(); m.rotation.set(-Math.PI / 2, 0, Math.PI); o.rotation.order = 'YXZ'; o.position.set(q.x, q.y + .07, q.z); o.rotation.y = q.h; o.rotation.x = -Math.atan2(nx.y - pv.y, 6); o.add(m); g.add(o); }

  // Kristalle mit Items
  const cg = keep(new T.OctahedronGeometry(.85)), cm = keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: .08, metalness: .1, emissive: '#7a3cff', emissiveIntensity: 1.5, transparent: true, opacity: .9, flatShading: true })), ig = keep(new T.IcosahedronGeometry(.32)), im = lit('#ffe66b', 2.4);
  const crystals = tr.crystals.map((c, i) => { const o = new T.Group(); o.add(new T.Mesh(cg, cm), new T.Mesh(ig, im)); o.position.set(c.x, c.y + 1.3, c.z); g.add(o); anim.push(t => { o.rotation.y = t * 1.6 + i; o.position.y = c.y + 1.3 + Math.sin(t * 2.5 + i) * .15; const s = o.userData.off ? 0 : 1; o.scale.setScalar(o.scale.x + (s - o.scale.x) * .2 || .001); }); return o; });

  return {
    group: g, theme: th, look: th.look, sunDir, sunCol, crystals, sky, setGrass(n) { blade.instanceCount = Math.min(MAXG, n); grass.visible = n > 0; },
    plane: y => theme === 'beach' ? -1.2 : y,
    update(t, dt, cam) { sky.position.set(cam.x, 0, cam.z); for (const f of anim) f(t, dt, cam); },
    dispose() { for (const o of bag) o.dispose?.(); },
  };
}
