// Local preview that behaves like Vercel: clean URLs, /blog/<slug>, and the real API
// functions backed by a local test store (.editor-dev). Run: npm run dev
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const port = Number(process.argv[2] || process.env.PORT || 5400);
const root = process.cwd();
process.env.EDITOR_DEV_DIR ||= '.editor-dev';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const load = (f) => import(pathToFileURL(path.join(root, f)).href).then((m) => m.default);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  try {
    if (p === '/api/content') return (await load('api/content.js'))(req, res);
    if (p.startsWith('/api/edit/')) return (await load('api/edit/[...path].js'))(req, res);
    if (p.startsWith('/dev-media/')) {
      const f = path.join(root, process.env.EDITOR_DEV_DIR, 'media', p.slice(11));
      if (f.includes('..') || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
      res.setHeader('Content-Type', 'image/webp');
      return res.end(fs.readFileSync(f));
    }
    if (p === '/') p = '/index.html';
    else if (/^\/blog\/[a-z0-9-]+\/?$/.test(p)) p = '/blog-post.html';
    else if (!path.extname(p)) p += '.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
    res.end(fs.readFileSync(f));
  } catch (e) { console.error(e); res.statusCode = 500; res.end('error'); }
});
server.listen(port, () => console.log(`http://localhost:${port}`));
