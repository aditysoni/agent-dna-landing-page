// `npm run dev`: builds the site, serves it the way Vercel does, and rebuilds when a file changes. The blog looks as it
// will live; drafts are listed apart, at /media/blog/drafts.
// It builds into a temporary folder, so it never clashes with `npm run build` or a second dev server.
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { build } from './build.js';
import { POST as healthCheck } from '../api/health-check.js';
import { POST as healthReport } from '../api/health-report.js';

const ROOT = resolve(import.meta.dirname, '..'), TMP = mkdtempSync(join(tmpdir(), 'agentdna-')), OUT = join(TMP, 'site'), PORT = process.env.PORT || 3000;
const API = { '/api/health-check': healthCheck, '/api/health-report': healthReport }; // the serverless functions in api/
try { process.loadEnvFile(join(ROOT, '.env.local')); } catch { /* no .env.local: reports aren't emailed */ }
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain', '.md': 'text/markdown' };

build({ drafts: true, out: OUT });
process.on('exit', () => rmSync(TMP, { recursive: true, force: true }));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit());
let timer;
watch(ROOT, { recursive: true }, (_, file) => {
  if (!file || /^(dist|node_modules|\.git|scripts)(\/|\\|$)/.test(file)) return;
  clearTimeout(timer);
  timer = setTimeout(() => { try { build({ drafts: true, out: OUT }); } catch (e) { console.error(e.message); } }, 150);
});

const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
createServer(async (req, res) => {
  if (Object.hasOwn(API, req.url)) {
    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    const r = await API[req.url](new Request(`http://localhost${req.url}`, { method: 'POST', headers: { 'Content-Type': req.headers['content-type'] || '', Origin: req.headers.origin || '', Host: req.headers.host || '' }, body: req, duplex: 'half' }));
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
    return;
  }
  // the redirects in vercel.json
  const to = req.url.replace(/^\/media\/?$/, '/media/blog').replace(/^\/blog(?=\/|$)/, '/media/blog');
  if (to !== req.url) { res.writeHead(307, { Location: to }).end(); return; }
  // cleanUrls in vercel.json: /about serves about.html, and /about.html goes to /about
  const clean = req.url.replace(/^([^?]*?)(?:\/index)?\.html(?=\?|$)/, (_, p) => p || '/');
  if (clean !== req.url) { res.writeHead(308, { Location: clean }).end(); return; }
  let path;
  try { path = join(OUT, decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); } catch { res.writeHead(400).end(); return; }
  const file = path === OUT || path.startsWith(OUT + sep) ? [path, `${path}.html`, join(path, 'index.html')].find(isFile) : null;
  const send = file || join(OUT, '404.html');
  try {
    const body = readFileSync(send);
    res.writeHead(file ? 200 : 404, { 'Content-Type': `${TYPES[extname(send)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(503).end('Rebuilding, reload in a moment.'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/media/blog\nhttp://localhost:${PORT}/media/blog/drafts (with drafts)`));
