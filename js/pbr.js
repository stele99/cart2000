// Prozedurale PBR-Texturen (Farbe, Normalen, Rauheit) und Material-Helfer. Keine Bilddateien.
import * as T from '../vendor/three.js';
const N = 256;
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// Kachelbares Rauschen mit f Zellen pro Kachel
const noise = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const h = (p, q) => hash((p % f + f) % f, (q % f + f) % f, s); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
const fbm = (u, v, f, s, o = 4) => { let r = 0, a = .5; for (let k = 0; k < o; k++) { r += a * noise(u, v, f, s + k); f *= 2; a *= .5; } return r; };
const TAU = Math.PI * 2;
// Rueckgabe [Hoehe 0..1, Helligkeit, Rauheit]
const KINDS = {
  asphalt: [1.6, (u, v) => { const g = noise(u, v, 96, 1), l = fbm(u, v, 6, 9); return [g * .8 + l * .2, .80 + g * .24 + (l - .5) * .22, .78 + g * .2]; }],
  sand: [1.8, (u, v) => { const w = fbm(u, v, 4, 3), r = .5 + .5 * Math.sin(TAU * (v * 9 + w * 2.2)), g = noise(u, v, 110, 5); return [r * .55 + g * .25 + w * .2, .84 + r * .1 + g * .12, .92]; }],
  snow: [1.3, (u, v) => { const w = fbm(u, v, 5, 11), g = noise(u, v, 120, 13); return [w * .85 + g * .15, .93 + w * .1, g > .93 ? .15 : .72]; }],
  concrete: [1.2, (u, v) => { const w = fbm(u, v, 8, 21), g = noise(u, v, 80, 22), j = Math.min(u, v, 1 - u, 1 - v) < .012 ? 0 : 1; return [j * .7 + g * .2 + w * .1, (.8 + w * .3) * (j ? 1 : .6), .8 + g * .15]; }],
  rock: [3.2, (u, v) => { const w = fbm(u, v, 5, 31, 5), c = Math.abs(w - .47) < .018 ? 0 : 1; return [w * .8 + c * .2, .62 + w * .7, .9]; }],
  wood: [2, (u, v) => { const p = Math.floor(v * 6), f = v * 6 - p, e = f < .06 ? 0 : 1, g = fbm(u * 1, v, 4, 40 + p), r = noise(u, v, 128, 44); return [e * .8 + r * .2 * g, (.72 + hash(p, 0, 7) * .25 + (noise(v, u, 64, 45) - .5) * .22) * (e ? 1 : .4), .75]; }],
  metal: [.7, (u, v) => { const r = .5 + .5 * Math.sin(TAU * u * 12), g = noise(u, v, 40, 51); return [r, .88 + g * .16, .38 + g * .3]; }],
  leaf: [1.4, (u, v) => { const g = fbm(u, v, 16, 61); return [g, .72 + g * .55, .8]; }],
  water: [2.2, (u, v) => { const a = fbm(u, v, 5, 71), b = fbm(v, u, 7, 75); return [(a + b) / 2, 1, .12]; }],
  paint: [.35, (u, v) => { const g = noise(u, v, 90, 81); return [g, 1, .3 + g * .06]; }],
};
const cache = {};
const canvasTex = (data, srgb) => { const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(new ImageData(data, N, N), 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
export function maps(kind) {
  if (cache[kind]) return cache[kind];
  const [str, f] = KINDS[kind], H = new Float32Array(N * N), al = new Uint8ClampedArray(N * N * 4), ro = new Uint8ClampedArray(N * N * 4), no = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, [h, a, r] = f(x / N, y / N), k = i * 4; H[i] = h; al[k] = al[k + 1] = al[k + 2] = a * 235; ro[k] = 255; ro[k + 1] = r * 255; ro[k + 2] = 255; al[k + 3] = ro[k + 3] = 255; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a, b) => H[((b + N) % N) * N + (a + N) % N], dx = (g(x - 1, y) - g(x + 1, y)) * str, dy = (g(x, y + 1) - g(x, y - 1)) * str, l = 1 / Math.hypot(dx, dy, 1), k = (y * N + x) * 4; no[k] = (dx * l * .5 + .5) * 255; no[k + 1] = (dy * l * .5 + .5) * 255; no[k + 2] = (l * .5 + .5) * 255; no[k + 3] = 255; }
  return cache[kind] = { map: canvasTex(al, true), normalMap: canvasTex(no), roughnessMap: canvasTex(ro) };
}
// Wiederholte Kopie; das Bild selbst liegt nur einmal im Grafikspeicher
export const tiled = (kind, rx = 1, ry = rx) => { const o = {}; for (const [k, t] of Object.entries(maps(kind))) { o[k] = t.clone(); o[k].repeat.set(rx, ry); } return o; };
export const pbr = (color, kind, extra = {}, rx = 1, ry = rx) => new T.MeshStandardMaterial({ color, roughness: 1, metalness: kind === 'metal' ? .55 : 0, ...tiled(kind, rx, ry), ...extra });
export const glow = (color, k = 2, extra) => { const m = new T.MeshBasicMaterial({ color, ...extra }); m.color.multiplyScalar(k); return m; };

// Planare Spiegelung in ein Standardmaterial einbauen
export const mirror = { tRefl: { value: null }, reflMat: { value: new T.Matrix4() }, reflY: { value: 0 }, reflOn: { value: 0 } };
export function reflective(mat, { strength = .6, puddles = false, distort = .03, sea = false }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, mirror);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform sampler2D tRefl; uniform mat4 reflMat; uniform float reflY,reflOn;
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float wetness(){return ${puddles ? 'smoothstep(.42,.62,n2(vWP.xz*.16)*.7+n2(vWP.xz*.5)*.3)' : '1.'};}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat wet=wetness();${puddles ? 'roughnessFactor=mix(roughnessFactor*.75,.08,wet);diffuseColor.rgb*=mix(1.,.55,wet);' : ''}`)
      .replace('#include <opaque_fragment>', `if(reflOn>.5){vec4 rc=reflMat*vec4(vWP,1.);if(rc.w>0.){
vec3 wn=inverseTransformDirection(normal,viewMatrix);vec2 uv=rc.xy/rc.w+wn.xz*${distort.toFixed(3)}*${puddles ? '(1.6-wet)' : '1.'};
vec3 rf=texture2D(tRefl,uv).rgb*.4+texture2D(tRefl,uv+vec2(0.,.007)).rgb*.3+texture2D(tRefl,uv-vec2(0.,.007)).rgb*.3;
float cosv=clamp(dot(normalize(vViewPosition),normal),0.,1.),fr=mix(${sea ? '.12' : '.3'},1.,pow(1.-cosv,${sea ? '4.' : '2.5'}));
vec2 e=smoothstep(vec2(0.),vec2(.04),uv)*smoothstep(vec2(0.),vec2(.04),1.-uv);
float k=${strength.toFixed(2)}*fr*(.25+.75*wet)*e.x*e.y*(1.-smoothstep(.5,2.2,abs(vWP.y-reflY)));
outgoingLight=mix(outgoingLight,min(rf,vec3(4.)),clamp(k,0.,1.));}}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `refl${strength}${puddles}${distort}${sea}`; return mat;
}
