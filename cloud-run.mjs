import http from 'node:http';
import {readFile} from 'node:fs/promises';
const assets = new Map([
  ['/', ['pilot.html','text/html; charset=utf-8']],
  ['/index.html', ['pilot.html','text/html; charset=utf-8']],
  ['/pilot.html', ['pilot.html','text/html; charset=utf-8']],
  ['/firebase-public.js', ['firebase-public.js','text/javascript; charset=utf-8']],
  ['/src/style.css', ['src/style.css','text/css; charset=utf-8']],
  ['/public/mark.svg', ['public/mark.svg','image/svg+xml']]
]);
const port = Number(process.env.PORT || 8080);
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  res.setHeader('Cache-Control','no-store');
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405, {Allow:'GET, HEAD'}); res.end(); return; }
  if (pathname === '/healthz') {res.writeHead(200, {'Content-Type':'text/plain'}); res.end(req.method === 'HEAD' ? undefined : 'ok'); return;}
  const asset = assets.get(pathname);
  if (!asset) {res.writeHead(404);res.end();return;}
  try {
    const body = await readFile(new URL(asset[0],import.meta.url));
    res.writeHead(200,{'Content-Type':asset[1],'Content-Length':body.length});
    res.end(req.method==='HEAD'?undefined:body);
  } catch {res.writeHead(500);res.end('Application asset unavailable');}
});
server.listen(port,'0.0.0.0',()=>console.log('Human API listening on port '+port));
