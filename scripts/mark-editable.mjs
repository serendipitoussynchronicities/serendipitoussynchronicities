// One-time tool: marks the editable text, pictures and buttons in each page with
// data-edit attributes, adds the loader script, and writes lib/manifest.json
// (the list of what each page allows, which the server checks every save against).
//
//   node scripts/mark-editable.mjs
//
// Safe to re-run: a page that already has data-edit marks is left alone.

import fs from 'node:fs';

const PAGES = ['home', 'readings', 'experiences', 'speaking', 'about', 'shop', 'contact', 'blog'];
const TEXT_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'li', 'figcaption', 'blockquote', 'summary', 'dt', 'dd']);
const SKIP_TAGS = new Set(['svg', 'script', 'style', 'form', 'noscript', 'select', 'textarea']);
const BLOCKY = /<(p|div|ul|ol|li|h[1-6]|section|figure|form|article|aside|table|button|input|img|svg|picture|video|iframe)[\s>/]/i;

const manifestPath = 'lib/manifest.json';
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};

function mark(page, html) {
  const keys = {};
  const counts = {};
  const next = (kind) => `${page}.${kind}${(counts[kind] = (counts[kind] ?? 0) + 1)}`;
  const mainStart = html.search(/<main[\s>]/);
  const mainEnd = html.indexOf('</main>');
  if (mainStart < 0 || mainEnd < 0) throw new Error(`${page}: no <main>`);

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  re.lastIndex = mainStart;
  const inserts = []; // [position, text]
  let skipTag = null;
  let skipDepth = 0;
  let m;
  while ((m = re.exec(html)) && m.index < mainEnd) {
    const [full, slash, rawName, attrs] = m;
    const name = rawName.toLowerCase();
    const end = m.index + full.length;
    const selfClosing = /\/\s*$/.test(attrs);

    if (skipTag) {
      if (name === skipTag) skipDepth += slash ? -1 : 1;
      if (skipDepth <= 0) skipTag = null;
      continue;
    }
    if (slash) continue;

    const cls = /class="([^"]*)"/.exec(attrs)?.[1] ?? '';
    if (SKIP_TAGS.has(name) || /\bblog-list\b/.test(cls) || /data-noedit/.test(attrs)) {
      if (!selfClosing) {
        skipTag = name;
        skipDepth = 1;
      }
      continue;
    }

    const at = m.index + 1 + rawName.length; // just after "<tag"

    if (name === 'img') {
      const key = next('img');
      keys[key] = 'image';
      inserts.push([at, ` data-edit-img="${key}"`]);
      continue;
    }

    if (name === 'a' && /\b(btn|arrow-link)\b/.test(cls)) {
      const key = next('link');
      keys[key] = 'link';
      inserts.push([at, ` data-edit-link="${key}"`]);
      continue;
    }

    if (TEXT_TAGS.has(name)) {
      const close = html.indexOf(`</${name}>`, end);
      if (close < 0) continue;
      const inner = html.slice(end, close);
      if (BLOCKY.test(inner)) continue; // a container; its children are checked on their own
      if (!/[A-Za-z]{2}/.test(inner.replace(/<[^>]*>/g, ''))) continue;
      const key = next(name);
      keys[key] = 'text';
      inserts.push([at, ` data-edit="${key}"`]);
    }
  }

  // body tag: page id; loader script before </body>
  let out = html;
  inserts.sort((a, b) => b[0] - a[0]);
  for (const [pos, text] of inserts) out = out.slice(0, pos) + text + out.slice(pos);
  out = out.replace(/<body([^>]*)>/, (s, a) => (/data-page=/.test(a) ? s : `<body${a} data-page="${page}">`));
  if (!out.includes('assets/site.js')) out = out.replace('</body>', '<script src="/assets/site.js" defer></script>\n</body>');
  return { out, keys };
}

for (const page of PAGES) {
  const file = `${page}.html`;
  const html = fs.readFileSync(file, 'utf8');
  if (html.includes('data-edit')) {
    console.log(`${page}: already marked, skipped`);
    continue;
  }
  const { out, keys } = mark(page, html);
  fs.writeFileSync(file, out);
  manifest[page] = keys;
  console.log(`${page}: ${Object.keys(keys).length} editable items`);
}

fs.mkdirSync('lib', { recursive: true });
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
if (fs.existsSync('home.html')) fs.copyFileSync('home.html', 'index.html');
