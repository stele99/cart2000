// Erzeugt die App-Symbole (braucht Playwright): node tools/icons.mjs
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const svg = k => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%"><rect width="100" height="100" fill="#ff7a1a"/><path d="M0 100V78L100 52v48z" fill="#1b1a26"/><path d="M0 78 100 52v6L0 84z" fill="#fff8ec"/><g transform="translate(50 52) scale(${k}) translate(-50 -52)"><path d="M50 27V17" stroke="#1b1a26" stroke-width="4"/><circle cx="50" cy="15" r="6" fill="#ffd23f"/><circle cx="50" cy="54" r="29" fill="#fff8ec"/><rect x="27" y="41" width="46" height="25" rx="12.5" fill="#1b1a26"/><circle cx="40" cy="53" r="5" fill="#48f0e0"/><circle cx="60" cy="53" r="5" fill="#48f0e0"/></g></svg>`;
const b = await chromium.launch(), p = await b.newPage();
for (const [n, s, k] of [['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['maskable-512', 512, .8]]) { await p.setViewportSize({ width: s, height: s }); await p.setContent(`<body style="margin:0">${svg(k)}`); await p.screenshot({ path: `public/icons/${n}.png` }); }
await b.close();
