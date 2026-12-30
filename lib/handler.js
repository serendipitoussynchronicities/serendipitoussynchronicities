// The editor API (signed-in) and the public content reader. Node-style (req, res).
import {
  verifyCode, hashCode, hashPassword, isStarterHash, checkNewPassword, createSession, readSession,
  parseCookies, sessionCookie, sameOrigin, hashIp, SESSION_COOKIE,
} from './auth.js';
import { sanitize, safeHref } from './sanitize.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_IP = 5;
const MAX_FAILURES_PER_SITE = 30;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INDEX = 'blog-index';

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body); } catch { return {}; }
    }
    return req.body;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

const routeOf = (req) => new URL(req.url, 'http://x').pathname.replace(/^\/api\/edit\/?/, '').replace(/\/$/, '');
const queryOf = (req) => Object.fromEntries(new URL(req.url, 'http://x').searchParams);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function createHandlers({ config, adapter, manifest, env }) {
  const siteId = config.siteId;
  const mediaBase = () => adapter.mediaBaseUrl(siteId);
  const knownPage = (p) => Object.prototype.hasOwnProperty.call(manifest, p);

  // ---- cleaning -----------------------------------------------------------

  const okImage = (src) => {
    const s = String(src ?? '');
    return s.startsWith(mediaBase()) || /^\/?assets\/[A-Za-z0-9._/-]+$/.test(s);
  };

  // Keeps only the keys this page really has, with the right type, and cleans each value.
  function cleanPage(page, data) {
    const allowed = manifest[page];
    const out = { texts: {}, images: {}, links: {} };
    for (const [k, v] of Object.entries(data?.texts ?? {})) if (allowed[k] === 'text') out.texts[k] = sanitize.inline(v);
    for (const [k, v] of Object.entries(data?.images ?? {})) {
      if (allowed[k] !== 'image' || !okImage(v?.src)) continue;
      out.images[k] = { src: String(v.src), alt: sanitize.text(v.alt, 300) };
    }
    for (const [k, v] of Object.entries(data?.links ?? {})) {
      if (allowed[k] !== 'link') continue;
      out.links[k] = { href: safeHref(v?.href), text: sanitize.text(v?.text, 120) };
    }
    return out;
  }

  // A YouTube link (or a bare video id) becomes the 11-character video id, or ''.
  const youtubeId = (v) => {
    const t = String(v ?? '').trim();
    if (/^[\w-]{11}$/.test(t)) return t;
    const m = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/i.exec(t);
    return m ? m[1] : '';
  };
  // A post goes public once its publishAt time has passed (no timer needed).
  const isLive = (p) => p.published && (!p.publishAt || Date.parse(p.publishAt) <= Date.now());

  const wordCount = (html) => String(html).replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;

  function cleanPost(d, strict) {
    const post = {
      title: sanitize.text(d?.title, 160),
      category: sanitize.text(d?.category, 40),
      date: String(d?.date ?? ''),
      excerpt: sanitize.text(d?.excerpt, 300),
      video: youtubeId(d?.video),
      videoShort: Boolean(youtubeId(d?.video)) && /\/shorts\//i.test(String(d?.video)),
      image: !youtubeId(d?.video) && okImage(d?.image) ? String(d.image) : '',
      imageAlt: sanitize.text(d?.imageAlt, 300),
      caption: sanitize.text(d?.caption, 200),
      body: sanitize.body(d?.body),
    };
    post.readMin = Math.max(1, Math.round(wordCount(post.body) / 200));
    const errors = [];
    if (strict) {
      if (!post.title) errors.push('Please add a title.');
      if (!isDate(post.date)) errors.push('Please choose the date.');
      if (!post.excerpt) errors.push('Please add a short summary (it shows on the blog page).');
      if (wordCount(post.body) < 5) errors.push('The post is empty. Please write something first.');
      if (d?.video && !post.video) errors.push('That does not look like a YouTube link. Please paste the address from YouTube.');
      if (post.image && !post.imageAlt) errors.push('Please describe the photo in a few words (it helps people who use screen readers).');
    } else if (!isDate(post.date)) {
      post.date = new Date().toISOString().slice(0, 10);
    }
    return { post, errors };
  }

  const entryOf = (slug, post, published, publishAt = '') => ({
    slug, title: post.title, category: post.category, date: post.date, readMin: post.readMin,
    excerpt: post.excerpt, image: post.image, imageAlt: post.imageAlt, video: post.video, videoShort: post.videoShort, published, publishAt,
  });

  async function loadIndex() {
    const d = await adapter.getDraft(siteId, INDEX);
    if (d?.data?.posts) return d.data.posts;
    const p = await adapter.getPublished(siteId, INDEX);
    return p?.data?.posts ?? [];
  }
  // Writes the working list, and the public copy (published posts only).
  async function saveIndex(posts, { goPublic }) {
    if (goPublic) await adapter.publish(siteId, INDEX, { posts: posts.filter((p) => p.published) }, { note: 'Blog list', by: 'client' });
    await adapter.saveDraft(siteId, INDEX, { posts });
  }

  // ---- auth ---------------------------------------------------------------

  async function currentSession(req) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (!token) return null;
    const s = await readSession(token, env.sessionSecret);
    if (!s || s.siteId !== siteId) return null;
    const site = await adapter.getSite(siteId);
    if (!site || !site.editingEnabled || site.sessionEpoch !== s.epoch) return null;
    return { site };
  }

  const tooMany = async (req) => {
    const ipHash = await hashIp(req, env.sessionSecret);
    const f = await adapter.countRecentFailures(siteId, ipHash, LOGIN_WINDOW_MS);
    return { ipHash, blocked: f.byIp >= MAX_FAILURES_PER_IP || f.bySite >= MAX_FAILURES_PER_SITE };
  };

  async function login(req, res) {
    const { code } = await readBody(req);
    const { ipHash, blocked } = await tooMany(req);
    if (blocked) return send(res, 429, { error: 'Too many attempts. Please wait 15 minutes and try again.' });
    const site = await adapter.getSite(siteId);
    const ok = verifyCode(code, site?.accessCodeHash ?? hashCode('not-a-real-code'));
    const valid = Boolean(site?.accessCodeHash) && ok;
    await adapter.recordLogin(siteId, ipHash, valid);
    if (!valid) return send(res, 401, { error: "That code didn't work. Check it and try again." });
    if (!site.editingEnabled) return send(res, 403, { error: 'Editing is turned off right now. Please contact Creatively We Design.' });
    const token = await createSession({ siteId, epoch: site.sessionEpoch }, env.sessionSecret);
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, token) });
  }

  const mustChange = (site) => Boolean(env.requireOwnCode) && isStarterHash(site.accessCodeHash);

  async function changeCode(req, res, session) {
    const { current, next } = await readBody(req);
    const { ipHash, blocked } = await tooMany(req);
    if (blocked) return send(res, 429, { error: 'Too many attempts. Please wait 15 minutes and try again.' });
    const valid = verifyCode(current, session.site.accessCodeHash);
    await adapter.recordLogin(siteId, ipHash, valid);
    if (!valid) return send(res, 401, { error: 'Your current code or password is not right. Please check it and try again.' });
    const problem = checkNewPassword(next, current);
    if (problem) return send(res, 400, { error: problem });
    await adapter.setAccessCodeHash(siteId, hashPassword(next));
    const site = await adapter.getSite(siteId);
    const token = await createSession({ siteId, epoch: site.sessionEpoch }, env.sessionSecret);
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, token) });
  }

  // ---- pages --------------------------------------------------------------

  async function getDraft(res, q) {
    if (!knownPage(q.page)) return send(res, 404, { error: 'Unknown page' });
    const [draft, published] = await Promise.all([adapter.getDraft(siteId, q.page), adapter.getPublished(siteId, q.page)]);
    const empty = { texts: {}, images: {}, links: {} };
    const data = draft?.data ?? published?.data ?? empty;
    const unpublished = Boolean(draft) && JSON.stringify(draft.data) !== JSON.stringify(published?.data ?? empty);
    return send(res, 200, { data, unpublished, publishedVersion: published?.versionNo ?? 0 });
  }

  async function saveDraft(res, body) {
    if (!knownPage(body.page)) return send(res, 404, { error: 'Unknown page' });
    const data = cleanPage(body.page, body.data);
    await adapter.saveDraft(siteId, body.page, data);
    return send(res, 200, { ok: true, savedAt: new Date().toISOString() });
  }

  async function publish(res, body) {
    if (!knownPage(body.page)) return send(res, 404, { error: 'Unknown page' });
    const data = cleanPage(body.page, body.data);
    for (const [k, v] of Object.entries(data.images)) {
      if (!v.alt) return send(res, 422, { error: 'Every picture needs a short description. Please add one.', key: k });
    }
    const versionNo = await adapter.publish(siteId, body.page, data, { note: body.note ?? null, by: 'client' });
    return send(res, 200, { versionNo, data });
  }

  // ---- blog ---------------------------------------------------------------

  async function listPosts(res) {
    const posts = await loadIndex();
    const out = [];
    for (const p of posts) {
      const [draft, pub] = await Promise.all([adapter.getDraft(siteId, `post-${p.slug}`), adapter.getPublished(siteId, `post-${p.slug}`)]);
      out.push({ ...p, hasChanges: Boolean(draft) && JSON.stringify(draft.data) !== JSON.stringify(pub?.data ?? null) });
    }
    out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return send(res, 200, { posts: out });
  }

  async function getPost(res, q) {
    if (!SLUG.test(q.slug ?? '')) return send(res, 404, { error: 'Unknown post' });
    const [draft, pub] = await Promise.all([adapter.getDraft(siteId, `post-${q.slug}`), adapter.getPublished(siteId, `post-${q.slug}`)]);
    const data = draft?.data ?? pub?.data;
    if (!data) return send(res, 404, { error: 'Unknown post' });
    const entry = (await loadIndex()).find((p) => p.slug === q.slug);
    return send(res, 200, { post: data, published: Boolean(entry?.published), publishAt: entry?.publishAt || '' });
  }

  async function savePost(res, body) {
    const slug = body.slug;
    if (!SLUG.test(slug ?? '') || slug.length > 60) return send(res, 400, { error: 'The web address can use only letters, numbers and dashes.' });
    const posts = await loadIndex();
    const existing = posts.find((p) => p.slug === slug);
    if (body.isNew && existing) return send(res, 409, { error: 'A post with that web address already exists. Please change it.' });
    if (!body.isNew && !existing) return send(res, 404, { error: 'Unknown post' });
    const { post } = cleanPost(body.data, false);
    await adapter.saveDraft(siteId, `post-${slug}`, post);
    const entry = existing && existing.published ? existing : entryOf(slug, post, false);
    await saveIndex(existing ? posts.map((p) => (p.slug === slug ? entry : p)) : [...posts, entry], { goPublic: false });
    return send(res, 200, { ok: true, slug });
  }

  async function publishPost(res, body) {
    const slug = body.slug;
    const posts = await loadIndex();
    if (!SLUG.test(slug ?? '') || !posts.some((p) => p.slug === slug)) return send(res, 404, { error: 'Unknown post' });
    const { post, errors } = cleanPost(body.data ?? (await adapter.getDraft(siteId, `post-${slug}`))?.data, true);
    if (errors.length) return send(res, 422, { error: errors[0], errors });
    let publishAt = '';
    if (body.publishAt) {
      const t = Date.parse(body.publishAt);
      if (!Number.isFinite(t)) return send(res, 422, { error: 'Please choose a valid date and time.' });
      if (t > Date.now() + 366 * 864e5) return send(res, 422, { error: 'Please choose a date within the next year.' });
      if (t > Date.now() + 60e3) publishAt = new Date(t).toISOString();
    }
    await adapter.publish(siteId, `post-${slug}`, post, { note: publishAt ? 'Scheduled' : 'Published', by: 'client' });
    await saveIndex(posts.map((p) => (p.slug === slug ? entryOf(slug, post, true, publishAt) : p)), { goPublic: true });
    return send(res, 200, { ok: true, url: `/blog/${slug}`, publishAt });
  }

  async function unpublishPost(res, body) {
    const posts = await loadIndex();
    if (!posts.some((p) => p.slug === body.slug)) return send(res, 404, { error: 'Unknown post' });
    await saveIndex(posts.map((p) => (p.slug === body.slug ? { ...p, published: false, publishAt: '' } : p)), { goPublic: true });
    return send(res, 200, { ok: true });
  }

  async function deletePost(res, body) {
    const posts = await loadIndex();
    if (!posts.some((p) => p.slug === body.slug)) return send(res, 404, { error: 'Unknown post' });
    await saveIndex(posts.filter((p) => p.slug !== body.slug), { goPublic: true });
    return send(res, 200, { ok: true });
  }

  // ---- pictures -----------------------------------------------------------

  async function uploadUrl(res, body) {
    if (body.contentType !== 'image/webp') return send(res, 400, { error: 'Images must be converted to WebP first.' });
    const size = Number(body.size);
    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) return send(res, 400, { error: 'That image is too large. Please try a smaller one.' });
    const relPath = `${siteId}/${new Date().getFullYear()}/${globalThis.crypto.randomUUID()}.webp`;
    return send(res, 200, await adapter.signUpload(siteId, relPath));
  }

  async function devUpload(req, res, q) {
    if (!adapter.dev) return send(res, 404, { error: 'Not found' });
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const buf = Buffer.concat(chunks);
    const rel = String(q.path ?? '');
    if (buf.length > MAX_UPLOAD_BYTES || !rel.startsWith(`${siteId}/`) || !rel.endsWith('.webp') || rel.includes('..')) return send(res, 400, { error: 'Bad upload' });
    adapter.dev.saveMedia(rel, buf);
    return send(res, 200, { ok: true });
  }

  // ---- router -------------------------------------------------------------

  async function editor(req, res) {
    try {
      const route = routeOf(req);
      const q = queryOf(req);

      if (route === 'login' && req.method === 'POST') {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
        return await login(req, res);
      }
      if (route === 'session' && req.method === 'GET') {
        const s = await currentSession(req);
        return send(res, 200, s
          ? { authenticated: true, mustChange: mustChange(s.site), pages: config.pages, mediaBaseUrl: mediaBase() }
          : { authenticated: false });
      }
      if (route === 'logout' && req.method === 'POST') {
        if (!sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
        return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, null) });
      }

      const session = await currentSession(req);
      if (!session) return send(res, 401, { error: 'Please sign in again.' });
      if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
      if (route === 'change-code' && req.method === 'POST') return await changeCode(req, res, session);
      if (mustChange(session.site)) return send(res, 403, { error: 'Please choose your own password before editing.', mustChange: true });

      if (route === 'draft' && req.method === 'GET') return await getDraft(res, q);
      if (route === 'draft' && req.method === 'PUT') return await saveDraft(res, await readBody(req));
      if (route === 'publish' && req.method === 'POST') return await publish(res, await readBody(req));
      if (route === 'upload-url' && req.method === 'POST') return await uploadUrl(res, await readBody(req));
      if (route === 'dev-upload' && req.method === 'PUT') return await devUpload(req, res, q);
      if (route === 'versions' && req.method === 'GET') {
        if (!knownPage(q.page)) return send(res, 404, { error: 'Unknown page' });
        return send(res, 200, { versions: await adapter.listVersions(siteId, q.page) });
      }
      if (route === 'restore' && req.method === 'POST') {
        const b = await readBody(req);
        if (!knownPage(b.page)) return send(res, 404, { error: 'Unknown page' });
        const versionNo = await adapter.restore(siteId, b.page, Number(b.versionNo), { by: 'client' });
        return send(res, 200, { versionNo, data: (await adapter.getPublished(siteId, b.page))?.data });
      }
      if (route === 'posts' && req.method === 'GET') return await listPosts(res);
      if (route === 'post' && req.method === 'GET') return await getPost(res, q);
      if (route === 'post' && req.method === 'PUT') return await savePost(res, await readBody(req));
      if (route === 'post-publish' && req.method === 'POST') return await publishPost(res, await readBody(req));
      if (route === 'post-unpublish' && req.method === 'POST') return await unpublishPost(res, await readBody(req));
      if (route === 'post-delete' && req.method === 'POST') return await deletePost(res, await readBody(req));
      return send(res, 404, { error: 'Not found' });
    } catch (err) {
      console.error('editor api error', err);
      return send(res, 500, { error: 'Something went wrong on our side. Please try again.' });
    }
  }

  // ---- public reader ------------------------------------------------------

  async function content(req, res) {
    const out = (status, body, cache) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', cache);
      res.end(JSON.stringify(body));
    };
    const cache = 'public, s-maxage=30, stale-while-revalidate=300';
    try {
      const q = queryOf(req);
      if (req.method !== 'GET') return out(405, {}, 'no-store');
      if (q.posts) {
        const idx = (await adapter.getPublished(siteId, INDEX))?.data?.posts ?? [];
        const posts = idx.filter(isLive).sort((a, b) => String(b.date).localeCompare(String(a.date)));
        return out(200, { posts, mediaBaseUrl: mediaBase() }, cache);
      }
      if (q.post) {
        if (!SLUG.test(q.post)) return out(404, { post: null }, cache);
        const idx = (await adapter.getPublished(siteId, INDEX))?.data?.posts ?? [];
        if (!idx.some((p) => p.slug === q.post && isLive(p))) return out(404, { post: null }, cache);
        const pub = await adapter.getPublished(siteId, `post-${q.post}`);
        return out(pub ? 200 : 404, { post: pub?.data ?? null }, cache);
      }
      if (!knownPage(q.page)) return out(404, { page: null }, cache);
      const pub = await adapter.getPublished(siteId, q.page);
      return out(200, { page: pub?.data ?? null, version: pub?.versionNo ?? 0 }, cache);
    } catch (err) {
      console.error('content api error', err);
      return out(200, { page: null, posts: [], post: null }, 'no-store');
    }
  }

  return { editor, content };
}
