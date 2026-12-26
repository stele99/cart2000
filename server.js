// Kurvenkracher – Spielserver. Start: node server.js [port]
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { configure, connect, run } from './shared/room.js';

const PORT = +(process.argv[2] || process.env.PORT || 3000);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const lanUrls = () => Object.values(os.networkInterfaces()).flat()
  .filter(a => a && a.family === 'IPv4' && !a.internal)
  .map(a => a.address).sort((a, b) => score(a) - score(b)).map(a => `http://${a}:${PORT}`);
const score = a => a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3;

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    if (p === '/js/mode.js') { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-cache' }); return res.end('export const SERVER = true;'); }
    const base = p.startsWith('/shared/') ? ROOT : path.join(ROOT, 'public');
    const f = path.normalize(path.join(base, p));
    if (!f.startsWith(base + path.sep)) throw 0;
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Nicht gefunden'); }
});

configure({ urls: lanUrls });
run();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('error', () => {});
const socks = new Set();
wss.on('connection', ws => {
  ws._socket?.setNoDelay(true);
  const link = connect(m => { if (ws.readyState === 1) ws.send(m); });
  ws.alive = true; socks.add(ws);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { socks.delete(ws); link.close(); });
  ws.on('message', raw => { ws.alive = true; link.receive(raw); });
});
setInterval(() => { for (const ws of socks) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 5000);

server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} ist schon belegt. Anderen nehmen, z. B.: node server.js 3001` : e); process.exit(1); });
server.listen(PORT, '0.0.0.0', () => {
  const u = lanUrls();
  console.log('\n  KURVENKRACHER laeuft!\n\n  An diesem Rechner:   http://localhost:' + PORT);
  console.log(u.length ? '  Am Handy (WLAN):     ' + u.join('\n                       ') : '  Keine WLAN-/LAN-Adresse gefunden.');
  console.log('\n  Dieses Fenster offen lassen. Beenden mit Strg+C.\n');
});
