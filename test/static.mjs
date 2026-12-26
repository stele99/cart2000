// Kleiner Dateiserver wie GitHub Pages: node test/static.mjs <ordner> <port> (Unterpfad /cart2000/)
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path';
const [dir, port] = process.argv.slice(2), M = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer(async (q, r) => { let p = new URL(q.url, 'http://x').pathname; if (!p.startsWith('/cart2000/')) { r.writeHead(404); return r.end(); } p = p.slice(9); if (p === '/') p = '/index.html'; try { const b = await readFile(path.join(dir, path.normalize(p))); r.writeHead(200, { 'content-type': M[path.extname(p)] || 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(+port);
