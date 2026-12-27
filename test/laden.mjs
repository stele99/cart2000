// Ladebalken: Oeffnen mit langsamer Leitung, Ladefehler, Beitritt mit Abbrechen, Warten vor dem Start. node test/laden.mjs <url/> <peerport> [bildordner]
import { createRequire } from 'node:module'; import assert from 'node:assert'; const { chromium } = createRequire('/')('playwright');
const [url, port, dir] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
const page = async (w = 390, h = 700) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }); await c.addInitScript(port => { window.KK_NODRAW = true; window.KK_PEER = { host: location.hostname, port, path: '/', secure: false, config: { iceServers: [] } }; }, +port); const p = await c.newPage(); p.setDefaultTimeout(25000); p.on('pageerror', e => errs.push(e.message)); return p; };
const shot = (p, n) => dir && p.screenshot({ path: `${dir}/ld-${n}.png` }), on = '#load:not(.off)', off = '#load.off', txt = p => p.textContent('#loadt'), pct = p => p.evaluate(() => parseInt(document.querySelector('#loadp').textContent)), lob = '#lobby:not([hidden])';
await Promise.all([(async () => {
  const p = await page(), cdp = await p.context().newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 300000, uploadThroughput: 100000 });
  await p.goto(url + '?auto&debug', { waitUntil: 'commit' }); await p.waitForSelector(on); const v = []; for (let i = 0; i < 60 && !(await p.$(off)); i++) { v.push(await pct(p)); if (v.at(-1) > 35 && !v.shot) { v.shot = 1; await shot(p, 'start'); } await p.waitForTimeout(120); }
  await p.waitForSelector(off, { state: 'attached' }); assert.ok(new Set(v).size > 5 && v.every((x, i) => !i || x >= v[i - 1]), 'Fortschritt ' + v); console.log('OK Oeffnen', [...new Set(v)].join(' ')); await p.close();
})(), (async () => {
  const p = await page(); await p.route('**/js/main.js', r => r.abort()); await p.goto(url); await p.waitForSelector('#loadx:not([hidden])'); assert.match(await txt(p), /nicht geklappt/); console.log('OK Ladefehler mit Knopf'); await p.close();
})()]);
const A = await page(), B = await page(667, 320); await A.goto(url + '?auto&debug'); await A.tap('#create'); await A.waitForSelector(lob); const code = await A.textContent('#lcode');
// Beitritt: Verbindung kuenstlich aufhalten, abbrechen, dann richtig beitreten
await B.goto(url + '?auto&debug'); await B.waitForSelector(off, { state: 'attached' }); await B.evaluate(() => { const f = RTCPeerConnection.prototype.addIceCandidate; window.real = f; RTCPeerConnection.prototype.addIceCandidate = async () => {}; const s = RTCPeerConnection.prototype.setRemoteDescription; RTCPeerConnection.prototype.setRemoteDescription = function (d) { return s.call(this, { type: d.type, sdp: d.sdp.replace(/a=candidate.*\r\n/g, '') }); }; window.realS = s; });
await A.evaluate(() => { RTCPeerConnection.prototype.addIceCandidate = async () => {}; });
await B.fill('#code', code); await B.tap('#joinform button'); await B.waitForFunction(() => /Raum gefunden/.test(document.querySelector('#loadt').textContent)); await B.waitForTimeout(900); await shot(B, 'beitritt'); await B.waitForFunction(() => /Weg durch das Netz/.test(document.querySelector('#loadt').textContent)); await B.tap('#loadx'); await B.waitForSelector(off, { state: 'attached' }); await B.waitForSelector('#home:not([hidden])'); console.log('OK Beitritt: Schritte und Abbrechen');
await A.reload(); await A.waitForSelector(off, { state: 'attached' }); await A.tap('#create'); await A.waitForSelector(lob); const code2 = await A.textContent('#lcode');
await B.goto(url + '?auto&debug&raum=' + code2); await B.waitForSelector(lob); await B.waitForSelector(off, { state: 'attached' }); await A.waitForFunction(() => KK.room.players.length === 2);
// B meldet sich erst spaeter bereit
await B.evaluate(() => { const s = RTCDataChannel.prototype.send; RTCDataChannel.prototype.send = function (d) { if (d === '{"t":"loaded"}') setTimeout(() => s.call(this, d), 2500); else s.call(this, d); }; });
await A.locator('#tracks button').nth(4).tap(); await A.waitForFunction(() => KK.room.track === 4); await A.tap('#start'); await A.waitForFunction(() => /1 von 2 bereit/.test(document.querySelector('#loadt').textContent)); await shot(A, 'warten');
for (const p of [A, B]) { await p.waitForFunction(() => KK.race?.startAt < Infinity); await p.waitForSelector(off, { state: 'attached' }); } await B.waitForFunction(() => KK.race.count === 0 && KK.race.me.v > 10); console.log('OK Warten auf Mitspieler, dann Start');
assert.deepEqual(errs, []); await b.close(); process.exit(0);
