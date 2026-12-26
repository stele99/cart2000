// 4 Browser-"Handys" fahren ueber die LAN-Adresse gegeneinander. Aufruf: node test/e2e.mjs <url> <strecke 0-2>
// Zeichnen ist hier aus (vier Software-Grafiken gleichzeitig bremsen alles); die Grafik prueft look.mjs.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const [url, tr] = process.argv.slice(2), b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [], pages = [];
for (let i = 0; i < 4; i++) { const c = await b.newContext({ viewport: i === 3 ? { width: 200, height: 360 } : { width: 360, height: 180 }, hasTouch: true, isMobile: true }); if (process.env.PEER_PORT) await c.addInitScript(port => { window.KK_PEER = { host: location.hostname, port, path: '/', secure: false, config: { iceServers: [] } }; }, +process.env.PEER_PORT); await c.addInitScript(() => { window.KK_NODRAW = true; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(i + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(i + ': ' + m.text()); }); pages.push(p); }
const [A] = pages; await A.goto(`${url}/?auto&debug${process.env.STUFE ? "&q=" + process.env.STUFE : ""}`); await A.waitForFunction(() => window.KK); await A.fill('#name', 'Anna'); await A.tap('#create'); await A.waitForSelector('#lobby:not([hidden])');
const code = await A.textContent('#lcode');
for (let i = 1; i < 4; i++) { const p = pages[i]; await p.goto(`${url}/?auto&debug${process.env.STUFE ? "&q=" + process.env.STUFE : ""}&raum=${code}`); await p.waitForSelector('#lobby:not([hidden])'); }
await A.waitForFunction(() => KK.room.players.length === 4);
let ok = true;
for (const t of [+tr]) {
  await A.locator('#tracks button').nth(t).tap(); await A.waitForFunction(t => KK.room.track === t, t);
  await A.locator('#laps button').first().tap(); await A.waitForFunction(() => KK.room.laps === 1); await A.tap('#start');
  await Promise.all(pages.map(p => p.waitForFunction(() => KK.race && KK.race.count === 0, null, { timeout: 40000 })));
  const drift = []; for (let s = 0; s < 4; s++) { await A.waitForTimeout(2500); // Sehen alle dasselbe?
    const st = await Promise.all(pages.map(p => p.evaluate(() => { if (!KK.race?.snaps.length) return null; const q = KK.race.snaps.at(-1); return { T: q.T, k: q.k.map(a => [a[0], a[6], a[7]]), me: [KK.race.me.x, KK.race.me.z], snd: KK.snd.state() }; })));
    if (st.every(Boolean)) drift.push(Math.max(...st.map(x => x.T)) - Math.min(...st.map(x => x.T))); if (s === 0) console.log('Ton:', st.map(x => x?.snd).join()); }
  await Promise.all(pages.map(p => p.waitForSelector('#results:not([hidden])', { timeout: 150000 })));
  const res = await Promise.all(pages.map(p => p.locator('#rlist .n').allTextContents())), same = res.every(r => r.join() === res[0].join()); ok &&= same;
  console.log('Strecke', t + 1, (await A.locator('#rlist li').allTextContents()).join(' | '), 'gleich auf allen:', same, 'Snapshot-Versatz ms:', drift.map(Math.round).join());
  await A.tap('#next'); await Promise.all(pages.map(p => p.waitForSelector('#lobby:not([hidden])')));
}
console.log('Fehler:', errs); await b.close(); process.exit(ok && !errs.length ? 0 : 1);
