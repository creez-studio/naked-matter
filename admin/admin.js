/* naked matter — website editor.
   Reads and writes content/site.json and images/works/ in the GitHub repo
   creez-studio/naked-matter. One "Save & publish" = one commit; GitHub Pages
   then rebuilds the site (about a minute). */
(function () {
  'use strict';

  var REPO = 'creez-studio/naked-matter';
  var BRANCH = 'main';
  var FILE = 'content/site.json';
  var SITE_URL = 'https://creez-studio.github.io/naked-matter/';
  var RESERVED = ['top', 'studio', 'work', 'work-rows', 'projects', 'craft', 'contact'];
  var MAX_SIDE = 2400;
  var LAYOUTS = {
    gallery: { name: 'Dark gallery', note: 'Big title, photos in a grid with numbered captions.' },
    side: { name: 'Light, text beside photos', note: 'Text stays on the left, photos on the right.' },
    story: { name: 'Laterite story', note: 'A big question, photos with italic lines, a closing sentence.' }
  };
  var CATS = [['architecture', 'Architecture'], ['interior', 'Interior'], ['landscaping', 'Landscaping']];
  function catNames(w) {
    return CATS.filter(function (c) { return w.categories.indexOf(c[0]) >= 0; }).map(function (c) { return c[1]; }).join(', ') || 'No category';
  }

  var S = {
    token: null, demo: false, site: null, saved: '', loadedSha: null, commitSha: null,
    sel: 'page', pending: {}, dirty: false, busy: false
  };

  function $(sel, el) { return (el || document).querySelector(sel); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function slugify(t) {
    return String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  function uniqueId(base, self) {
    base = slugify(base) || 'work';
    var id = base, n = 2;
    while (RESERVED.indexOf(id) > -1 || S.site.works.some(function (w) { return w !== self && w.id === id; })) {
      id = base + '-' + n++;
    }
    return id;
  }
  function coverOf(w) {
    for (var i = 0; i < w.images.length; i++) if (w.images[i].cover) return w.images[i];
    return w.images[0] || null;
  }
  function curWork() { return typeof S.sel === 'number' ? S.site.works[S.sel] : null; }

  /* ---------- feedback ---------- */
  function toast(msg, kind) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'show ' + (kind || '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = ''; }, kind === 'err' ? 10000 : 5000);
  }
  function status(msg) { $('#status').textContent = msg || ''; }
  function setDirty(v) { S.dirty = v; $('#dirty').hidden = !v; }
  function setBusy(v) { S.busy = v; $('#busy').hidden = !v; $('#save').disabled = v; }

  /* ---------- GitHub ---------- */
  function explain(code, msg) {
    if (code === 401) return 'GitHub did not accept this token. It may be mistyped or expired.';
    if (code === 403 || code === 404) return 'This token cannot change creez-studio/naked-matter. Give it access to that repository with Contents: Read and write.';
    if (code === 409 || code === 422) return 'GitHub refused the update (' + (msg || code) + '). Reload the editor and try again.';
    return 'GitHub error ' + code + (msg ? ': ' + msg : '');
  }
  function gh(path, opt) {
    opt = opt || {};
    var h = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Authorization': 'Bearer ' + S.token
    };
    if (opt.body) h['Content-Type'] = 'application/json';
    return fetch('https://api.github.com' + path, {
      method: opt.method || 'GET', headers: h, cache: 'no-store',
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.status === 204) return null;
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(explain(r.status, j.message)); e.status = r.status; throw e; }
        return j;
      });
    }, function () {
      throw new Error('Could not reach GitHub. Check your internet connection.');
    });
  }
  function b64decode(s) {
    var bin = atob(s.replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* ---------- content ---------- */
  function normalize(site) {
    site.heroImage = site.heroImage || { src: '', alt: '' };
    site.studioImage = site.studioImage || { src: '', alt: '', caption: '' };
    site.works = site.works || [];
    site.works.forEach(function (w) {
      ['id', 'title', 'summary', 'place', 'matter', 'headline', 'description', 'closing'].forEach(function (k) {
        if (w[k] == null) w[k] = '';
      });
      if (!LAYOUTS[w.layout]) w.layout = 'gallery';
      w.categories = Array.isArray(w.categories) ? w.categories.filter(function (c) { return CATS.some(function (k) { return k[0] === c; }); }) : [];
      if (!w.categories.length) w.categories = ['architecture'];
      w.hidden = !!w.hidden;
      w.images = (w.images || []).map(function (im) {
        return { src: im.src || '', caption: im.caption || '', alt: im.alt || '', cover: !!im.cover };
      });
    });
    return site;
  }
  function clean(site) {
    return JSON.parse(JSON.stringify(site, function (k, v) {
      if (k.charAt(0) === '_') return undefined;
      if (k === 'cover' && v === false) return undefined;
      return v;
    }));
  }
  function thumb(src) {
    if (!src) return '';
    if (src.indexOf('pending:') === 0) { var p = S.pending[src.slice(8)]; return p ? p.dataUrl : ''; }
    if (/^https?:/.test(src)) return src;
    if (S.demo || !S.commitSha) return '../' + src;
    return 'https://raw.githubusercontent.com/' + REPO + '/' + S.commitSha + '/' + src.split('/').map(encodeURIComponent).join('/');
  }

  async function load() {
    status('Loading…');
    if (S.demo) {
      var r = await fetch('../' + FILE, { cache: 'no-store' });
      if (!r.ok) throw new Error('Could not load the content file.');
      S.site = normalize(await r.json());
    } else {
      var ref = await gh('/repos/' + REPO + '/git/ref/heads/' + BRANCH);
      S.commitSha = ref.object.sha;
      var f = await gh('/repos/' + REPO + '/contents/' + FILE + '?ref=' + S.commitSha);
      S.loadedSha = f.sha;
      S.site = normalize(JSON.parse(b64decode(f.content)));
    }
    S.saved = JSON.stringify(clean(S.site));
    S.pending = {};
    setDirty(false);
    status(S.demo ? '' : 'Showing the live content');
  }

  /* ---------- photos ---------- */
  async function readImage(file) {
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name)) {
      throw new Error(file.name + ' is not a photo.');
    }
    var src;
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      src = await new Promise(function (res, rej) {
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { rej(new Error('Could not read ' + file.name + '. Save it as a JPEG and try again.')); };
        im.src = URL.createObjectURL(file);
      });
    }
    var w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    var k = Math.min(1, MAX_SIDE / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    var dataUrl = c.toDataURL('image/jpeg', 0.85);
    var id = uid();
    S.pending[id] = { dataUrl: dataUrl, base64: dataUrl.split(',')[1], name: file.name };
    return 'pending:' + id;
  }
  async function addFiles(files) {
    var w = curWork(); if (!w || !files.length) return;
    status('Preparing ' + files.length + (files.length > 1 ? ' photos…' : ' photo…'));
    var added = 0;
    for (var i = 0; i < files.length; i++) {
      try {
        var src = await readImage(files[i]);
        w.images.push({ src: src, caption: '', alt: '', cover: false });
        added++;
      } catch (e) { toast(e.message, 'err'); }
    }
    status('');
    if (added) { setDirty(true); renderList(); renderEditor(); toast(added + (added > 1 ? ' photos added.' : ' photo added.') + ' They go online when you publish.'); }
  }

  /* ---------- sidebar ---------- */
  function renderList() {
    var works = S.site.works;
    $('#work-list').innerHTML = works.map(function (w, i) {
      var c = coverOf(w), t = thumb(c && c.src);
      return '<li><button type="button" class="wl-item' + (S.sel === i ? ' on' : '') + '" data-sel="' + i + '" aria-current="' + (S.sel === i) + '">' +
        (t ? '<img src="' + esc(t) + '" alt="">' : '<span class="ph0"></span>') +
        '<span class="wl-text"><span class="wl-title">' + esc(w.title || 'Untitled work') + '</span>' +
        '<span class="wl-sub">' + pad(i + 1) + ' · ' + esc(catNames(w)) + (w.hidden ? ' · hidden' : '') + '</span></span></button>' +
        '<span class="wl-move">' +
        '<button type="button" class="ic" data-move="' + i + '" data-dir="-1" aria-label="Move ' + esc(w.title || 'work') + ' up"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="ic" data-move="' + i + '" data-dir="1" aria-label="Move ' + esc(w.title || 'work') + ' down"' + (i === works.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '</span></li>';
    }).join('');
    var nav = $('#nav-page');
    nav.classList.toggle('on', S.sel === 'page');
    var ht = thumb(S.site.heroImage.src);
    nav.querySelector('.ph0, img').outerHTML = ht ? '<img src="' + esc(ht) + '" alt="" style="width:52px;height:40px;object-fit:cover;border-radius:6px;flex:none">' : '<span class="ph0"></span>';
  }

  /* ---------- editor ---------- */
  function field(key, label, val, o) {
    o = o || {};
    var input = o.area
      ? '<textarea data-field="' + key + '" rows="' + (o.rows || 5) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>' + esc(val) + '</textarea>'
      : '<input type="text" data-field="' + key + '" value="' + esc(val) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.req ? ' required' : '') + '>';
    if (o.prefix) input = '<span class="prefix"><span>' + esc(o.prefix) + '</span>' + input + '</span>';
    return '<label class="f"><span>' + esc(label) + '</span>' + input + (o.help ? '<small>' + esc(o.help) + '</small>' : '') + '</label>';
  }

  function imageCard(im, j, w) {
    var isCover = coverOf(w) === im, isNew = im.src.indexOf('pending:') === 0, t = thumb(im.src);
    return '<figure class="im" data-i="' + j + '">' +
      '<div class="im-ph">' + (t ? '<img src="' + esc(t) + '" alt="' + esc(im.alt) + '" loading="lazy">' : '') +
      (isCover ? '<span class="badge">Cover</span>' : '') + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
      '<div class="im-body">' +
      '<label class="f"><span>Caption (shown on the site)</span><input type="text" data-img="caption" data-i="' + j + '" value="' + esc(im.caption) + '"></label>' +
      '<label class="f"><span>Describe the photo (for screen readers)</span><input type="text" data-img="alt" data-i="' + j + '" value="' + esc(im.alt) + '"></label>' +
      '<div class="im-actions">' +
      '<button type="button" class="btn sm ghost" data-act="cover" data-i="' + j + '" aria-pressed="' + isCover + '"' + (isCover ? ' disabled' : '') + '>Make cover</button>' +
      '<label class="btn sm ghost">Replace<input type="file" accept="image/*" data-act="replace" data-i="' + j + '" hidden></label>' +
      '<span class="sp"></span>' +
      '<button type="button" class="ic" data-act="img-move" data-dir="-1" data-i="' + j + '" aria-label="Move photo ' + (j + 1) + ' earlier"' + (j === 0 ? ' disabled' : '') + '>←</button>' +
      '<button type="button" class="ic" data-act="img-move" data-dir="1" data-i="' + j + '" aria-label="Move photo ' + (j + 1) + ' later"' + (j === w.images.length - 1 ? ' disabled' : '') + '>→</button>' +
      '<button type="button" class="btn sm danger" data-act="img-remove" data-i="' + j + '">Remove</button>' +
      '</div></div></figure>';
  }

  function workHTML(w, i) {
    var cats = CATS.map(function (c) {
      return '<label class="check"><input type="checkbox" data-cat="' + c[0] + '"' + (w.categories.indexOf(c[0]) >= 0 ? ' checked' : '') + '> ' + c[1] + '</label>';
    }).join('');
    return '<div class="ed-head"><div><p class="kicker">Work ' + pad(i + 1) + (w.hidden ? ' · hidden on the website' : '') + '</p>' +
      '<h1 class="serif" id="ed-title">' + esc(w.title || 'Untitled work') + '</h1></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px"><a class="btn ghost sm" href="' + SITE_URL + 'project.html?id=' + esc(w.id) + '" target="_blank" rel="noopener">View on website</a>' +
      '<button type="button" class="btn danger sm" data-act="delete-work">Delete work</button></div></div>' +

      '<section class="card"><h2 class="serif">Text</h2>' +
      '<div class="grid2">' +
      field('title', 'Title', w.title, { req: true, ph: 'e.g. ram earth' }) +
      field('summary', 'Short line under the title', w.summary, { ph: 'e.g. House under the canopy' }) +
      field('place', 'Place', w.place, { ph: 'e.g. Kanhangad, Kasaragod' }) +
      field('matter', 'Materials', w.matter, { ph: 'e.g. Stone, brick, timber' }) +
      '</div>' +
      field('headline', 'Headline (optional)', w.headline, { ph: 'e.g. Why build new when the old still works?' }) +
      field('description', 'Description', w.description, { area: true, rows: 5 }) +
      field('closing', 'Closing line (optional)', w.closing, { ph: 'e.g. This story doesn’t end with one building.' }) +
      '<div class="grid2">' +
      field('id', 'Link name', w.id, { prefix: '…/project.html?id=', help: 'Lowercase letters, numbers and dashes. Made from the title.' }) +
      '<label class="check" style="align-self:end"><input type="checkbox" data-field="hidden"' + (w.hidden ? ' checked' : '') + '> Hide this work on the website</label>' +
      '</div></section>' +

      '<section class="card"><h2 class="serif">Category</h2><p class="hint">Choose where this project shows under Projects. Tick more than one if it fits.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:12px 28px">' + cats + '</div></section>' +

      '<section class="card"><h2 class="serif">Photos</h2>' +
      '<p class="hint">Drag photos in, or use Add photos. Large photos are resized for the web. The cover photo shows first on the project card and page; this order is the slideshow order.</p>' +
      '<div class="drop" data-drop="">' +
      (w.images.length ? '<div class="imgs">' + w.images.map(function (im, j) { return imageCard(im, j, w); }).join('') + '</div>'
        : '<div class="empty">No photos yet. Drop them here.</div>') +
      '<div><label class="btn">+ Add photos<input type="file" accept="image/*" multiple data-act="add-files" hidden></label></div>' +
      '</div></section>';
  }

  function pageCard(key, title, note, withCaption) {
    var im = S.site[key], t = thumb(im.src), isNew = im.src.indexOf('pending:') === 0;
    return '<figure class="im">' +
      '<div class="im-ph" style="aspect-ratio:16/9">' + (t ? '<img src="' + esc(t) + '" alt="' + esc(im.alt) + '">' : '') + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
      '<div class="im-body"><h2 class="serif" style="font-size:24px;margin:0">' + esc(title) + '</h2><p class="hint" style="margin:0">' + esc(note) + '</p>' +
      (withCaption ? '<label class="f"><span>Caption</span><input type="text" data-page="' + key + '" data-pf="caption" value="' + esc(im.caption || '') + '"></label>' : '') +
      '<label class="f"><span>Describe the photo (for screen readers)</span><input type="text" data-page="' + key + '" data-pf="alt" value="' + esc(im.alt) + '"></label>' +
      '<div class="im-actions"><label class="btn sm">Replace photo<input type="file" accept="image/*" data-act="replace-page" data-key="' + key + '" hidden></label></div>' +
      '</div></figure>';
  }
  function pageHTML() {
    return '<div class="ed-head"><div><p class="kicker">Page</p><h1 class="serif">Page photos</h1></div></div>' +
      '<section class="card"><div class="page-imgs">' +
      pageCard('heroImage', 'Hero photo', 'The big photo behind “naked matter.” at the top of the page.', false) +
      pageCard('studioImage', 'Studio photo', 'The wide photo on the About Us page.', true) +
      '</div></section>';
  }

  function renderEditor() {
    var ed = $('#editor');
    if (S.sel === 'page') { ed.innerHTML = pageHTML(); return; }
    var w = curWork();
    if (!w) { S.sel = 'page'; return renderEditor(); }
    ed.innerHTML = workHTML(w, S.sel);
  }
  function select(sel) {
    S.sel = sel; renderList(); renderEditor(); window.scrollTo(0, 0);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, a');
    if (!t || S.busy) return;
    var w = curWork();

    if (t.dataset.sel != null) { select(t.dataset.sel === 'page' ? 'page' : +t.dataset.sel); return; }

    if (t.dataset.move != null) {
      var a = +t.dataset.move, b = a + (+t.dataset.dir), ws = S.site.works;
      if (b < 0 || b >= ws.length) return;
      var tmp = ws[a]; ws[a] = ws[b]; ws[b] = tmp;
      if (S.sel === a) S.sel = b; else if (S.sel === b) S.sel = a;
      setDirty(true); renderList(); renderEditor();
      return;
    }

    if (t.id === 'add-work') {
      var nw = { id: uniqueId('new-work'), title: '', summary: '', place: '', matter: '', layout: 'side', categories: ['architecture'], headline: '', description: '', closing: '', hidden: false, images: [], _autoId: true };
      S.site.works.push(nw);
      setDirty(true);
      select(S.site.works.length - 1);
      var ti = $('[data-field=title]'); if (ti) ti.focus();
      return;
    }

    var act = t.dataset.act, j = +t.dataset.i;
    if (act === 'delete-work' && w) {
      if (!confirm('Delete “' + (w.title || 'Untitled work') + '”? It disappears from the website when you publish.')) return;
      S.site.works.splice(S.sel, 1);
      setDirty(true);
      select(S.site.works.length ? Math.max(0, S.sel - 1) : 'page');
      toast('Work deleted. Publish to remove it from the website.');
    } else if (act === 'cover' && w) {
      w.images.forEach(function (im, k) { im.cover = k === j; });
      setDirty(true); renderList(); renderEditor();
    } else if (act === 'img-move' && w) {
      var k2 = j + (+t.dataset.dir);
      if (k2 < 0 || k2 >= w.images.length) return;
      var x = w.images[j]; w.images[j] = w.images[k2]; w.images[k2] = x;
      setDirty(true); renderList(); renderEditor();
    } else if (act === 'img-remove' && w) {
      if (!confirm('Remove this photo from “' + (w.title || 'this work') + '”?')) return;
      w.images.splice(j, 1);
      setDirty(true); renderList(); renderEditor();
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target, w = curWork();
    if (t.dataset.field && w && t.type !== 'radio' && t.type !== 'checkbox') {
      var k = t.dataset.field;
      w[k] = t.value;
      if (k === 'title') {
        if (w._autoId) {
          w.id = uniqueId(t.value || 'new-work', w);
          var idIn = $('[data-field=id]'); if (idIn) idIn.value = w.id;
        }
        $('#ed-title').textContent = t.value || 'Untitled work';
        renderList();
      }
      if (k === 'id') w._autoId = false;
      setDirty(true);
    } else if (t.dataset.img && w) {
      w.images[+t.dataset.i][t.dataset.img] = t.value;
      setDirty(true);
    } else if (t.dataset.page) {
      S.site[t.dataset.page][t.dataset.pf] = t.value;
      setDirty(true);
    }
  });

  document.addEventListener('change', async function (e) {
    var t = e.target, w = curWork();
    if (t.dataset.field === 'id' && w) {
      w.id = uniqueId(t.value || w.title, w); t.value = w.id; setDirty(true);
    } else if (t.dataset.field === 'layout' && w) {
      w.layout = t.value; setDirty(true); renderList(); renderEditor();
    } else if (t.dataset.cat && w) {
      var on = Array.prototype.filter.call(document.querySelectorAll('[data-cat]'), function (x) { return x.checked; }).map(function (x) { return x.dataset.cat; });
      if (!on.length) { t.checked = true; toast('A project needs at least one category.', 'err'); return; }
      w.categories = on; setDirty(true); renderList();
    } else if (t.dataset.field === 'hidden' && w) {
      w.hidden = t.checked; setDirty(true); renderList(); renderEditor();
    } else if (t.dataset.act === 'add-files') {
      await addFiles(Array.prototype.slice.call(t.files));
    } else if (t.dataset.act === 'replace' && w && t.files[0]) {
      try {
        w.images[+t.dataset.i].src = await readImage(t.files[0]);
        setDirty(true); renderList(); renderEditor(); toast('Photo replaced. It goes online when you publish.');
      } catch (err) { toast(err.message, 'err'); }
    } else if (t.dataset.act === 'replace-page' && t.files[0]) {
      try {
        S.site[t.dataset.key].src = await readImage(t.files[0]);
        setDirty(true); renderList(); renderEditor(); toast('Photo replaced. It goes online when you publish.');
      } catch (err) { toast(err.message, 'err'); }
    }
  });

  // drag & drop photos onto the Photos card
  document.addEventListener('dragover', function (e) {
    var d = e.target.closest && e.target.closest('[data-drop]');
    if (d) { e.preventDefault(); d.classList.add('over'); }
  });
  document.addEventListener('dragleave', function (e) {
    var d = e.target.closest && e.target.closest('[data-drop]');
    if (d && !d.contains(e.relatedTarget)) d.classList.remove('over');
  });
  document.addEventListener('drop', function (e) {
    var d = e.target.closest && e.target.closest('[data-drop]');
    if (!d) return;
    e.preventDefault(); d.classList.remove('over');
    addFiles(Array.prototype.slice.call(e.dataTransfer.files || []));
  });

  window.addEventListener('beforeunload', function (e) {
    if (S.dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- save & publish ---------- */
  function validate() {
    var ids = {};
    for (var i = 0; i < S.site.works.length; i++) {
      var w = S.site.works[i], label = 'Work ' + pad(i + 1);
      if (!w.title.trim()) return label + ' needs a title.';
      if (!w.id) return '“' + w.title + '” needs a link name.';
      if (ids[w.id]) return 'Two works use the link name “' + w.id + '”. Change one of them.';
      ids[w.id] = 1;
      if (!w.hidden && !w.images.length) return 'Add at least one photo to “' + w.title + '”, or hide it.';
    }
    if (!S.site.heroImage.src) return 'The hero photo is missing.';
    return '';
  }

  async function save() {
    if (S.busy) return;
    var problem = validate();
    if (problem) { toast(problem, 'err'); return; }
    if (S.demo) { toast('Demo mode: nothing was saved. Sign in with your GitHub token to publish.'); return; }
    if (!S.dirty) { toast('Nothing has changed since the last publish.'); return; }

    setBusy(true);
    try {
      status('Checking the latest version…');
      var ref = await gh('/repos/' + REPO + '/git/ref/heads/' + BRANCH), head = ref.object.sha;
      var commit = await gh('/repos/' + REPO + '/git/commits/' + head);
      var cur = await gh('/repos/' + REPO + '/contents/' + FILE + '?ref=' + head);
      if (cur.sha !== S.loadedSha &&
          !confirm('The website content was changed somewhere else after you opened the editor. Publish your version anyway? Those other changes would be replaced.')) {
        status(''); return;
      }

      var out = clean(S.site), uploads = {};
      function mapImg(im, prefix) {
        if (im && im.src && im.src.indexOf('pending:') === 0) {
          var pid = im.src.slice(8);
          if (!uploads[pid]) uploads[pid] = 'images/works/' + (slugify(prefix) || 'photo') + '-' + pid + '.jpg';
          im.src = uploads[pid];
        }
      }
      mapImg(out.heroImage, 'hero');
      mapImg(out.studioImage, 'studio');
      out.works.forEach(function (w) { w.images.forEach(function (im) { mapImg(im, w.id); }); });

      var entries = [], pids = Object.keys(uploads);
      for (var n = 0; n < pids.length; n++) {
        status('Uploading photo ' + (n + 1) + ' of ' + pids.length + '…');
        var blob = await gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: { content: S.pending[pids[n]].base64, encoding: 'base64' } });
        entries.push({ path: uploads[pids[n]], mode: '100644', type: 'blob', sha: blob.sha });
      }

      // remove photos this editor uploaded earlier that nothing uses any more
      var used = {};
      [out.heroImage, out.studioImage].forEach(function (im) { if (im && im.src) used[im.src] = 1; });
      out.works.forEach(function (w) { w.images.forEach(function (im) { used[im.src] = 1; }); });
      var tree = await gh('/repos/' + REPO + '/git/trees/' + commit.tree.sha + '?recursive=1');
      if (!tree.truncated) {
        tree.tree.forEach(function (t) {
          if (t.type === 'blob' && t.path.indexOf('images/works/') === 0 && !used[t.path]) {
            entries.push({ path: t.path, mode: '100644', type: 'blob', sha: null });
          }
        });
      }

      entries.push({ path: FILE, mode: '100644', type: 'blob', content: JSON.stringify(out, null, 2) + '\n' });
      status('Publishing…');
      var nt = await gh('/repos/' + REPO + '/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: entries } });
      var nc = await gh('/repos/' + REPO + '/git/commits', { method: 'POST', body: { message: 'Update website content from the editor', tree: nt.sha, parents: [head] } });
      await gh('/repos/' + REPO + '/git/refs/heads/' + BRANCH, { method: 'PATCH', body: { sha: nc.sha } });

      S.commitSha = nc.sha;
      var f = await gh('/repos/' + REPO + '/contents/' + FILE + '?ref=' + nc.sha);
      S.loadedSha = f.sha;
      var keepSel = S.sel;
      S.site = normalize(out);
      S.pending = {};
      S.saved = JSON.stringify(clean(S.site));
      S.sel = typeof keepSel === 'number' && keepSel < S.site.works.length ? keepSel : 'page';
      setDirty(false);
      renderList(); renderEditor();
      status('Published ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      toast('Published. The website updates in about a minute.', 'ok');
    } catch (err) {
      status('Not published');
      toast(err.message || String(err), 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ---------- start ---------- */
  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#demo-bar').hidden = !S.demo;
    renderList(); renderEditor();
  }
  function showLogin(msg) {
    $('#app').hidden = true;
    $('#login').hidden = false;
    var em = $('#login-err');
    em.hidden = !msg; em.textContent = msg || '';
  }

  $('#save').addEventListener('click', save);
  $('#signout-btn').addEventListener('click', function () {
    if (S.dirty && !confirm('You have unpublished changes. Sign out and lose them?')) return;
    localStorage.removeItem('nm_token'); sessionStorage.removeItem('nm_token');
    S.dirty = false; location.reload();
  });
  $('#backup-btn').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(JSON.parse(S.saved), null, 2) + '\n'], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'naked-matter-site-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Downloaded the last published content.');
  });
  $('#demo-btn').addEventListener('click', async function () {
    S.demo = true; S.token = null;
    try { await load(); showApp(); } catch (e) { showLogin(e.message); }
  });
  $('#login-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var tok = $('#token').value.trim();
    if (!tok) return;
    var btn = $('#login-btn'); btn.disabled = true; btn.textContent = 'Signing in…';
    S.token = tok; S.demo = false;
    try {
      await load();
      ($('#remember').checked ? localStorage : sessionStorage).setItem('nm_token', tok);
      $('#token').value = '';
      showApp();
    } catch (err) {
      S.token = null;
      showLogin(err.message);
    } finally {
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  });

  (async function start() {
    var tok = localStorage.getItem('nm_token') || sessionStorage.getItem('nm_token');
    if (/[?&]demo\b/.test(location.search)) {
      S.demo = true;
      try { await load(); showApp(); } catch (e) { showLogin(e.message); }
      return;
    }
    if (!tok) { showLogin(); return; }
    S.token = tok;
    try { await load(); showApp(); }
    catch (err) {
      if (err.status === 401) { localStorage.removeItem('nm_token'); sessionStorage.removeItem('nm_token'); }
      S.token = null;
      showLogin(err.message);
    }
  })();
})();
