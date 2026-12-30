// Public pages: swaps in the text and pictures Susan has published, and draws the
// blog list and blog posts. If the editor service is unreachable, nothing changes:
// the page keeps the words and pictures it was built with.
(function () {
  var page = document.body.getAttribute('data-page');
  var inEditor = /[?&]edit=1/.test(location.search) && window.top !== window;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var url = function (s) { s = String(s || ''); return /^(https?:|\/)/.test(s) ? s : '/' + s; };
  var nice = function (d) {
    var p = String(d).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  };
  var get = function (q) { return fetch('/api/content?' + q).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };

  function labelNode(a) {
    for (var n = a.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return n;
    return null;
  }

  // Text and pictures that page scripts draw themselves ask for their words here, so a
  // published change wins over the built-in words.
  window.__ovr = window.__ovr || { texts: {}, images: {} };
  window.__dflt = window.__dflt || {};
  window.T = function (k, d) { window.__dflt[k] = d; var v = window.__ovr.texts[k]; return v != null ? v : d; };
  window.I = function (k, src, alt) {
    window.__dflt['img:' + k] = { src: src, alt: alt };
    var o = window.__ovr.images[k];
    return o ? { src: url(o.src), alt: o.alt } : { src: src, alt: alt };
  };

  // Applies { texts, images, links } to the page.
  function applyPage(d) {
    if (!d) return;
    window.__ovr = { texts: Object.assign({}, d.texts || {}), images: Object.assign({}, d.images || {}) };
    Object.keys(d.texts || {}).forEach(function (k) {
      var el = document.querySelector('[data-edit="' + k + '"]');
      if (el) el.innerHTML = d.texts[k];
    });
    Object.keys(d.images || {}).forEach(function (k) {
      var el = document.querySelector('[data-edit-img="' + k + '"]');
      if (el) { el.src = url(d.images[k].src); el.alt = d.images[k].alt; el.removeAttribute('srcset'); }
    });
    Object.keys(d.links || {}).forEach(function (k) {
      var el = document.querySelector('[data-edit-link="' + k + '"]');
      if (!el) return;
      if (d.links[k].href) el.setAttribute('href', d.links[k].href);
      var n = labelNode(el);
      if (n && d.links[k].text) n.nodeValue = d.links[k].text + ' ';
    });
    (window.__rerender || []).forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
  }
  window.__applyPage = applyPage;
  window.__labelNode = labelNode;

  // ---- blog list ----
  var arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>';
  function meta(p) { return '<p class="meta">' + (p.category ? '<span>' + esc(p.category) + '</span>' : '') + '<span>' + esc(nice(p.date)) + '</span><span>' + p.readMin + ' min read</span></p>'; }
  function figure(p, w, h) {
    if (!p.image && p.video && /^[\w-]{11}$/.test(p.video)) return '<figure class="has-video"><img src="https://i.ytimg.com/vi/' + p.video + '/hqdefault.jpg" width="' + w + '" height="' + h + '" alt=""></figure>';
    return figureImg(p, w, h);
  }
  function figureImg(p, w, h) { return p.image ? '<figure><img src="' + esc(url(p.image)) + '" width="' + w + '" height="' + h + '" alt="' + esc(p.imageAlt) + '"></figure>' : '<figure></figure>'; }

  function renderList(posts) {
    var root = document.querySelector('.blog-list .wrap');
    if (!root || !posts || !posts.length) return;
    var f = posts[0];
    var html = '<a class="post-feature" href="/blog/' + esc(f.slug) + '">' + figure(f, 1000, 750) + '<div>' + meta(f) + '<h2>' + esc(f.title) + '</h2><p>' + esc(f.excerpt) + '</p><span class="arrow-link">Read the story ' + arrow + '</span></div></a>';
    if (posts.length > 1) {
      html += '<div class="post-grid">' + posts.slice(1).map(function (p) {
        return '<a class="post-card" href="/blog/' + esc(p.slug) + '">' + figure(p, 800, 600) + meta(p) + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt) + '</p></a>';
      }).join('') + '</div>';
    }
    var old = root.querySelector('.post-feature');
    var holder = document.createElement('div');
    holder.innerHTML = html;
    if (old) { while (holder.lastChild) old.parentNode.insertBefore(holder.lastChild, old.nextSibling); old.remove(); }
  }

  // ---- one post ----
  function wrapLoose(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    var out = document.createElement('div'), cur = null;
    Array.prototype.slice.call(d.childNodes).forEach(function (n) {
      var tag = n.nodeType === 1 ? n.tagName : '';
      if (tag === 'DIV') { var p = document.createElement('p'); while (n.firstChild) p.appendChild(n.firstChild); n = p; tag = 'P'; }
      if (/^(P|H2|H3|UL|OL|BLOCKQUOTE)$/.test(tag)) { cur = null; out.appendChild(n); return; }
      if (n.nodeType === 3 && !n.nodeValue.trim() && !cur) return;
      if (!cur) { cur = document.createElement('p'); out.appendChild(cur); }
      cur.appendChild(n);
    });
    return out.innerHTML;
  }
  function renderPost(p, cleanSlug) {
    var q = function (s) { return document.querySelector(s); };
    if (!p) {
      q('#post-title').textContent = 'We could not find that post.';
      q('#post-meta').innerHTML = '';
      return;
    }
    document.title = p.title + ' | Serendipitous Synchronicities';
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', p.excerpt || '');
    q('#post-meta').innerHTML = (p.category ? '<span>' + esc(p.category) + '</span>' : '') + '<span>' + esc(nice(p.date)) + '</span><span>' + p.readMin + ' min read</span>';
    q('#post-title').textContent = p.title;
    var hero = q('#post-hero');
    var cap = p.caption ? '<figcaption>' + esc(p.caption) + '</figcaption>' : '<figcaption></figcaption>';
    if (p.video && /^[\w-]{11}$/.test(p.video)) {
      hero.hidden = false;
      hero.innerHTML = '<div class="video' + (p.videoShort ? ' short' : '') + '"><iframe src="https://www.youtube-nocookie.com/embed/' + p.video + '" title="' + esc(p.title) + '" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>' + cap;
    } else if (p.image) {
      hero.hidden = false;
      hero.innerHTML = '<img src="' + esc(url(p.image)) + '" width="1000" height="750" alt="' + esc(p.imageAlt || '') + '">' + cap;
    } else hero.hidden = true;
    q('#post-body').innerHTML = wrapLoose(String(p.body || '')).replace(/([^\s.!?:"\u201d>])\s*<br>\s*/g, '$1 ');
  }
  window.renderPost = renderPost;

  if (inEditor || /[?&]preview=1/.test(location.search)) return;

  if (page === 'blog-post') {
    var m = /^\/blog\/([a-z0-9-]+)\/?$/.exec(location.pathname);
    if (!m) return renderPost(null);
    get('post=' + m[1]).then(function (r) { renderPost(r && r.post); });
    return;
  }
  if (!page) return;
  get('page=' + page).then(function (r) { if (r) applyPage(r.page); });
  if (page === 'blog') get('posts=1').then(function (r) { if (r) renderList(r.posts); });
})();
