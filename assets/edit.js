// Susan's editor. Plain JavaScript, no build step.
// Pages: her real page is shown in a frame; she clicks text, pictures and buttons to change them.
// Blog: write, preview, publish and unpublish posts.
(function () {
  'use strict';
  var app = document.getElementById('app');
  var S = { pages: [], tab: 'pages', page: 'home', dirty: false, data: null, orig: null, unpublished: false, media: '' };

  // ---------- helpers ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    var add = function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) return c.forEach(add);
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    };
    for (var i = 2; i < arguments.length; i++) add(arguments[i]);
    return el;
  }
  function mount(node) { app.innerHTML = ''; app.appendChild(node); }

  async function api(method, route, body) {
    var res = await fetch('/api/edit/' + route, {
      method: method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not json */ }
    if (!res.ok) {
      var err = new Error(data.error || 'Something went wrong. Please try again.');
      err.status = res.status; err.data = data;
      if (res.status === 401 && route !== 'login' && route !== 'change-code') { signedOut(); }
      throw err;
    }
    return data;
  }

  var toastTimer;
  function toast(msg, bad) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status', text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, bad ? 6000 : 3200);
  }

  // A simple dialog. actions: [{label, kind:'primary'|'danger'|'', value, validate(), keep}]
  function modal(opts) {
    return new Promise(function (resolve) {
      var err = h('p', { class: 'err', role: 'alert' });
      var veil = h('div', { class: 'veil' });
      var close = function (v) { veil.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      var acts = (opts.actions || [{ label: 'OK', kind: 'primary', value: true }]).map(function (a) {
        return h('button', { class: 'btn ' + (a.kind || ''), type: 'button', text: a.label, onclick: function () {
          if (a.validate) { var m = a.validate(); if (m) { err.textContent = m; return; } }
          close(a.value);
        } });
      });
      var dlg = h('div', { class: 'dlg' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
        h('h2', { text: opts.title }), opts.content, err, h('div', { class: 'actions' }, acts));
      veil.appendChild(dlg);
      var onKey = function (e) { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);
      document.body.appendChild(veil);
      var first = dlg.querySelector('input,textarea,select') || dlg.querySelector('button.primary') || dlg.querySelector('button');
      if (first) first.focus();
    });
  }
  var ask = function (title, text, yes, danger) {
    return modal({ title: title, content: h('p', { text: text }), actions: [{ label: 'Cancel', value: false }, { label: yes, kind: danger ? 'danger' : 'primary', value: true }] });
  };

  function field(id, label, input, hint) {
    return h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint ? h('p', { class: 'hint', text: hint }) : null);
  }

  // ---------- where a button or link can go ----------
  var DEST = [
    ['Pages on my site', [['Home', 'home.html'], ['Coaching & Readings', 'readings.html'], ['Experiences', 'experiences.html'], ['Speaking', 'speaking.html'], ['About', 'about.html'], ['Shop', 'shop.html'], ['Contact', 'contact.html'], ['Blog', 'blog.html'], ['Privacy Policy', 'privacy.html'], ['Terms and Disclaimers', 'terms.html']]],
    ['Sections of a page', [
      ['Home: free Daisy Reflection sign-up', 'home.html#stay'], ['Home: Not sure where to start?', 'home.html#readings'], ['Home: Hoofbeats & Heartbeats', 'home.html#experiences'],
      ['Home: C.L.I.M.A.T.E. values', 'home.html#values'], ['Home: Bring a talk', 'home.html#speaking'], ['Home: About Susan', 'home.html#about'], ['Home: Questions people ask', 'home.html#questions'], ['Home: Let\u2019s talk form', 'home.html#contact'],
      ['Coaching & Readings: Find your starting point', 'readings.html#choose'], ['Coaching & Readings: every offer in detail', 'readings.html#details'], ['Coaching & Readings: contact form', 'readings.html#get-in-touch'],
      ['Speaking: Ask about a talk', 'speaking.html#ask'], ['Blog: join the email list', 'blog.html#join'], ['Experiences: contact form', 'experiences.html#get-in-touch'], ['About: contact form', 'about.html#get-in-touch']]],
  ];
  // A drop-down of the pages and sections of her site, plus "type an address" for anything else.
  function destPicker(id, current) {
    var sel = h('select', { id: id });
    sel.appendChild(h('option', { value: '', text: 'Choose where it goes...' }));
    DEST.forEach(function (g) { var og = h('optgroup', { label: g[0] }); g[1].forEach(function (d) { og.appendChild(h('option', { value: d[1], text: d[0] })); }); sel.appendChild(og); });
    sel.appendChild(h('option', { value: '__custom', text: 'A web address I will type in' }));
    var txt = h('input', { type: 'text', placeholder: 'https://', maxlength: '500', 'aria-label': 'Web address', style: 'margin-top:8px' });
    var all = [].concat.apply([], DEST.map(function (g) { return g[1]; })).map(function (d) { return d[1]; });
    var cur = String(current || '').replace(/^\//, '');
    if (cur.charAt(0) === '#' && all.indexOf(S.page + '.html' + cur) > -1) cur = S.page + '.html' + cur;
    if (cur && all.indexOf(cur) > -1) sel.value = cur; else if (cur) { sel.value = '__custom'; txt.value = current; }
    var show = function () { txt.hidden = sel.value !== '__custom'; };
    sel.addEventListener('change', show); show();
    return {
      el: h('div', {}, sel, txt),
      value: function () { return sel.value === '__custom' ? txt.value.trim() : sel.value; },
      error: function () {
        var v = this.value();
        if (!v) return 'Please choose where it goes.';
        if (sel.value === '__custom' && !(/^(https?:\/\/|mailto:|tel:)\S+$/i.test(v) || /^\/?[a-z0-9-]+(\.html)?(#[\w-]+)?$/i.test(v) || /^#[\w-]+$/.test(v))) return 'Please start with https:// or use a page name like contact.html.';
        return null;
      }
    };
  }

  // ---------- pictures ----------
  var MAX_EDGE = 2000, MAX_BYTES = 1.5 * 1024 * 1024;
  async function toWebp(file) {
    if (!/^image\//.test(file.type)) throw new Error('Please choose a picture (JPG, PNG or similar).');
    if (file.size > 12 * 1024 * 1024) throw new Error('That picture is over 12 MB. Please choose a smaller one.');
    var bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('We could not open that picture. Try a JPG or PNG.'); }
    var scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    for (var i = 0; i < 6; i++) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      for (var q = 0; q < 3; q++) {
        var blob = await new Promise(function (r) { c.toBlob(r, 'image/webp', [0.82, 0.7, 0.58][q]); });
        if (blob && blob.size <= MAX_BYTES) return blob;
      }
      scale *= 0.8;
    }
    throw new Error('That picture is too detailed to shrink enough. Please try a different one.');
  }
  // Opens the file picker, shrinks the picture, uploads it, returns its public address.
  function pickAndUpload() {
    return new Promise(function (resolve) {
      var input = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
      input.addEventListener('change', async function () {
        var f = input.files && input.files[0]; input.remove();
        if (!f) return resolve(null);
        try {
          toast('Uploading your picture…');
          var blob = await toWebp(f);
          var up = await api('POST', 'upload-url', { contentType: 'image/webp', size: blob.size });
          var init;
          if (up.format === 'raw') init = { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'image/webp' }, body: blob };
          else { var form = new FormData(); form.append('cacheControl', '31536000'); form.append('', blob); init = { method: 'PUT', headers: { 'x-upsert': 'false' }, body: form }; }
          var r = await fetch(up.signedUrl, init);
          if (!r.ok) throw new Error('The upload did not go through. Please try again.');
          toast('Picture added.');
          resolve(up.publicUrl);
        } catch (e) { toast(e.message, true); resolve(null); }
      });
      document.body.appendChild(input);
      input.click();
    });
  }

  // ---------- sign in ----------
  function signedOut(msg) {
    S.dirty = false;
    var err = h('p', { class: 'err', role: 'alert', text: msg || '' });
    var code = h('input', { id: 'code', type: 'password', autocomplete: 'current-password', name: 'password', required: true });
    var user = h('input', { type: 'text', name: 'username', value: 'susan', autocomplete: 'username', style: 'display:none', tabindex: '-1', 'aria-hidden': 'true' });
    var form = h('form', { onsubmit: async function (e) {
      e.preventDefault(); err.textContent = '';
      try { await api('POST', 'login', { code: code.value }); boot(); } catch (x) { err.textContent = x.message; code.select(); }
    } },
      user, field('code', 'Your access code or password', code, 'The first time, use the starter code we sent you.'),
      h('button', { class: 'btn primary', type: 'submit', text: 'Sign in' }), err);
    mount(h('div', { class: 'center' }, h('div', { class: 'card' },
      h('img', { class: 'logo', src: '/assets/logo-mark.png', alt: '' }),
      h('h1', { text: 'Edit your site' }), h('p', { text: 'Sign in to change your words, pictures and blog posts.' }), form)));
    code.focus();
  }

  function choosePassword(first) {
    var err = h('p', { class: 'err', role: 'alert' });
    var cur = h('input', { id: 'cur', type: 'password', autocomplete: 'current-password', required: true });
    var nw = h('input', { id: 'nw', type: 'password', autocomplete: 'new-password', required: true, minlength: '10' });
    var form = h('form', { onsubmit: async function (e) {
      e.preventDefault(); err.textContent = '';
      try { await api('POST', 'change-code', { current: cur.value, next: nw.value }); toast('Your password is saved.'); boot(); } catch (x) { err.textContent = x.message; }
    } },
      field('cur', first ? 'Starter code' : 'Current password', cur),
      field('nw', 'Your new password', nw, 'At least 10 characters. A few words together, like purple-teapot-sunrise, is easy to remember and strong.'),
      h('button', { class: 'btn primary', type: 'submit', text: 'Save my password' }),
      first ? null : h('button', { class: 'btn', type: 'button', text: 'Cancel', style: 'margin-left:10px', onclick: boot }), err);
    mount(h('div', { class: 'center' }, h('div', { class: 'card' },
      h('h1', { text: first ? 'Choose your own password' : 'Change your password' }),
      first ? h('p', { text: 'Welcome! Please choose a password only you know. Your browser will offer to remember it. The starter code stops working after this.' }) : h('p', { text: 'You will stay signed in.' }),
      form)));
  }

  // ---------- main shell ----------
  async function boot() {
    var s;
    try { s = await api('GET', 'session'); } catch (e) { return signedOut(); }
    if (!s.authenticated) return signedOut();
    if (s.mustChange) return choosePassword(true);
    S.pages = s.pages; S.media = s.mediaBaseUrl;
    shell();
  }

  function leave(next) {
    if (!S.dirty) return Promise.resolve(true);
    return modal({ title: 'You have changes that are not saved', content: h('p', { text: 'What would you like to do with them?' }), actions: [
      { label: 'Keep editing', value: 'stay' }, { label: 'Throw them away', kind: 'danger', value: 'discard' }, { label: 'Save as draft', kind: 'primary', value: 'save' },
    ] }).then(async function (v) {
      if (v === 'save') { try { await S.saveDraft(); return true; } catch (e) { toast(e.message, true); return false; } }
      if (v === 'discard') { S.dirty = false; return true; }
      return false;
    });
  }

  function shell() {
    var work = h('div', { class: 'work' });
    var tabPages = h('button', { class: 'tab', role: 'tab', text: 'Pages' });
    var tabBlog = h('button', { class: 'tab', role: 'tab', text: 'Blog posts' });
    function select(tab) {
      S.tab = tab;
      tabPages.setAttribute('aria-selected', tab === 'pages'); tabBlog.setAttribute('aria-selected', tab === 'blog');
      work.innerHTML = '';
      if (tab === 'pages') pagesView(work); else blogView(work);
    }
    tabPages.onclick = async function () { if (S.tab !== 'pages' && (await leave())) select('pages'); };
    tabBlog.onclick = async function () { if (S.tab !== 'blog' && (await leave())) select('blog'); };

    var top = h('div', { class: 'top' },
      h('h1', {}, h('img', { src: '/assets/logo-mark.png', alt: '' }), 'Edit your site'),
      h('a', { class: 'btn', href: '/home', target: '_blank', rel: 'noopener', text: 'View my site' }),
      h('button', { class: 'btn', type: 'button', text: 'Change password', onclick: async function () { if (await leave()) choosePassword(false); } }),
      h('button', { class: 'btn', type: 'button', text: 'Sign out', onclick: async function () { if (!(await leave())) return; try { await api('POST', 'logout'); } catch (e) { /* ignore */ } signedOut(); } }));
    mount(h('div', { class: 'app' }, top, h('div', { class: 'tabs', role: 'tablist' }, tabPages, tabBlog), work));
    select(S.tab);
  }

  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- pages ----------
  function labelNode(a) { for (var n = a.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return n; return null; }
  var norm = function (s) { return String(s || '').replace(/^\//, ''); };

  function pagesView(root) {
    var frame = h('iframe', { class: 'frame', title: 'Your page. Click the text or pictures to change them.' });
    var status = h('span', { class: 'status' });
    var select = h('select', { id: 'pagepick', 'aria-label': 'Choose a page' }, S.pages.map(function (p) { return h('option', { value: p[0], text: p[1], selected: p[0] === S.page }); }));
    var btnSave = h('button', { class: 'btn', type: 'button', text: 'Save draft' });
    var btnPub = h('button', { class: 'btn primary', type: 'button', text: 'Publish changes' });
    var btnVer = h('button', { class: 'btn', type: 'button', text: 'Earlier versions' });

    function setStatus() {
      status.className = 'status' + (S.dirty ? ' dirty' : '');
      status.textContent = S.dirty ? 'You have changes' : (S.unpublished ? 'Saved draft, not published' : 'Everything is published');
    }
    function dirty() { if (!S.dirty) { S.dirty = true; setStatus(); } }

    async function load() {
      status.textContent = 'Loading…';
      try {
        var d = await api('GET', 'draft?page=' + encodeURIComponent(S.page));
        S.data = d.data; S.unpublished = d.unpublished; S.dirty = false;
        frame.contentWindow.location.replace('/' + S.page + '?edit=1');
      } catch (e) { toast(e.message, true); }
    }

    function collect() {
      var doc = frame.contentDocument, win = frame.contentWindow, out = { texts: {}, images: {}, links: {} };
      var dflt = win.__dflt || {};
      doc.querySelectorAll('[data-edit]').forEach(function (el) {
        var k = el.getAttribute('data-edit'), now = el.innerHTML.trim();
        if (k in dflt) return; // drawn by the page script: handled below
        if (now !== (S.orig.texts[k] || '').trim()) out.texts[k] = now;
      });
      doc.querySelectorAll('[data-edit-img]').forEach(function (el) {
        var k = el.getAttribute('data-edit-img'), o = S.orig.images[k], src = el.getAttribute('src');
        if (('img:' + k) in dflt || !o) return;
        if (norm(src) !== norm(o.src) || el.alt !== o.alt) out.images[k] = { src: src, alt: el.alt };
      });
      doc.querySelectorAll('[data-edit-link]').forEach(function (el) {
        var k = el.getAttribute('data-edit-link'), o = S.orig.links[k], n = labelNode(el);
        var text = n ? n.nodeValue.trim() : '', href = el.getAttribute('href') || '';
        if (text !== o.text || href !== o.href) out.links[k] = { href: href, text: text };
      });
      var ovr = win.__ovr || { texts: {}, images: {} };
      Object.keys(dflt).forEach(function (k) {
        if (k.indexOf('img:') === 0) {
          var key = k.slice(4), im = ovr.images[key], d0 = dflt[k];
          if (im && (norm(im.src) !== norm(d0.src) || im.alt !== d0.alt)) out.images[key] = { src: im.src, alt: im.alt };
        } else {
          var v = ovr.texts[k];
          if (v != null && String(v).trim() !== String(dflt[k]).trim()) out.texts[k] = String(v).trim();
        }
      });
      return out;
    }

    S.saveDraft = async function () {
      await api('PUT', 'draft', { page: S.page, data: collect() });
      S.dirty = false; S.unpublished = true; setStatus(); toast('Draft saved.');
    };

    function setup() {
      var win = frame.contentWindow, doc = frame.contentDocument;
      if (!win.__applyPage) { toast('This page could not be opened for editing.', true); return; }
      S.orig = { texts: {}, images: {}, links: {} };
      doc.querySelectorAll('[data-edit]').forEach(function (el) { S.orig.texts[el.getAttribute('data-edit')] = el.innerHTML; });
      doc.querySelectorAll('[data-edit-img]').forEach(function (el) { S.orig.images[el.getAttribute('data-edit-img')] = { src: el.getAttribute('src'), alt: el.alt }; });
      doc.querySelectorAll('[data-edit-link]').forEach(function (el) {
        var n = labelNode(el); S.orig.links[el.getAttribute('data-edit-link')] = { href: el.getAttribute('href') || '', text: n ? n.nodeValue.trim() : '' };
      });
      win.__applyPage(S.data);

      var st = doc.createElement('style');
      st.textContent = '[data-edit]{outline:2px dashed transparent;outline-offset:4px;cursor:text;transition:outline-color .15s}[data-edit]:hover{outline-color:#0E8C9B}[data-edit]:focus{outline:3px solid #6A0DAD}' +
        '[data-edit-img]{cursor:pointer;outline:3px solid transparent;outline-offset:-3px}[data-edit-img]:hover{outline-color:#F28C38}' +
        '[data-edit-link]{cursor:pointer;outline:2px dashed transparent;outline-offset:4px}[data-edit-link]:hover{outline-color:#F28C38}' +
        '.reveal,[data-reveal]{opacity:1!important;transform:none!important}';
      doc.head.appendChild(st);

      function arm(el) {
        if (el.__armed) return; el.__armed = true;
        el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'true');
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doc.execCommand('insertLineBreak'); } if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); });
        el.addEventListener('keyup', function (e) { if (e.key === ' ') e.stopPropagation(); });
        el.addEventListener('paste', function (e) {
          e.preventDefault();
          var t = (e.clipboardData || win.clipboardData).getData('text/plain').replace(/\r?\n+/g, ' ');
          doc.execCommand('insertText', false, t);
        });
      }
      doc.querySelectorAll('[data-edit]').forEach(arm);
      // text the page draws itself (slider, cards): arm it as it appears, and remember edits
      new win.MutationObserver(function (list) {
        list.forEach(function (m) {
          if (m.type === 'attributes') { if (m.target.hasAttribute('data-edit')) arm(m.target); return; }
          m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.hasAttribute('data-edit')) arm(n); n.querySelectorAll('[data-edit]').forEach(arm); } });
        });
      }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-edit'] });
      doc.addEventListener('input', function (e) {
        var el = e.target.closest && e.target.closest('[data-edit]');
        if (el) { win.__ovr.texts[el.getAttribute('data-edit')] = el.innerHTML; }
        dirty();
      });

      doc.addEventListener('click', async function (e) {
        var a = e.target.closest && e.target.closest('a,summary,button');
        var img = e.target.closest && e.target.closest('[data-edit-img]');
        var lk = e.target.closest && e.target.closest('[data-edit-link]');
        if (a || img) e.preventDefault();
        if (lk) return editLink(lk);
        if (img) return editImage(img);
      }, true);
      doc.addEventListener('submit', function (e) { e.preventDefault(); }, true);
      setStatus();
    }

    async function editImage(img) {
      var alt = h('input', { id: 'alt', type: 'text', value: img.alt, maxlength: '300' });
      var note = h('p', { class: 'hint', text: 'Choosing a new picture replaces this one. You can also just change the description.' });
      var chosen = null;
      var pick = h('button', { class: 'btn', type: 'button', text: 'Choose a new picture', onclick: async function () {
        var u = await pickAndUpload(); if (u) { chosen = u; pick.textContent = 'New picture chosen ✓'; }
      } });
      var content = h('div', {}, h('div', { class: 'thumb', style: 'margin-bottom:14px' }, h('img', { src: img.src, alt: '' }), pick), note,
        field('alt', 'Describe the picture in a few words', alt, 'This is read aloud for people who cannot see it. Leave it empty only for a purely decorative picture.'));
      var ok = await modal({ title: 'Change this picture', content: content, actions: [{ label: 'Cancel', value: false }, { label: 'Done', kind: 'primary', value: true }] });
      if (!ok) return;
      if (chosen) { img.src = chosen; img.removeAttribute('srcset'); }
      img.alt = alt.value.trim();
      var w = img.ownerDocument.defaultView, ik = img.getAttribute('data-edit-img');
      if (w.__dflt && ('img:' + ik) in w.__dflt) w.__ovr.images[ik] = { src: img.getAttribute('src'), alt: img.alt };
      dirty();
    }

    async function editLink(a) {
      var n = labelNode(a);
      var txt = h('input', { id: 'lt', type: 'text', value: n ? n.nodeValue.trim() : '', maxlength: '120' });
      var dest = destPicker('lh', a.getAttribute('href') || '');
      var ok = await modal({ title: 'Change this button', content: h('div', {},
        field('lt', 'What the button says', txt),
        field('lh', 'Where it goes', dest.el, 'Pick a page or a part of a page, or choose to type a web address.')),
        actions: [{ label: 'Cancel', value: false }, { label: 'Done', kind: 'primary', value: true, validate: function () { return !txt.value.trim() ? 'Please type what the button should say.' : dest.error(); } }] });
      if (!ok) return;
      a.setAttribute('href', dest.value());
      if (n) n.nodeValue = txt.value.trim() + ' '; else a.insertBefore(a.ownerDocument.createTextNode(txt.value.trim() + ' '), a.firstChild);
      dirty();
    }

    frame.addEventListener('load', function () { try { if (/[?&]edit=1/.test(frame.contentWindow.location.search)) setup(); } catch (e) { toast('This page could not be opened for editing.', true); } });

    select.addEventListener('change', async function () {
      var want = select.value;
      if (!(await leave())) { select.value = S.page; return; }
      S.page = want; load();
    });
    btnSave.onclick = async function () { try { await S.saveDraft(); } catch (e) { toast(e.message, true); } };
    btnPub.onclick = async function () {
      var data = collect();
      if (!(await ask('Publish this page?', 'Your changes will show on your live site within a minute.', 'Publish'))) return;
      btnPub.disabled = true;
      try {
        await api('POST', 'publish', { page: S.page, data: data });
        S.dirty = false; S.unpublished = false; setStatus(); toast('Published! Your site is updated.');
      } catch (e) { toast(e.message, true); } finally { btnPub.disabled = false; }
    };
    btnVer.onclick = async function () {
      try {
        var v = (await api('GET', 'versions?page=' + encodeURIComponent(S.page))).versions;
        var list = h('ul', { class: 'vers' }, v.length ? v.map(function (x, i) {
          return h('li', {}, h('span', { text: new Date(x.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + (i === 0 ? '  (live now)' : '') }),
            i === 0 ? null : h('button', { class: 'btn small', type: 'button', text: 'Go back to this', onclick: async function () {
              if (!(await ask('Go back to this version?', 'This replaces what is live now. You can undo it by choosing a newer version again.', 'Go back'))) return;
              try { await api('POST', 'restore', { page: S.page, versionNo: x.versionNo }); document.querySelector('.veil').remove(); S.dirty = false; load(); toast('Restored.'); } catch (e) { toast(e.message, true); }
            } }));
        }) : [h('li', { text: 'Nothing has been published from the editor yet.' })]);
        modal({ title: 'Earlier versions of this page', content: list, actions: [{ label: 'Close', value: true }] });
      } catch (e) { toast(e.message, true); }
    };

    root.appendChild(h('div', { class: 'bar' }, h('label', { for: 'pagepick', class: 'label', text: 'Page:' }), select, h('span', { class: 'grow' }), status, btnVer, btnSave, btnPub));
    root.appendChild(h('div', { class: 'help', text: 'Click any text to type. Click a picture or a button to change it. Nothing goes live until you press Publish.' }));
    root.appendChild(frame);
    load();
  }

  // ---------- blog ----------
  var slugify = function (t) { return String(t).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); };
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  var nice = function (d) { var p = String(d).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); };

  var niceTime = function (iso) { return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }); };
  var toLocalInput = function (iso) { var d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  var ytId = function (v) {
    v = String(v || '').trim();
    if (/^[\w-]{11}$/.test(v)) return v;
    var m = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/i.exec(v);
    return m ? m[1] : '';
  };

  async function blogView(root) {
    var box = h('div', { class: 'scroll' });
    root.appendChild(box);
    S.dirty = false; S.saveDraft = null;
    var list;
    try { list = (await api('GET', 'posts')).posts; } catch (e) { box.appendChild(h('p', { class: 'err', text: e.message })); return; }
    var wrap = h('div', { class: 'wrapw' },
      h('h2', { text: 'Your blog posts' }),
      h('p', { text: 'Write a new post, or open one to change it. A post only shows on your site once you publish it.' }),
      h('button', { class: 'btn primary', type: 'button', text: 'Write a new post', onclick: function () { postForm(box, null); } }),
      h('ul', { class: 'posts' }, list.length ? list.map(function (p) {
        return h('li', { class: 'post' }, h('strong', { text: p.title || '(Untitled)' }),
          h('span', { class: 'pill' + (p.published ? '' : ' draft'), text: !p.published ? 'Draft' : (p.publishAt && Date.parse(p.publishAt) > Date.now() ? 'Scheduled for ' + niceTime(p.publishAt) : (p.hasChanges ? 'Live, with unpublished changes' : 'Live')) }),
          h('span', { class: 'hint', text: nice(p.date) }),
          h('button', { class: 'btn small', type: 'button', text: 'Open', onclick: function () { postForm(box, p.slug); } }));
      }) : [h('li', { class: 'post', text: 'No posts yet.' })]));
    box.appendChild(wrap);
  }

  async function postForm(box, slug) {
    var isNew = !slug, post = { title: '', category: 'Soul wisdom', date: today(), excerpt: '', image: '', imageAlt: '', caption: '', body: '', video: '' }, live = false, scheduledAt = '';
    if (!isNew) {
      try { var r = await api('GET', 'post?slug=' + encodeURIComponent(slug)); post = r.post; live = r.published; scheduledAt = r.publishAt || ''; } catch (e) { return toast(e.message, true); }
    }
    var isSched = Boolean(scheduledAt) && Date.parse(scheduledAt) > Date.now();
    if (isSched) live = false;
    var f = {
      title: h('input', { id: 'bt', type: 'text', value: post.title, maxlength: '160' }),
      category: h('input', { id: 'bc', type: 'text', value: post.category, maxlength: '40' }),
      date: h('input', { id: 'bd', type: 'date', value: post.date }),
      slug: h('input', { id: 'bs', type: 'text', value: slug || '', maxlength: '60', readonly: !isNew }),
      excerpt: h('textarea', { id: 'be', maxlength: '300' }),
      alt: h('input', { id: 'ba', type: 'text', value: post.imageAlt, maxlength: '300' }),
      caption: h('input', { id: 'bp', type: 'text', value: post.caption, maxlength: '200' }),
    };
    f.excerpt.value = post.excerpt;
    var slugTouched = !isNew;
    f.slug.addEventListener('input', function () { slugTouched = true; });
    f.title.addEventListener('input', function () { if (!slugTouched) f.slug.value = slugify(f.title.value); });

    var img = post.image;
    var thumb = h('img', { alt: '', src: img ? (/^(https?:|\/)/.test(img) ? img : '/' + img) : '', style: img ? '' : 'display:none' });
    var pickBtn = h('button', { class: 'btn', type: 'button', text: img ? 'Choose a different picture' : 'Choose a picture', onclick: async function () {
      var u = await pickAndUpload(); if (u) { img = u; thumb.src = u; thumb.style.display = ''; pickBtn.textContent = 'Choose a different picture'; markDirty(); }
    } });
    var rmBtn = h('button', { class: 'btn small', type: 'button', text: 'Remove picture', onclick: function () { img = ''; thumb.style.display = 'none'; markDirty(); } });

    var kind = post.video ? 'video' : (post.image ? 'photo' : 'none');
    var kindSel = h('select', { id: 'bk' }, h('option', { value: 'none', text: 'No picture or video' }), h('option', { value: 'photo', text: 'A photo' }), h('option', { value: 'video', text: 'A YouTube video' }));
    kindSel.value = kind;
    var vurl = h('input', { id: 'bv', type: 'text', placeholder: 'https://www.youtube.com/watch?v=...', value: post.video ? 'https://www.youtube.com/' + (post.videoShort ? 'shorts/' : 'watch?v=') + post.video : '' });
    var vthumb = h('img', { alt: '', style: 'display:none' });
    var vnote = h('p', { class: 'hint', text: 'Paste the address of your video from YouTube. It plays right on your post.' });
    function vupdate() {
      var id = ytId(vurl.value);
      vthumb.style.display = id ? '' : 'none';
      if (id) vthumb.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
      vnote.textContent = !vurl.value.trim() ? 'Paste the address of your video from YouTube. It plays right on your post.' : (id ? 'Got it. This video will play on your post.' : 'That does not look like a YouTube address yet.');
    }
    vurl.addEventListener('input', function () { vupdate(); markDirty(); });
    var photoPanel = h('div', {}, h('div', { class: 'thumb' }, thumb, pickBtn, rmBtn), h('div', { style: 'margin-top:14px' }, field('ba', 'Describe the photo', f.alt, 'A few words, for people who cannot see it.')));
    var videoPanel = h('div', {}, field('bv', 'YouTube address', vurl, null), h('div', { class: 'thumb' }, vthumb), vnote);
    function showKind() { kind = kindSel.value; photoPanel.hidden = kind !== 'photo'; videoPanel.hidden = kind !== 'video'; }
    kindSel.addEventListener('change', function () { showKind(); markDirty(); });
    showKind(); vupdate();

    var rt = h('div', { class: 'rt', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Post text', spellcheck: 'true' });
    rt.innerHTML = post.body || '<p><br></p>';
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
    
    // Tidies spacing: removes empty paragraphs, turns stray line breaks into spaces, joins words back together
    function tidy() {
      var html = rt.innerHTML.replace(/<p>([\s\S]*?)<\/p>/g, function (m, inner) {
        return inner.split(/(?:\s*<br\s*\/?>\s*){2,}/).map(function (x) { return x.replace(/\s*<br\s*\/?>\s*/g, ' ').replace(/&nbsp;/g, ' ').trim(); }).filter(function (x) { return x.replace(/<[^>]*>/g, '').trim(); }).map(function (x) { return '<p>' + x + '</p>'; }).join('');
      }).replace(/<div>([\s\S]*?)<\/div>/g, '<p>$1</p>');
      rt.innerHTML = html || '<p><br></p>';
    }
    if (post.body) { rt.innerHTML = wrapLoose(rt.innerHTML).replace(/<p>(?:\s|<br>|&nbsp;)*<\/p>/g, '').replace(/([^\s.!?:"\u201d>])\s*<br>\s*/g, '$1 '); }
    var cmd = function (c, v) { rt.focus(); document.execCommand(c, false, v); markDirty(); };
    var tool = function (label, title, fn) { return h('button', { type: 'button', title: title, 'aria-label': title, text: label, onmousedown: function (e) { e.preventDefault(); }, onclick: fn }); };
    var tools = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Formatting' },
      tool('B', 'Bold', function () { cmd('bold'); }), tool('I', 'Italic', function () { cmd('italic'); }),
      tool('Heading', 'Heading', function () { cmd('formatBlock', 'h2'); }), tool('Subheading', 'Smaller heading', function () { cmd('formatBlock', 'h3'); }),
      tool('Paragraph', 'Normal paragraph', function () { cmd('formatBlock', 'p'); }),
      tool('• List', 'Bulleted list', function () { cmd('insertUnorderedList'); }), tool('1. List', 'Numbered list', function () { cmd('insertOrderedList'); }),
      tool('Quote', 'Quote', function () { cmd('formatBlock', 'blockquote'); }),
      tool('Link', 'Add a link to the selected words', async function () {
        var sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return toast('First select the words you want to turn into a link.', true);
        var range = sel.getRangeAt(0).cloneRange();
        var dest = destPicker('lu', '');
        var ok = await modal({ title: 'Add a link', content: field('lu', 'Where should it go?', dest.el), actions: [{ label: 'Cancel', value: false }, { label: 'Add link', kind: 'primary', value: true, validate: function () { return dest.error(); } }] });
        if (!ok) return;
        rt.focus(); sel.removeAllRanges(); sel.addRange(range); var lu = dest.value(); if (!/^(https?:|mailto:|tel:|\/)/i.test(lu)) lu = '/' + lu; document.execCommand('createLink', false, lu); markDirty();
      }),
      tool('Remove link', 'Remove link', function () { cmd('unlink'); }),
      tool('Fix spacing', 'Remove extra blank lines and broken lines', function () { tidy(); markDirty(); toast('Spacing tidied up.'); }),
      tool('Button', 'Add a button', async function () {
        var sel = getSelection(), range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
        var label = h('input', { id: 'btl', type: 'text', maxlength: '60', value: sel && !sel.isCollapsed ? sel.toString().slice(0, 60) : '' });
        var dest = destPicker('bth', '');
        var ok = await modal({ title: 'Add a button', content: h('div', {}, field('btl', 'What the button says', label, 'For example: Book a reading'), field('bth', 'Where it goes', dest.el, 'Pick a page or a part of a page, or choose to type a web address.')),
          actions: [{ label: 'Cancel', value: false }, { label: 'Add button', kind: 'primary', value: true, validate: function () {
            if (!label.value.trim()) return 'Please type what the button should say.';
            return dest.error();
          } }] });
        if (!ok) return;
        var u = dest.value(); if (!/^(https?:|mailto:|tel:|\/)/i.test(u)) u = '/' + u;
        rt.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); }
        var e = function (t) { return t.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        document.execCommand('insertHTML', false, '<p><a class="btn btn-primary" href="' + e(u) + '" contenteditable="false">' + e(label.value.trim()) + '</a></p><p><br></p>'); markDirty();
      }));
    rt.addEventListener('input', markDirty);
    rt.addEventListener('paste', function (e) {
      e.preventDefault();
      var t = (e.clipboardData || window.clipboardData).getData('text/plain');
      var esc = function (s) { return s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
      // blank lines start a new paragraph; single line breaks inside a paragraph are just where the source wrapped, so they become spaces
      document.execCommand('insertHTML', false, t.replace(/\r/g, '').split(/\n\s*\n+/).map(function (p) { return p.replace(/\s*\n\s*/g, ' ').trim(); }).filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''));
    });

    function markDirty() { S.dirty = true; S.saveDraft = save; stat.textContent = 'You have changes'; stat.className = 'status dirty'; }
    var stat = h('span', { class: 'status', text: isNew ? 'New post' : (live ? 'Live' : 'Draft') });
    ['title', 'category', 'date', 'excerpt', 'alt', 'caption'].forEach(function (k) { f[k].addEventListener('input', markDirty); });

    function gather() { return { title: f.title.value.trim(), category: f.category.value.trim(), date: f.date.value, excerpt: f.excerpt.value.trim(), image: kind === 'photo' ? img : '', imageAlt: kind === 'photo' ? f.alt.value.trim() : '', video: kind === 'video' ? vurl.value.trim() : '', caption: kind === 'none' ? '' : f.caption.value.trim(), body: rt.innerHTML }; }
    var currentSlug = slug;
    async function save() {
      var s = (f.slug.value || slugify(f.title.value)).trim();
      if (!s) throw new Error('Please add a title first.');
      await api('PUT', 'post', { slug: s, isNew: !currentSlug, data: gather() });
      currentSlug = s; f.slug.readOnly = true; S.dirty = false; stat.textContent = 'Draft saved'; stat.className = 'status';
    }

    var whenSel = h('select', { id: 'bw' }, h('option', { value: 'now', text: 'Right away' }), h('option', { value: 'later', text: 'At a date and time I choose' }));
    var whenAt = h('input', { id: 'bwt', type: 'datetime-local', value: isSched ? toLocalInput(scheduledAt) : '' });
    var whenBox = h('div', { class: 'field' }, h('label', { for: 'bw', text: 'When should it go live?' }), whenSel, whenAt, h('p', { class: 'hint', text: 'Pick a future date and time and your post appears on its own then. Times are in your own time zone.' }));
    whenSel.value = isSched ? 'later' : 'now';
    var pubBtn;
    function showWhen() {
      whenAt.hidden = whenSel.value !== 'later';
      if (pubBtn) pubBtn.textContent = whenSel.value === 'later' ? (isSched ? 'Update the schedule' : 'Schedule post') : (live ? 'Publish my changes' : 'Publish post');
    }
    whenSel.addEventListener('change', showWhen);
    whenBox.hidden = live;

    async function publishNow() {
      try {
        var at = '';
        if (!live && whenSel.value === 'later') {
          if (!whenAt.value) throw new Error('Please choose the date and time.');
          var t = new Date(whenAt.value);
          if (!(t.getTime() > Date.now() + 60000)) throw new Error('Please choose a time in the future.');
          at = t.toISOString();
          f.date.value = whenAt.value.slice(0, 10);
        }
        await save();
        await api('POST', 'post-publish', { slug: currentSlug, data: gather(), publishAt: at });
        if (at) { toast('Scheduled for ' + niceTime(at) + '.'); }
        else { live = true; toast('Published! Your post is live.'); stat.textContent = 'Live'; }
        var go = await modal({ title: at ? 'Your post is scheduled' : 'Your post is live', content: h('p', { text: at ? 'It will appear on your site on ' + niceTime(at) + '. You can change or cancel this any time before then.' : 'It can take up to a minute to show on your site.' }), actions: at ? [{ label: 'Back to my posts', kind: 'primary', value: 'back' }] : [{ label: 'Back to my posts', value: 'back' }, { label: 'View the post', kind: 'primary', value: 'view' }] });
        if (go === 'view') window.open('/blog/' + currentSlug, '_blank');
        box.parentNode.innerHTML = ''; S.dirty = false; blogView(document.querySelector('.work'));
      } catch (e) { toast(e.message, true); }
    }

    async function preview() {
      var fr = h('iframe', { title: 'Preview', src: '/blog-post?preview=1' });
      fr.addEventListener('load', function () { try { fr.contentWindow.renderPost(Object.assign({ readMin: Math.max(1, Math.round(rt.textContent.split(/\s+/).filter(Boolean).length / 200)) }, gather())); } catch (e) { /* ignore */ } });
      modal({ title: 'Preview (not published)', wide: true, content: fr, actions: [{ label: 'Close preview', value: true }] });
    }

    var actions = h('div', { class: 'actions sticky' },
      h('button', { class: 'btn', type: 'button', text: 'Save draft', onclick: async function () { try { await save(); toast('Draft saved.'); } catch (e) { toast(e.message, true); } } }),
      h('button', { class: 'btn', type: 'button', text: 'Preview', onclick: preview }),
      (pubBtn = h('button', { class: 'btn primary', type: 'button', text: live ? 'Publish my changes' : 'Publish post', onclick: publishNow })),
      (live || isSched) ? h('button', { class: 'btn', type: 'button', text: isSched ? 'Cancel the schedule' : 'Take it off my site', onclick: async function () {
        if (!(await ask(isSched ? 'Cancel the schedule?' : 'Take this post off your site?', 'It goes back to being a draft. You can publish it again any time.', isSched ? 'Cancel schedule' : 'Take it off'))) return;
        try { await api('POST', 'post-unpublish', { slug: currentSlug }); live = false; isSched = false; toast('The post is now a draft.'); S.dirty = false; box.parentNode.innerHTML = ''; blogView(document.querySelector('.work')); } catch (e) { toast(e.message, true); }
      } }) : null,
      !isNew ? h('button', { class: 'btn danger', type: 'button', text: 'Delete', onclick: async function () {
        if (!(await ask('Delete this post?', 'It disappears from your site and from this list.', 'Delete', true))) return;
        try { await api('POST', 'post-delete', { slug: currentSlug }); S.dirty = false; toast('Deleted.'); box.parentNode.innerHTML = ''; blogView(document.querySelector('.work')); } catch (e) { toast(e.message, true); }
      } }) : null);

    box.innerHTML = '';
    box.appendChild(h('div', { class: 'wrapw' },
      h('button', { class: 'btn small', type: 'button', text: '← All posts', onclick: async function () { if (await leave()) { box.parentNode.innerHTML = ''; blogView(document.querySelector('.work')); } } }),
      h('div', { style: 'display:flex;gap:12px;align-items:center;margin:14px 0 8px' }, h('h2', { text: isNew ? 'New post' : 'Edit post' }), stat),
      field('bt', 'Title', f.title),
      h('div', { class: 'row' }, field('bc', 'Topic', f.category, 'A short label above the title, like Soul wisdom.'), field('bd', 'Date shown on the post', f.date)),
      field('be', 'Short summary', f.excerpt, 'One or two sentences. This shows on the blog page.'),
      field('bk', 'Picture or video (optional)', kindSel),
      photoPanel, videoPanel,
      field('bp', 'Caption under it (optional)', f.caption),
      h('div', { class: 'field' }, h('span', { class: 'label', text: 'Your post' }), h('div', {}, tools, rt)),
      field('bs', 'Web address', f.slug, 'Made from your title. It cannot be changed after the first save.'),
      whenBox,
      actions));
    showWhen();
  }

  boot();
})();
