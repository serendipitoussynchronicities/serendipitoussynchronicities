// Second marking pass: finds text the first pass could not mark (list items with icons,
// prices, contact lines, text sitting next to a button) and makes it editable too.
// Safe to run again: anything already marked is left alone.
//
//   node scripts/mark-more.mjs
//
// Elements that hold only text and simple inline tags get data-edit directly.
// Elements that also hold an icon (svg) or a button link get their text runs wrapped
// in <span data-edit="..."> so the icon and the button stay out of reach.
import fs from 'node:fs';

const PAGES = ['home', 'readings', 'experiences', 'speaking', 'about', 'shop', 'contact', 'blog'];
const VOID = new Set(['br', 'img', 'input', 'hr', 'meta', 'link', 'source', 'wbr', 'area', 'col', 'use', 'path', 'circle', 'line', 'rect', 'ellipse', 'stop', 'polygon', 'polyline']);
const SKIP = new Set(['svg', 'script', 'style', 'form', 'noscript', 'select', 'textarea', 'button', 'template']);
const BLOCK = new Set(['p', 'div', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'figure', 'figcaption', 'form', 'article', 'aside', 'table', 'tr', 'td', 'th', 'button', 'input', 'img', 'picture', 'video', 'iframe', 'select', 'textarea', 'blockquote', 'details', 'summary', 'dl', 'dt', 'dd', 'nav', 'header', 'footer', 'main', 'svg']);
const TEXTY = /[A-Za-z0-9$]{2}/;

const manifestPath = 'lib/manifest.js';
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^[^{]*/, '').replace(/;\s*$/, ''));

function parse(html) {
  const root = { name: '#root', children: [], openEnd: 0, closeStart: html.length, start: 0, end: html.length, attrs: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('<!--')) continue;
    const [full, slash, raw, attrs] = m;
    const name = raw.toLowerCase();
    if (!slash) {
      const el = { name, attrs, start: m.index, openEnd: m.index + full.length, closeStart: -1, end: -1, children: [], parent: stack.at(-1) };
      stack.at(-1).children.push(el);
      if (/\/\s*$/.test(attrs) || VOID.has(name)) { el.closeStart = el.end = el.openEnd; }
      else if (name === 'script' || name === 'style') {
        const close = html.indexOf(`</${name}`, el.openEnd);
        el.closeStart = close; el.end = html.indexOf('>', close) + 1; re.lastIndex = el.end;
      } else stack.push(el);
    } else {
      let i = stack.length - 1;
      while (i > 0 && stack[i].name !== name) i--;
      if (i > 0) { const el = stack[i]; el.closeStart = m.index; el.end = m.index + full.length; stack.length = i; }
    }
  }
  return root;
}

const hasEdit = (a) => /\bdata-edit(-img|-link)?\b/.test(a);
const isLink = (el) => /\bdata-edit-link\b/.test(el.attrs);
const find = (el, name) => { if (el.name === name) return el; for (const c of el.children) { const r = find(c, name); if (r) return r; } return null; };
const anyEdit = (el) => hasEdit(el.attrs) || el.children.some(anyEdit);
const blocky = (el) => BLOCK.has(el.name) || el.children.some(blocky);

function mark(page, html) {
  const root = find(parse(html), 'main');
  if (!root) throw new Error(`${page}: no <main>`);
  const used = [...html.matchAll(new RegExp(`data-edit="${page}\\.t(\\d+)"`, 'g'))].map((m) => +m[1]);
  let n = used.length ? Math.max(...used) : 0;
  const keys = {};
  const inserts = [];
  const key = () => { const k = `${page}.t${++n}`; keys[k] = 'text'; return k; };

  const hasText = (s) => TEXTY.test(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ' '));

  function walk(el) {
    if (SKIP.has(el.name) || /data-noedit|aria-hidden="true"|\bblog-list\b/.test(el.attrs) || hasEdit(el.attrs)) return;
    const atoms = el.children.filter((c) => c.name === 'svg' || isLink(c));
    const rest = el.children.filter((c) => !atoms.includes(c));
    const flat = rest.every((c) => !blocky(c) && !anyEdit(c) && !SKIP.has(c.name));
    if (el !== root && flat && hasText(html.slice(el.openEnd, el.closeStart))) {
      if (!atoms.length) {
        inserts.push([el.start + 1 + el.name.length, ` data-edit="${key()}"`]);
        return;
      }
      let from = el.openEnd;
      const cut = (a, b) => {
        const raw = html.slice(a, b);
        if (!hasText(raw)) return;
        const lead = raw.length - raw.trimStart().length;
        const trail = raw.length - raw.trimEnd().length;
        inserts.push([a + lead, `<span data-edit="${key()}">`]);
        inserts.push([b - trail, '</span>']);
      };
      for (const a of atoms) { cut(from, a.start); from = a.end; }
      cut(from, el.closeStart);
      return;
    }
    for (const c of el.children) walk(c);
  }
  walk(root);

  // insertions at the same spot keep their order: later ones first
  const tagged = inserts.map((x, i) => [...x, i]);
  tagged.sort((a, b) => b[0] - a[0] || b[2] - a[2]);
  let out = html;
  for (const [pos, text] of tagged) out = out.slice(0, pos) + text + out.slice(pos);
  return { out, keys };
}

for (const page of PAGES) {
  const file = `${page}.html`;
  const html = fs.readFileSync(file, 'utf8');
  const { out, keys } = mark(page, html);
  if (out !== html) fs.writeFileSync(file, out);
  manifest[page] = { ...(manifest[page] || {}), ...keys };
  console.log(`${page}: ${Object.keys(keys).length} more editable items`);
}

// Text and pictures that the page scripts draw themselves (the home slider and the
// "what are you looking for" cards). They get fixed keys, listed here.
const widget = (page, withSlider) => {
  const k = {};
  if (withSlider) for (let i = 0; i < 7; i++) { k[`${page}.v${i}.n`] = 'text'; k[`${page}.v${i}.d`] = 'text'; k[`${page}.v${i}.img`] = 'image'; }
  for (let i = 0; i < 5; i++) for (const s of ['o', 'f', 'n', 'd', 'p', 's', 'b']) k[`${page}.q${i}.${s}`] = 'text';
  for (const s of ['pk.h', 'pk.d', 'pk.p', 'pk.s']) k[`${page}.q2.${s}`] = 'text';
  return k;
};
manifest.home = { ...manifest.home, ...widget('home', true) };
manifest.readings = { ...manifest.readings, ...widget('readings', false) };

fs.writeFileSync(manifestPath, '// Generated by scripts/mark-editable.mjs and mark-more.mjs: what each page allows the editor to change.\nexport default ' + JSON.stringify(manifest, null, 1) + ';\n');
if (fs.existsSync('home.html')) fs.copyFileSync('home.html', 'index.html');
