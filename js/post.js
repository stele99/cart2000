// Grafik-Pipeline: Spiegelbild -> HDR-Bild -> Bloom -> Lichtstrahlen -> Farbkorrektur
import * as T from '../vendor/three.js';
import { mirror } from './pbr.js';
export const TIERS = [ // niedrig, mittel, hoch
  { name: 'Niedrig', ratio: 1.25, post: false, refl: 0, grass: 0, msaa: 0, mips: 0, shaft: 0 },
  { name: 'Mittel', ratio: 1.25, post: true, refl: .33, grass: 1400, msaa: 2, mips: 4, shaft: 16 },
  { name: 'Hoch', ratio: 1.75, post: true, refl: .5, grass: 4000, msaa: 4, mips: 5, shaft: 32 },
];
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, uniforms, extra) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const V = v => ({ value: v });
export class Pipeline {
  constructor(renderer) {
    this.r = renderer; this.ok = !!(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')); this.tier = 0; this.frame = 0; this.mips = [];
    renderer.toneMapping = T.NeutralToneMapping;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new T.Mesh(g); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tap = 'vec3 s(vec2 o){return min(texture2D(t,u+o*px).rgb,vec3(20.));}';
    this.bright = pass(`uniform sampler2D t;uniform vec2 px;${tap}void main(){vec3 c=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.95,1.7,l),1.);}`, { t: V(null), px: V(new T.Vector2()) });
    this.down = pass(`uniform sampler2D t;uniform vec2 px;${tap}void main(){gl_FragColor=vec4((s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.2+s(vec2(0))*.2,1.);}`, { t: V(null), px: V(new T.Vector2()) });
    this.up = pass(`uniform sampler2D t;uniform vec2 px;${tap}void main(){gl_FragColor=vec4((s(vec2(0))*4.+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*2.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))/16.,1.);}`, { t: V(null), px: V(new T.Vector2()) }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    // Volumetrische Strahlen: Himmel hat Alpha 0, alles andere verdeckt die Sonne
    this.rays = pass(`uniform sampler2D t;uniform vec2 sun;uniform float asp,amt;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=(sun-u)/float(STEPS)*.92,p=u+d*h(gl_FragCoord.xy);float a=0.,w=1.;for(int i=0;i<STEPS;i++){vec2 q=(p-sun)*vec2(asp,1.);float in_=step(0.,p.x)*step(p.x,1.)*step(0.,p.y)*step(p.y,1.);a+=(1.-clamp(texture2D(t,p).a,0.,1.))*in_*w*exp(-dot(q,q)*9.);w*=.965;p+=d;}
vec2 q=(u-sun)*vec2(asp,1.);gl_FragColor=vec4(vec3(a/float(STEPS)*amt*exp(-dot(q,q)*.9)),1.);}`, { t: V(null), sun: V(new T.Vector2()), asp: V(1), amt: V(0) }, { defines: { STEPS: 16 } });
    // Farbkorrektur je Strecke: Belichtung, Schatten-/Lichtton, Kontrast, Saettigung, Vignette
    this.final = pass(`uniform sampler2D t,tb,tr;uniform vec3 sunC,lift,gain;uniform float bloom,expo,con,sat,vig,time;
vec3 neutral(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){vec3 c=texture2D(t,u).rgb+texture2D(tb,u).rgb*bloom+texture2D(tr,u).rgb*sunC;c=neutral(c*expo);
c=mix(c*12.92,1.055*pow(max(c,0.),vec3(.41667))-.055,step(.0031308,c));
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=(c-.5)*con+.5;c=c*gain+lift*(1.-l)*(1.-l);
vec2 q=u-.5;c*=1.-vig*dot(q,q)*1.6;c+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}`,
      { t: V(null), tb: V(null), tr: V(null), sunC: V(new T.Color()), lift: V(new T.Vector3()), gain: V(new T.Vector3(1, 1, 1)), bloom: V(.5), expo: V(1), con: V(1), sat: V(1), vig: V(.4), time: V(0) });
    this.vc = new T.PerspectiveCamera(); this.v = new T.Vector3(); this.black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  get cfg() { return TIERS[this.tier]; }
  setSize(w, h, ratio, tier) {
    this.tier = this.ok ? tier : 0; const c = this.cfg; for (const x of [this.main, this.refl, this.ray, ...this.mips]) x?.dispose(); this.main = this.refl = this.ray = null; this.mips = [];
    this.r.setPixelRatio(ratio); this.r.setSize(w, h, false); mirror.reflOn.value = 0; mirror.tRefl.value = this.black; if (!c.post) return;
    const W = Math.max(2, w * ratio | 0), H = Math.max(2, h * ratio | 0), rt = (a, b, o) => new T.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt(W, H, { depthBuffer: true, samples: c.msaa }); this.refl = rt(W * c.refl, H * c.refl, { depthBuffer: true }); this.ray = rt(W / 4, H / 4);
    for (let i = 0; i < c.mips; i++) this.mips.push(rt(W / 2 ** (i + 1), H / 2 ** (i + 1)));
    this.rays.defines.STEPS = c.shaft; this.rays.needsUpdate = true;
  }
  draw(mat, target, clear = true) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.autoClear = clear; this.r.render(this.qs, this.qc); this.r.autoClear = true; }
  reflect(scene, cam, y) { // Kamera an der Ebene y spiegeln, darunter abschneiden
    const v = this.vc; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, p = cam.position, f = new T.Vector3(-e[8], e[9], -e[10]);
    v.position.set(p.x, 2 * y - p.y, p.z); v.up.set(e[4], -e[5], e[6]); v.lookAt(f.add(v.position)); v.near = cam.near; v.far = cam.far; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    mirror.reflMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = new T.Plane(new T.Vector3(0, 1, 0), -y + .02).applyMatrix4(v.matrixWorldInverse), c = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = v.projectionMatrix.elements;
    const q = new T.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    mirror.reflOn.value = 0; mirror.tRefl.value = this.black; this.r.setRenderTarget(this.refl); this.r.render(scene, v); mirror.tRefl.value = this.refl.texture; mirror.reflY.value = y; mirror.reflOn.value = 1;
  }
  render(scene, cam, world, planeY, t) {
    const r = this.r, c = this.cfg, L = world.look; if (!c.post) { r.toneMappingExposure = L.expo; r.setRenderTarget(null); r.render(scene, cam); return; }
    if (this.tier === 2 || this.frame++ % 2 === 0 || !mirror.reflOn.value) this.reflect(scene, cam, planeY);
    r.setRenderTarget(this.main); r.render(scene, cam);
    let src = this.main; this.mips.forEach((m, i) => { const p = i ? this.down : this.bright; p.uniforms.t.value = src.texture; p.uniforms.px.value.set(1 / src.width, 1 / src.height); this.draw(p, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height); this.draw(this.up, this.mips[i - 1], false); }
    const s = this.v.copy(world.sunDir).multiplyScalar(500).add(cam.position).applyMatrix4(cam.matrixWorldInverse), front = s.z < -1; s.applyMatrix4(cam.projectionMatrix); const off = Math.max(Math.abs(s.x), Math.abs(s.y)), amt = front ? L.rays * Math.max(0, 1 - Math.max(0, off - 1) / .8) : 0;
    if (amt > .01) { const y = this.rays.uniforms; y.t.value = this.main.texture; y.sun.value.set(s.x * .5 + .5, s.y * .5 + .5); y.asp.value = cam.aspect; y.amt.value = amt; this.draw(this.rays, this.ray); }
    const f = this.final.uniforms; f.t.value = this.main.texture; f.tb.value = this.mips[0].texture; f.tr.value = amt > .01 ? this.ray.texture : this.black; f.sunC.value.copy(world.sunCol); f.lift.value.fromArray(L.lift); f.gain.value.fromArray(L.gain); f.bloom.value = L.bloom / this.mips.length; f.expo.value = L.expo; f.con.value = L.con; f.sat.value = L.sat; f.vig.value = L.vig; f.time.value = t % 10; this.draw(this.final, null);
  }
}
