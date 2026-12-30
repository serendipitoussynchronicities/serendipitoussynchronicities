// Server-side cleaning. Whatever the browser sends, only this markup is stored.
// A small allowlist cleaner with no dependencies: every tag that is not on the list is
// dropped, every attribute that is not on the list is dropped, and all text is escaped.

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|nbsp|#39|#x27);/g, (m) => ENT[m] ?? m);
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function safeHref(href) {
  const h = String(href ?? '').trim();
  if (/^(https?:\/\/|mailto:|tel:)[^\s"'<>]*$/i.test(h)) return h.slice(0, 500);
  if (/^\/?[a-z0-9][a-z0-9\-_/.#?=&]*$/i.test(h) || /^#[a-z0-9\-_]+$/i.test(h)) return h.slice(0, 500);
  return '';
}

const CLASSES = new Set(['warm', 'cool', 'accent', 'n', 'l', 'd', 'sub']);
const BUTTON_CLASSES = new Set(['btn', 'btn-primary']);
const RENAME = { b: 'strong', i: 'em', div: 'p', h1: 'h2', h4: 'h3' };
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi;
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

function attr(attrs, name) {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function clean(input, allowed, renames, buttons = false) {
  let html = String(input ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(DROP_WITH_CONTENT, '');
  const out = [];
  const stack = [];
  let last = 0;
  const text = (s) => out.push(s.replace(/<(?![a-zA-Z/])/g, '&lt;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  html.replace(TAG, (full, slash, rawName, attrs, offset) => {
    text(html.slice(last, offset));
    last = offset + full.length;
    let name = rawName.toLowerCase();
    if (renames[name]) name = renames[name];
    if (!allowed.has(name)) return full;
    if (slash) {
      const i = stack.lastIndexOf(name);
      if (i === -1) return full;
      while (stack.length > i) out.push(`</${stack.pop()}>`);
      return full;
    }
    if (name === 'br') { out.push('<br>'); return full; }
    if (name === 'a') {
      const href = safeHref(decode(attr(attrs, 'href')));
      const ext = /^https?:/i.test(href);
      const btn = buttons && attr(attrs, 'class').split(/\s+/).some((c) => c === 'btn');
      out.push(`<a${btn ? ' class="btn btn-primary"' : ''}${href ? ` href="${escAttr(href)}"` : ''}${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>`);
    } else if (name === 'span') {
      const cls = attr(attrs, 'class').split(/\s+/).filter((c) => CLASSES.has(c)).join(' ');
      out.push(cls ? `<span class="${cls}">` : '<span>');
    } else {
      out.push(`<${name}>`);
    }
    stack.push(name);
    return full;
  });
  text(html.slice(last));
  while (stack.length) out.push(`</${stack.pop()}>`);
  let result = out.join('');
  // drop empty blocks
  let prev;
  do { prev = result; result = result.replace(/<(p|h2|h3|li|blockquote|strong|em|span)(?: [^>]*)?>(?:\s|<br>|&nbsp;)*<\/\1>/g, ''); } while (result !== prev);
  return result.trim();
}

const INLINE = new Set(['strong', 'em', 'b', 'i', 'small', 'br', 'a', 'span']);
const BODY = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'li', 'strong', 'em', 'a', 'br', 'blockquote']);

// Paragraph spacing for posts: no stray line breaks at the edges of a paragraph, and two
// line breaks in a row start a new paragraph instead of leaving a big gap.
// Text sitting loose between blocks (no <p> around it) gets its own paragraph.
function wrapLoose(html) {
  const blocks = /<(p|h2|h3|ul|ol|blockquote)>[\s\S]*?<\/\1>/g;
  const loose = (s) => (s.trim() ? '<p>' + s.trim() + '</p>' : '');
  let out = '', last = 0, m;
  while ((m = blocks.exec(html))) { out += loose(html.slice(last, m.index)) + m[0]; last = m.index + m[0].length; }
  return out + loose(html.slice(last));
}

function tidyBody(html) {
  const out = wrapLoose(html).replace(/<p>([\s\S]*?)<\/p>/g, (m, inner) =>
    inner.split(/(?:\s*<br>\s*){2,}/).map((x) => x.replace(/([^\s.!?:"\u201d>])\s*<br>\s*/g, '$1 ').replace(/^(?:\s|<br>|&nbsp;)+|(?:\s|<br>|&nbsp;)+$/g, '')).filter(Boolean).map((x) => '<p>' + x + '</p>').join(''));
  return out.replace(/<p>(?:\s|<br>|&nbsp;)*<\/p>/g, '');
}

export const sanitize = {
  // A line of text with a little inline styling (bold, italic, links, line breaks).
  inline: (value) => clean(String(value ?? '').slice(0, 6000), INLINE, {}),
  // Blog post body.
  body: (value) => tidyBody(clean(String(value ?? '').slice(0, 60000), BODY, RENAME, true)),
  // Plain text: every tag removed, entities decoded back to characters.
  text(value, max = 300) {
    const stripped = String(value ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(DROP_WITH_CONTENT, '').replace(TAG, '');
    return decode(stripped).trim().slice(0, max);
  },
};
