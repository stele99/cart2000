import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const [url, out] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [n, w, h] of [['quer', 844, 390], ['hoch', 390, 844]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', e => console.log('FEHLER', e.message));
  await p.goto(url + '/?auto&debug'); await p.waitForFunction(() => window.KK); await p.fill('#name', 'Anna'); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${n}-home.png` }); await p.tap('#create'); await p.waitForSelector('#lobby:not([hidden])'); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${n}-lobby.png` });
  for (let t = 0; t < (n === 'quer' ? 3 : 1); t++) { await p.locator('#laps button').first().tap(); await p.locator('#tracks button').nth(t).tap(); await p.tap('#start'); await p.waitForFunction(() => KK.race?.count === 0, null, { timeout: 40000 }); for (let i = 0; i < 3; i++) { await p.waitForTimeout(i ? 6000 : 1200); await p.screenshot({ path: `${out}/${n}-t${t}-${i}.png` }); } await p.waitForSelector('#results:not([hidden])', { timeout: 120000 }); await p.screenshot({ path: `${out}/${n}-res.png` }); await p.tap('#next'); await p.waitForSelector('#lobby:not([hidden])'); }
}
await b.close();
