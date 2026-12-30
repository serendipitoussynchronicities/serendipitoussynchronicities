// Server-side cleaning. Whatever the browser sends, only this markup is stored.
import sanitizeHtml from 'sanitize-html';

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|nbsp|#39|#x27);/g, (m) => ENT[m] ?? m);

export function safeHref(href) {
  const h = String(href ?? '').trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(h)) return h.slice(0, 500);
  if (/^[a-z0-9][a-z0-9\-_/.#?=&]*$/i.test(h) || /^\/[a-z0-9\-_/.#?=&]*$/i.test(h)) return h.slice(0, 500);
  return '';
}

const linkTransform = (tagName, attribs) => {
  const href = safeHref(attribs.href);
  const external = /^https?:/i.test(href);
  return {
    tagName: 'a',
    attribs: { ...(href ? { href } : {}), ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
  };
};

const base = {
  allowedAttributes: { a: ['href', 'target', 'rel'], span: ['class'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  allowedClasses: { span: ['warm', 'cool', 'accent'] },
};

export const sanitize = {
  // A line of text with a little inline styling (bold, italic, links, line breaks).
  inline(value) {
    return sanitizeHtml(String(value ?? '').slice(0, 6000), {
      ...base,
      allowedTags: ['b', 'strong', 'i', 'em', 'br', 'a', 'span'],
      transformTags: { a: linkTransform, b: 'strong', i: 'em' },
    }).trim();
  },
  // Blog post body.
  body(value) {
    return sanitizeHtml(String(value ?? '').slice(0, 60000), {
      ...base,
      allowedTags: ['p', 'h2', 'h3', 'ul', 'ol', 'li', 'strong', 'em', 'a', 'br', 'blockquote'],
      transformTags: { a: linkTransform, b: 'strong', i: 'em', div: 'p', h1: 'h2', h4: 'h3' },
      exclusiveFilter: (f) => ['p', 'h2', 'h3', 'li', 'blockquote'].includes(f.tag) && !f.text.trim() && !f.mediaChildren?.length,
    }).trim();
  },
  text(value, max = 300) {
    return decode(sanitizeHtml(String(value ?? ''), { allowedTags: [], allowedAttributes: {} })).trim().slice(0, max);
  },
};
