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
  var SECTIONS = ['page', 'fields', 'team', 'contact', 'careers', 'maint'];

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
      w.featured = !!w.featured;
      if (!RATIOS[w.ratio]) w.ratio = 'landscape';
      w.fit = w.fit === 'whole' ? 'whole' : 'fill';
      w.images = (w.images || []).map(function (im) {
        return { src: im.src || '', caption: im.caption || '', alt: im.alt || '', cover: !!im.cover, focus: FOCUS[im.focus] ? im.focus : 'center' };
      });
      w.facts = (Array.isArray(w.facts) ? w.facts : []).map(function (f) { return { label: f.label || '', value: f.value || '' }; });
      w.drawings = (Array.isArray(w.drawings) ? w.drawings : []).filter(function (d) { return d && d.src; }).map(function (d) { return { src: d.src, caption: d.caption || '', alt: d.alt || '' }; });
      w.sequences = (Array.isArray(w.sequences) ? w.sequences : []).map(function (q) {
        return { title: q.title || '', note: q.note || '', frames: (q.frames || []).filter(function (f) { return f && f.src; }).map(function (f) { return { src: f.src, title: f.title || '', text: f.text || '' }; }) };
      });
    });
    var st = site.settings = site.settings || {};
    var c = st.contact = Object.assign({ email: 'nakedmatterstudio@gmail.com', phones: [], instagram: '', location: '' }, st.contact || {});
    c.phones = (Array.isArray(c.phones) ? c.phones : []).map(function (ph) { return { number: ph.number || '', whatsapp: ph.whatsapp !== false }; });
    st.careers = Object.assign({ showTab: true, portalOpen: true, internship: 'hidden', internDuration: '', message: '' }, st.careers || {});
    st.careers.showTab = st.careers.showTab !== false; st.careers.portalOpen = st.careers.portalOpen !== false;
    if (['hidden', 'accepting', 'closed', 'full'].indexOf(st.careers.internship) < 0) st.careers.internship = 'hidden';
    st.careers.hiringOn = !!st.careers.hiringOn; st.careers.hiringRoles = st.careers.hiringRoles || '';
    st.maintenance = Object.assign({ on: false, message: '', until: '' }, st.maintenance || {}); st.maintenance.on = !!st.maintenance.on;
    var t = site.team = site.team || {};
    var f = t.founders = t.founders || {};
    f.quote = f.quote || ''; f.text = f.text || '';
    f.photo = Object.assign({ src: '', alt: '', caption: '' }, f.photo || {});
    f.people = (Array.isArray(f.people) ? f.people : []).map(function (x) { return { name: x.name || '', bio: x.bio || '' }; });
    t.crewTitle = t.crewTitle || '';
    t.people = (Array.isArray(t.people) ? t.people : []).map(function (x) {
      return { name: x.name || '', role: x.role || '', group: GROUPS.some(function (g) { return g[0] === x.group; }) ? x.group : 'studio', photo: Object.assign({ src: '', alt: '' }, x.photo || {}) };
    });
    var have = Array.isArray(site.fields) ? site.fields : [];
    site.fields = DEF_FIELDS.map(function (d) {
      var f = have.filter(function (x) { return x && x.id === d.id; })[0] || {};
      return { id: d.id, title: f.title || d.title, text: f.text != null ? f.text : d.text, hidden: !!f.hidden,
        image: { src: (f.image && f.image.src) || d.image.src, alt: (f.image && f.image.alt) || '' } };
    });
    return site;
  }
  // one image format per project: every photo of it is shown in this frame on the site
  var RATIOS = {
    landscape: { r: '3/2', name: 'Landscape 3 : 2', note: 'Camera photos, renders' },
    wide: { r: '16/9', name: 'Wide 16 : 9', note: 'Panoramas, cinematic renders' },
    classic: { r: '4/3', name: 'Classic 4 : 3', note: 'Phone photos' },
    portrait: { r: '4/5', name: 'Portrait 4 : 5', note: 'Tall spaces, details' },
    square: { r: '1/1', name: 'Square 1 : 1', note: 'Instagram-style' }
  };
  var FOCUS = { center: 'center', top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center' };
  var GROUPS = [['lead', 'Founders'], ['arch', 'Architects'], ['interior', 'Interiors'], ['landscape', 'Landscape'], ['site', 'Site & build'], ['studio', 'Studio']];
  var DEF_FIELDS = [
    { id: 'architecture', title: 'Architecture', text: 'Homes and places shaped from the site — its sun, wind and matter — and built with laterite, stone, timber and light.', image: { src: 'images/ram-aerial.jpg' } },
    { id: 'interior', title: 'Interior', text: 'Rooms that carry the building inside: honest materials, made furniture, and daylight that moves through the day.', image: { src: 'images/works/venugopalan/r23.jpg' } },
    { id: 'landscaping', title: 'Landscaping', text: 'Courtyards, gardens and edges planted to keep the land cool, shaded and alive around the house.', image: { src: 'images/works/venugopalan/r21.jpg' } }
  ];
  // every {src} in the content, wherever it sits (photos, drawings, concept frames, fields…)
  function eachSrc(o, fn) {
    if (Array.isArray(o)) { o.forEach(function (x) { eachSrc(x, fn); }); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.src === 'string') fn(o);
    Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') eachSrc(o[k], fn); });
  }
  // a work's image lists by key: 'drawings' or 'seq:N' (frames of concept sequence N)
  function listOf(w, key) {
    if (key === 'drawings') return w.drawings;
    var m = /^seq:(\d+)$/.exec(key || '');
    return m && w.sequences[+m[1]] ? w.sequences[+m[1]].frames : null;
  }
  function clean(site) {
    return JSON.parse(JSON.stringify(site, function (k, v) {
      if (k.charAt(0) === '_') return undefined;
      if ((k === 'cover' || k === 'featured') && v === false) return undefined;
      if (k === 'focus' && v === 'center') return undefined;
      if ((k === 'facts' || k === 'drawings' || k === 'sequences') && Array.isArray(v) && !v.length) return undefined;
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
  async function readImage(file, spec) {
    if (file.size > 25 * 1024 * 1024) throw new Error(file.name + ' is larger than 25 MB. Export a smaller copy and try again.');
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
    spec = SPECS[spec] || spec || SPECS.photo;
    // the largest crop of the frame's shape that fits in this photo
    var cw = spec.ratio && !spec.pad ? Math.min(w, h * spec.ratio) : w, ch = spec.ratio && !spec.pad ? cw / spec.ratio : h;
    if (Math.max(w, h) < (spec.min || 0) || (spec.minW && (cw < spec.minW - 1 || ch < spec.minH - 1))) {
      throw new Error(file.name + ' is too small (' + w + ' × ' + h + ' px' + (spec.minW && (w >= spec.minW && h >= spec.minH) ? ', only ' + Math.round(cw) + ' × ' + Math.round(ch) + ' px once cropped to this shape' : '') + '). ' +
        spec.label + ' needs at least ' + (spec.minW ? spec.minW + ' × ' + spec.minH + ' px' : spec.min + ' px on the long side') + '. A blurry, stretched photo would show on the website.');
    }
    var c = document.createElement('canvas'), ctx;
    if (spec.pad) {
      // placed by hand in the fixed frame, on white (or the same placement as the last one)
      var A = spec.align || {}, P;
      if (A.auto && A.start && A.start.w === w && A.start.h === h) P = A.start;
      else { P = await alignDialog(src, spec, A); if (!P) throw new Error('Upload cancelled.'); }
      S._place = S._place || {}; if (A.key) S._place[A.key] = P; if (P.op != null) S._op = P.op;
      c.width = spec.outW; c.height = spec.outH; ctx = c.getContext('2d');
      ctx.fillStyle = spec.pad; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, P.x, P.y, w * P.s, h * P.s);
    } else if (spec.ratio) {
      var r = spec.batch && spec.batch.auto ? { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch } : await cropDialog(src, spec);
      if (!r) throw new Error('Upload cancelled.');
      // same shape always; never enlarged (a smaller crop keeps its own size)
      c.width = Math.min(spec.outW, Math.round(r.w)); c.height = Math.round(c.width * spec.outH / spec.outW); ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    } else {
      var k = Math.min(1, spec.max / Math.max(w, h));
      c.width = Math.round(w * k); c.height = Math.round(h * k); ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, 0, 0, c.width, c.height);
    }
    // WebP where the browser can make it (much smaller), JPEG otherwise
    var dataUrl = c.toDataURL('image/webp', spec.q || 0.82), ext = 'webp';
    if (dataUrl.indexOf('data:image/webp') !== 0) {
      var j = document.createElement('canvas'); j.width = c.width; j.height = c.height;
      var jc = j.getContext('2d'); jc.fillStyle = '#ffffff'; jc.fillRect(0, 0, j.width, j.height); jc.drawImage(c, 0, 0);
      dataUrl = j.toDataURL('image/jpeg', 0.85); ext = 'jpg';
    }
    var id = uid();
    S.pending[id] = { dataUrl: dataUrl, base64: dataUrl.split(',')[1], name: file.name, ext: ext };
    return 'pending:' + id;
  }

  /* size rules for every upload slot: below "min" is refused, above "max" is scaled down,
     slots with a ratio open the crop tool so the layout never gets a wrong shape */
  var SPECS = {
    photo: { label: 'A project photo', min: 1200, max: 2400, hint: 'Landscape or portrait · at least 1200 px on the long side (best 2400 px) · up to 25 MB · saved as WebP, max 2400 px.' },
    drawing: { label: 'A drawing', min: 1200, pad: '#ffffff', ratio: 4 / 3, outW: 2400, outH: 1800, q: 0.9, hint: 'Frame 4 : 3 · at least 1200 px on the long side (best 2400 px) · never cropped: the whole drawing is placed on white to fit 4 : 3 · saved 2400 × 1800 px WebP. You place and size it after choosing.' },
    frame: { label: 'A concept frame', min: 1200, pad: '#ffffff', ratio: 16 / 10, outW: 1600, outH: 1000, q: 0.9, hint: 'Frame 16 : 10 · at least 1200 px wide · export every frame of a sequence at the same size (best 1600 × 1000 px) · you place each frame after choosing, with an onion skin of the previous frame to line the layers up exactly.' },
    hero: { label: 'The hero photo', min: 1920, ratio: 16 / 9, outW: 2400, outH: 1350, minW: 1920, minH: 1080, hint: 'Wide 16 : 9 · at least 1920 × 1080 px · you crop it after choosing · keep the subject central, phones show the middle part · saved 2400 × 1350 px WebP.' },
    studio: { label: 'The studio photo', min: 1600, ratio: 2, outW: 2400, outH: 1200, minW: 1600, minH: 800, hint: 'Wide 2 : 1 · at least 1600 × 800 px · you crop it after choosing · saved 2400 × 1200 px WebP.' },
    field: { label: 'A field photo', min: 1000, ratio: 0.8, outW: 1200, outH: 1500, minW: 800, minH: 1000, hint: 'Portrait 4 : 5 · at least 800 × 1000 px · you crop it after choosing · saved 1200 × 1500 px WebP.' },
    founders: { label: 'The founders photo', min: 1100, ratio: 0.8, outW: 1200, outH: 1500, minW: 900, minH: 1125, hint: 'Portrait 4 : 5 · at least 900 × 1125 px · you crop it after choosing · saved 1200 × 1500 px WebP.' },
    portrait: { label: 'A team portrait', min: 750, ratio: 0.8, outW: 900, outH: 1125, minW: 600, minH: 750, hint: 'Portrait 4 : 5, plain background, head and shoulders · at least 600 × 750 px · cropped here · shown in black and white.' }
  };
  function specHint(k) { return '<p class="spec">' + esc((typeof k === 'string' ? SPECS[k] : k).hint) + '</p>'; }
  // project photos follow the project's image format (Image format card)
  function photoSpec(w, batch) {
    var R = RATIOS[w.ratio] || RATIOS.landscape, ab = R.r.split('/'), r = ab[0] / ab[1];
    if (w.fit === 'whole') return { label: 'A project photo', min: 1200, max: 2400, hint: 'Any shape (whole photos are shown) · at least 1200 px on the long side (best 2400 px) · up to 25 MB · saved as WebP, max 2400 px.' };
    var oW = r >= 1 ? 2400 : Math.round(2400 * r), oH = r >= 1 ? Math.round(2400 / r) : 2400;
    var mW = r >= 1 ? 1200 : Math.round(1200 * r), mH = r >= 1 ? Math.round(1200 / r) : 1200;
    return { label: 'A project photo · ' + R.name, min: 0, ratio: r, outW: oW, outH: oH, minW: mW, minH: mH, batch: batch,
      hint: R.name + ' (this project’s format) · at least ' + mW + ' × ' + mH + ' px after cropping · up to 25 MB · you crop each photo after choosing · saved ' + oW + ' × ' + oH + ' px WebP.' };
  }

  // crop tool: drag to move, slider or wheel to zoom; returns the source rectangle
  function cropDialog(src, spec) {
    return new Promise(function (resolve) {
      var w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
      var box = document.createElement('div');
      box.className = 'crop';
      box.innerHTML = '<div class="crop-box" role="dialog" aria-modal="true" aria-label="Crop photo"><p class="kicker">Crop · ' + esc(spec.label) + '</p>' +
        '<div class="crop-frame" style="aspect-ratio:' + spec.ratio + ';width:min(100%,calc(60vh * ' + spec.ratio + '))"><canvas></canvas></div>' +
        '<label class="crop-zoom"><span>Zoom</span><input type="range" min="1" max="3" step="0.01" value="1"></label>' +
        '<p class="hint">Drag the photo to position it. Saved as ' + spec.outW + ' × ' + spec.outH + ' px. <span class="crop-px"></span></p>' +
        '<div class="crop-act"><button type="button" class="btn ghost" data-c="0">' + (spec.batch && spec.batch.n > 1 ? 'Skip this photo' : 'Cancel') + '</button>' +
        (spec.batch && spec.batch.n > 1 ? '<button type="button" class="btn ghost" data-c="2">Centre-crop the rest</button>' : '') +
        '<button type="button" class="btn" data-c="1">Use this crop</button></div></div>';
      document.body.appendChild(box);
      var cv = box.querySelector('canvas'), frame = box.querySelector('.crop-frame'), zoom = box.querySelector('input');
      var z = 1, cx = w / 2, cy = h / 2, FW, FH, s0, dpr = window.devicePixelRatio || 1;
      function rect() {
        var sc = s0 * z, vw = FW / sc, vh = FH / sc;
        cx = Math.min(Math.max(cx, vw / 2), w - vw / 2); cy = Math.min(Math.max(cy, vh / 2), h - vh / 2);
        return { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
      }
      function draw() {
        FW = frame.clientWidth; FH = frame.clientHeight; s0 = Math.max(FW / w, FH / h);
        var zmax = Math.max(1, Math.min(3, spec.minW ? FW / (s0 * spec.minW) : 3)); zoom.max = zmax; z = Math.min(z, zmax);
        cv.width = Math.round(FW * dpr); cv.height = Math.round(FH * dpr);
        var r = rect(); cv.getContext('2d').drawImage(src, r.x, r.y, r.w, r.h, 0, 0, cv.width, cv.height);
        box.querySelector('.crop-px').textContent = 'Using ' + Math.round(r.w) + ' × ' + Math.round(r.h) + ' px of your photo' + (z >= zmax - 0.001 && zmax < 3 ? ' (closest zoom that stays sharp)' : '') + '.';
      }
      var drag = null;
      cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', function (e) {
        if (!drag) return; var sc = s0 * z;
        cx -= (e.clientX - drag.x) / sc; cy -= (e.clientY - drag.y) / sc; drag = { x: e.clientX, y: e.clientY }; draw();
      });
      cv.addEventListener('pointerup', function () { drag = null; });
      cv.addEventListener('wheel', function (e) { e.preventDefault(); z = Math.min(+zoom.max, Math.max(1, z - e.deltaY / 500)); zoom.value = z; draw(); }, { passive: false });
      zoom.addEventListener('input', function () { z = +zoom.value; draw(); });
      function done(ok) { var r = ok ? rect() : null; document.body.removeChild(box); resolve(r); }
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-c]'); if (!b) return;
        if (b.dataset.c === '2') { spec.batch.auto = true; z = 1; cx = w / 2; cy = h / 2; }
        done(b.dataset.c !== '0');
      });
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape') done(false); });
      requestAnimationFrame(draw);
      box.querySelector('[data-c="1"]').focus();
    });
  }
  // place an image in a fixed frame: drag, scale (smaller than the frame leaves white around it),
  // arrow keys nudge 1 px (Shift 10), onion skin of the previous frame to line layers up exactly
  function alignDialog(src, spec, o) {
    return new Promise(function (resolve) {
      var w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, OW = spec.outW, OH = spec.outH;
      var fit = Math.min(OW / w, OH / h);
      function centred(sc) { return { s: sc, x: (OW - w * sc) / 2, y: (OH - h * sc) / 2 }; }
      var X = o.start && o.start.w === w && o.start.h === h ? { s: o.start.s, x: o.start.x, y: o.start.y } : centred(fit);
      var box = document.createElement('div'); box.className = 'crop';
      box.innerHTML = '<div class="crop-box al-box" role="dialog" aria-modal="true" aria-label="Place image"><p class="kicker">Place · ' + esc(spec.label) + (o.n ? ' · ' + esc(o.n) : '') + '</p>' +
        '<div class="crop-frame al-frame" tabindex="0" style="aspect-ratio:' + OW + '/' + OH + ';width:min(100%,calc(54vh * ' + (OW / OH) + '))"><canvas></canvas></div>' +
        '<div class="al-row"><label class="crop-zoom"><span>Size</span><input type="range" data-a="z" min="0.3" max="4" step="0.005" value="' + (X.s / fit) + '"></label>' +
        '<button type="button" class="btn sm ghost" data-a="fit">Fit whole</button><button type="button" class="btn sm ghost" data-a="fill">Fill frame</button>' +
        (o.start ? '<button type="button" class="btn sm ghost" data-a="last">Same as last</button>' : '') + '</div>' +
        (o.onion ? '<div class="al-row"><label class="check"><input type="checkbox" data-a="on"' + (o.onionOff ? '' : ' checked') + '> <span><b>Onion skin</b> · ' + esc(o.onionName) + '</span></label>' +
          '<label class="crop-zoom"><span>Opacity</span><input type="range" data-a="op" min="0.05" max="1" step="0.01" value="' + (o.op || 0.4) + '"></label>' +
          '<label class="check"><input type="checkbox" data-a="diff"> <span>Difference view (lines that match turn dark)</span></label></div>' : '') +
        '<p class="hint">Drag to move · Size slider or mouse wheel to scale · arrow keys nudge 1 px (Shift + arrow: 10 px) · saved ' + OW + ' × ' + OH + ' px on white. <span class="crop-px"></span></p>' +
        '<div class="crop-act"><button type="button" class="btn ghost" data-c="0">' + (o.many ? 'Skip this one' : 'Cancel') + '</button>' +
        (o.many ? '<button type="button" class="btn ghost" data-c="2">Same placement for the rest</button>' : '') +
        '<button type="button" class="btn" data-c="1">Use this placement</button></div></div>';
      document.body.appendChild(box);
      var cv = box.querySelector('canvas'), frame = box.querySelector('.al-frame'), zi = box.querySelector('[data-a="z"]');
      var onOn = box.querySelector('[data-a="on"]'), onOp = box.querySelector('[data-a="op"]'), onDiff = box.querySelector('[data-a="diff"]');
      var dpr = window.devicePixelRatio || 1;
      function draw() {
        var FW = frame.clientWidth, FH = frame.clientHeight, kk = FW / OW * dpr;
        cv.width = Math.round(FW * dpr); cv.height = Math.round(FH * dpr);
        var g = cv.getContext('2d');
        g.fillStyle = spec.pad || '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(src, X.x * kk, X.y * kk, w * X.s * kk, h * X.s * kk);
        if (o.onion && onOn.checked && o.onion.naturalWidth) {
          g.save();
          if (onDiff.checked) { g.globalCompositeOperation = 'difference'; g.globalAlpha = 1; } else g.globalAlpha = +onOp.value;
          g.drawImage(o.onion, 0, 0, cv.width, cv.height); g.restore();
        }
        box.querySelector('.crop-px').textContent = 'Image ' + Math.round(w * X.s) + ' × ' + Math.round(h * X.s) + ' px at ' + Math.round(X.x) + ', ' + Math.round(X.y) + (X.s > 1.001 ? ' · enlarged, may look soft' : '') + '.';
      }
      function scaleTo(sc, cx, cy) {
        sc = Math.max(fit * 0.3, Math.min(fit * 4, sc));
        if (cx == null) { cx = OW / 2; cy = OH / 2; }
        var r = sc / X.s; X.x = cx - (cx - X.x) * r; X.y = cy - (cy - X.y) * r; X.s = sc; zi.value = sc / fit; draw();
      }
      var drag = null;
      cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); frame.focus(); });
      cv.addEventListener('pointermove', function (e) {
        if (!drag) return; var k = frame.clientWidth / OW;
        X.x += (e.clientX - drag.x) / k; X.y += (e.clientY - drag.y) / k; drag = { x: e.clientX, y: e.clientY }; draw();
      });
      cv.addEventListener('pointerup', function () { drag = null; });
      cv.addEventListener('wheel', function (e) {
        e.preventDefault(); var r = cv.getBoundingClientRect(), k = r.width / OW;
        scaleTo(X.s * (1 - e.deltaY / 800), (e.clientX - r.left) / k, (e.clientY - r.top) / k);
      }, { passive: false });
      zi.addEventListener('input', function () { scaleTo(+zi.value * fit); });
      box.addEventListener('input', function (e) { if (e.target !== zi) draw(); });
      box.addEventListener('change', draw);
      if (o.onion && !o.onion.complete) o.onion.addEventListener('load', draw);
      function done(ok) {
        document.body.removeChild(box);
        resolve(ok ? { s: X.s, x: X.x, y: X.y, w: w, h: h, op: onOp ? +onOp.value : null } : null);
      }
      box.addEventListener('click', function (e) {
        var a = e.target.closest('[data-a]');
        if (a && a.tagName === 'BUTTON') {
          if (a.dataset.a === 'fit') X = centred(fit);
          if (a.dataset.a === 'fill') X = centred(Math.max(OW / w, OH / h));
          if (a.dataset.a === 'last') X = { s: o.start.s * (o.start.w / w), x: o.start.x, y: o.start.y };
          zi.value = X.s / fit; draw(); return;
        }
        var b = e.target.closest('[data-c]'); if (!b) return;
        if (b.dataset.c === '2') o.all = true;
        done(b.dataset.c !== '0');
      });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') return done(false);
        var d = e.shiftKey ? 10 : 1, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
        if (m && e.target.type !== 'range') { e.preventDefault(); X.x += m[0]; X.y += m[1]; draw(); }
      });
      requestAnimationFrame(draw);
      frame.focus();
    });
  }
  // options for placing a drawing / concept frame: onion skin = the one before it (or after, for the first)
  function alignOpts(w, key, at, many) {
    var L = listOf(w, key) || [], isD = key === 'drawings', ref = L[at - 1] || L[at + 1];
    S._place = S._place || {};
    var o = { key: key, many: many, n: (isD ? 'drawing ' : 'frame ') + (at + 1), start: S._place[key], op: S._op, onionOff: isD,
      onionName: (L[at - 1] ? 'previous ' : 'next ') + (isD ? 'drawing' : 'frame') + ' (' + pad(L[at - 1] ? at : at + 2) + ')' };
    var t = ref && thumb(ref.src);
    if (t) { var im = new Image(); im.crossOrigin = 'anonymous'; im.src = t; o.onion = im; }
    return o;
  }
  async function addFiles(files) {
    var w = curWork(); if (!w || !files.length) return;
    status('Preparing ' + files.length + (files.length > 1 ? ' photos…' : ' photo…'));
    var added = 0, batch = { n: files.length, auto: false };
    for (var i = 0; i < files.length; i++) {
      try {
        var src = await readImage(files[i], photoSpec(w, batch));
        w.images.push({ src: src, caption: '', alt: '', cover: false });
        added++;
      } catch (e) { if (e.message !== 'Upload cancelled.') toast(e.message, 'err'); }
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
    SECTIONS.forEach(function (k) { var b = $('#nav-' + k); if (b) { b.classList.toggle('on', S.sel === k); b.setAttribute('aria-current', S.sel === k); } });
    var cs = S.site.settings.careers, cst = $('#nav-careers .wl-sub');
    if (cst) cst.textContent = !cs.showTab ? 'Job tab removed' : !cs.portalOpen ? 'Portal closed' : 'Portal open' + (cs.internship !== 'hidden' ? ' · interns: ' + { accepting: 'accepting', closed: 'not now', full: 'slots full' }[cs.internship] : '');
    var mst = $('#nav-maint .wl-sub'), mon = S.site.settings.maintenance.on;
    if (mst) { mst.textContent = mon ? 'ON — visitors see the notice' : 'Off — website is open'; $('#nav-maint').classList.toggle('alert', mon); }
    var nav = $('#nav-page');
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
      '<div class="im-ph" style="aspect-ratio:' + RATIOS[w.ratio].r + '">' + (t ? '<img src="' + esc(t) + '" alt="' + esc(im.alt) + '" loading="lazy" style="object-fit:' + (w.fit === 'whole' ? 'contain' : 'cover') + ';object-position:' + FOCUS[im.focus] + '">' : '') +
      (isCover ? '<span class="badge">Cover</span>' : '') + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
      '<div class="im-body">' +
      '<label class="f"><span>Caption (shown on the site)</span><input type="text" data-img="caption" data-i="' + j + '" value="' + esc(im.caption) + '"></label>' +
      '<label class="f"><span>Describe the photo (for screen readers)</span><input type="text" data-img="alt" data-i="' + j + '" value="' + esc(im.alt) + '"></label>' +
      (w.fit === 'whole' ? '' : '<label class="f"><span>Crop focus (what must stay in the frame)</span><select data-img="focus" data-i="' + j + '">' +
        [['center', 'Centre'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']].map(function (o) { return '<option value="' + o[0] + '"' + (im.focus === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>') +
      '<div class="im-actions">' +
      '<button type="button" class="btn sm ghost" data-act="cover" data-i="' + j + '" aria-pressed="' + isCover + '"' + (isCover ? ' disabled' : '') + '>Make cover</button>' +
      '<label class="btn sm ghost">Replace<input type="file" accept="image/*" data-act="replace" data-i="' + j + '" hidden></label>' +
      (w.fit === 'whole' || !t ? '' : '<button type="button" class="btn sm ghost" data-act="recrop" data-i="' + j + '">Re-crop</button>') +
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
      '<div style="display:flex;flex-wrap:wrap;gap:12px 28px">' + cats + '</div>' +
      '<label class="check sel-work"><input type="checkbox" data-field="featured"' + (w.featured ? ' checked' : '') + '> <span><b>Selected work</b> — show it large, first, under “Selected works” on the Projects page</span></label></section>' +

      '<section class="card"><h2 class="serif">Project facts</h2><p class="hint">Short facts listed beside the description, e.g. Status · Design, Built-up area · 1,888 sq ft.</p>' +
      (w.facts.length ? '<div class="facts-ed">' + w.facts.map(function (f, j) {
        return '<div class="fact-row"><input type="text" aria-label="Fact ' + (j + 1) + ' label" placeholder="Label" data-fact="label" data-i="' + j + '" value="' + esc(f.label) + '">' +
          '<input type="text" aria-label="Fact ' + (j + 1) + ' value" placeholder="Value" data-fact="value" data-i="' + j + '" value="' + esc(f.value) + '">' +
          '<button type="button" class="ic" data-act="fact-remove" data-i="' + j + '" aria-label="Remove fact ' + (j + 1) + '">×</button></div>';
      }).join('') + '</div>' : '') +
      '<div><button type="button" class="btn sm ghost" data-act="fact-add">+ Add a fact</button></div></section>' +

      '<section class="card"><h2 class="serif">Concept stages</h2>' +
      '<p class="hint">Drawings that build up one layer at a time when visitors click — site analysis, zoning and so on. For a clean effect, every frame of one sequence must have the same size and framing, each adding a little to the one before.</p>' +
      w.sequences.map(function (q, si) {
        return '<div class="seq"><div class="seq-head"><span class="kicker">Sequence ' + pad(si + 1) + ' · ' + q.frames.length + ' frame' + (q.frames.length === 1 ? '' : 's') + '</span><span class="sp"></span>' +
          '<button type="button" class="ic" data-act="seq-move" data-s="' + si + '" data-dir="-1" aria-label="Move sequence up"' + (si === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="ic" data-act="seq-move" data-s="' + si + '" data-dir="1" aria-label="Move sequence down"' + (si === w.sequences.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="btn sm danger" data-act="seq-remove" data-s="' + si + '">Remove sequence</button></div>' +
          '<div class="grid2"><label class="f"><span>Title</span><input type="text" data-seq="title" data-s="' + si + '" value="' + esc(q.title) + '" placeholder="e.g. Site analysis"></label>' +
          '<label class="f"><span>Short note</span><input type="text" data-seq="note" data-s="' + si + '" value="' + esc(q.note) + '" placeholder="e.g. Reading the land before drawing the house."></label></div>' +
          specHint('frame') + listHTML(w, 'seq:' + si, [['title', 'Frame title'], ['text', 'What this layer adds']], 'frame') + '</div>';
      }).join('') +
      '<div><button type="button" class="btn sm ghost" data-act="seq-add">+ Add a concept sequence</button></div></section>' +

      '<section class="card"><h2 class="serif">Drawings</h2><p class="hint">Plans, sections, sketches. Shown on white in their own grid, and open large when clicked.</p>' + specHint('drawing') +
      listHTML(w, 'drawings', [['caption', 'Caption (e.g. Ground floor plan)']], 'drawing') + '</section>' +

      '<section class="card"><h2 class="serif">Image format</h2><p class="hint">All photos of this project are shown in one frame shape on the website, on phones too, so nothing jumps or overlaps. The previews below show exactly how each photo will sit.</p>' +
      '<div class="ratios" role="radiogroup" aria-label="Image format">' + Object.keys(RATIOS).map(function (k) {
        var R = RATIOS[k];
        return '<label class="ratio' + (w.ratio === k ? ' on' : '') + '"><input type="radio" name="ratio" data-field="ratio" value="' + k + '"' + (w.ratio === k ? ' checked' : '') + '>' +
          '<span class="ratio-box" style="aspect-ratio:' + R.r + '"></span><b>' + R.name + '</b><small>' + R.note + '</small></label>';
      }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" data-field="fit"' + (w.fit === 'whole' ? ' checked' : '') + '> <span><b>Show each whole photo</b> — no cropping; photos of another shape get plain margins</span></label>' +
      '<p class="hint">New photos are cropped to this shape when you add them. Changed the format later? Use <b>Re-crop</b> on each photo below.</p></section>' +

      '<section class="card"><h2 class="serif">Photos</h2>' +
      '<p class="hint">Drag photos in, or use Add photos. The cover photo shows first on the project card and page; this order is the slideshow order.</p>' + specHint(photoSpec(w)) +
      '<div class="drop" data-drop="">' +
      (w.images.length ? '<div class="imgs">' + w.images.map(function (im, j) { return imageCard(im, j, w); }).join('') + '</div>'
        : '<div class="empty">No photos yet. Drop them here.</div>') +
      '<div><label class="btn">+ Add photos<input type="file" accept="image/*" multiple data-act="add-files" hidden></label></div>' +
      '</div></section>';
  }

  function listHTML(w, key, props, noun) {
    var list = listOf(w, key) || [];
    return '<div class="li-list">' + list.map(function (it, j) {
      var t = thumb(it.src), isNew = it.src.indexOf('pending:') === 0;
      return '<figure class="li">' +
        '<div class="li-ph" style="aspect-ratio:' + (key === 'drawings' ? '4/3' : '16/10') + '">' + (t ? '<img src="' + esc(t) + '" alt="" loading="lazy">' : '') + '<span class="badge">' + pad(j + 1) + '</span>' + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
        '<div class="li-body">' + props.map(function (pr) {
          return '<label class="f"><span>' + esc(pr[1]) + '</span><input type="text" data-li="' + pr[0] + '" data-list="' + key + '" data-i="' + j + '" value="' + esc(it[pr[0]] || '') + '"></label>';
        }).join('') +
        '<div class="im-actions"><label class="btn sm ghost">Replace<input type="file" accept="image/*" data-act="li-replace" data-list="' + key + '" data-i="' + j + '" hidden></label>' +
        (t ? '<button type="button" class="btn sm ghost" data-act="li-place" data-list="' + key + '" data-i="' + j + '">Adjust placement</button>' : '') + '<span class="sp"></span>' +
        '<button type="button" class="ic" data-act="li-move" data-list="' + key + '" data-dir="-1" data-i="' + j + '" aria-label="Move ' + noun + ' ' + (j + 1) + ' earlier"' + (j === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="ic" data-act="li-move" data-list="' + key + '" data-dir="1" data-i="' + j + '" aria-label="Move ' + noun + ' ' + (j + 1) + ' later"' + (j === list.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button type="button" class="btn sm danger" data-act="li-remove" data-list="' + key + '" data-i="' + j + '">Remove</button></div></div></figure>';
    }).join('') + '</div>' +
      '<div><label class="btn sm">+ Add ' + noun + 's<input type="file" accept="image/*" multiple data-act="li-add" data-list="' + key + '" hidden></label></div>';
  }

  /* ---------- site sections: fields, contact, careers ---------- */
  function fieldsHTML() {
    return '<div class="ed-head"><div><p class="kicker">Home page</p><h1 class="serif">Fields</h1></div></div>' +
      '<p class="hint" style="margin:0">The three fields of work on the Home page. Each one links to its project category.</p>' +
      S.site.fields.map(function (f, i) {
        var t = thumb(f.image.src), isNew = f.image.src.indexOf('pending:') === 0;
        return '<section class="card"><div class="page-imgs"><figure class="im">' +
          '<div class="im-ph" style="aspect-ratio:4/3">' + (t ? '<img src="' + esc(t) + '" alt="">' : '') + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
          '<div class="im-body"><label class="f"><span>Title</span><input type="text" data-fld="title" data-i="' + i + '" value="' + esc(f.title) + '"></label>' +
          '<label class="f"><span>Text</span><textarea rows="3" data-fld="text" data-i="' + i + '">' + esc(f.text) + '</textarea></label>' +
          '<label class="f"><span>Describe the photo (for screen readers)</span><input type="text" data-fld="alt" data-i="' + i + '" value="' + esc(f.image.alt) + '"></label>' +
          specHint('field') + '<div class="im-actions"><label class="btn sm">Replace photo<input type="file" accept="image/*" data-act="replace-field" data-i="' + i + '" hidden></label><span class="sp"></span>' +
          '<label class="check"><input type="checkbox" data-fld="hidden" data-i="' + i + '"' + (f.hidden ? ' checked' : '') + '> Hide on Home</label></div>' +
          '</div></figure></div></section>';
      }).join('');
  }
  function contactHTML() {
    var c = S.site.settings.contact;
    return '<div class="ed-head"><div><p class="kicker">Every page</p><h1 class="serif">Contact details</h1></div></div>' +
      '<section class="card"><h2 class="serif">Email</h2><p class="hint">Used for every “Write an email” link and for both enquiry forms.</p>' +
      '<label class="f"><span>Email address</span><input type="text" inputmode="email" autocomplete="off" data-set="contact.email" value="' + esc(c.email) + '"></label></section>' +
      '<section class="card"><h2 class="serif">Phone numbers</h2><p class="hint">Type numbers with the country code, e.g. +91 62358 89200. The first WhatsApp number receives the WhatsApp enquiries.</p>' +
      c.phones.map(function (ph, i) {
        return '<div class="fact-row phone-row"><input type="text" inputmode="tel" aria-label="Phone ' + (i + 1) + '" data-phone="number" data-i="' + i + '" value="' + esc(ph.number) + '" placeholder="+91 …">' +
          '<label class="check"><input type="checkbox" data-phone="whatsapp" data-i="' + i + '"' + (ph.whatsapp ? ' checked' : '') + '> WhatsApp</label>' +
          '<button type="button" class="ic" data-act="phone-move" data-dir="-1" data-i="' + i + '" aria-label="Move number up"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="ic" data-act="phone-remove" data-i="' + i + '" aria-label="Remove phone ' + (i + 1) + '">×</button></div>';
      }).join('') +
      '<div><button type="button" class="btn sm ghost" data-act="phone-add">+ Add a number</button></div></section>' +
      '<section class="card"><h2 class="serif">Instagram and studio</h2><div class="grid2">' +
      '<label class="f"><span>Instagram username</span><span class="prefix"><span>@</span><input type="text" data-set="contact.instagram" value="' + esc(c.instagram) + '" placeholder="naked_matter"></span><small>Leave empty to hide Instagram links.</small></label>' +
      '<label class="f"><span>Studio location</span><input type="text" data-set="contact.location" value="' + esc(c.location) + '" placeholder="Kasaragod, Kerala"></label>' +
      '</div></section>';
  }
  function maintHTML() {
    var m = S.site.settings.maintenance;
    return '<div class="ed-head"><div><p class="kicker">Every page</p><h1 class="serif">Maintenance mode</h1></div></div>' +
      '<section class="card"><h2 class="serif">Close the website for a while</h2><p class="hint">While this is on, visitors see a short notice with your email, phone, WhatsApp and Instagram (from Contact details) instead of the website. Turn it on, publish, update your projects, then turn it off and publish again. It takes effect within seconds.</p>' +
      '<label class="check"><input type="checkbox" data-set="maintenance.on"' + (m.on ? ' checked' : '') + '> <span><b>Website under maintenance</b></span></label>' +
      '<label class="f"><span>Message to visitors (optional)</span><textarea rows="3" data-set="maintenance.message" placeholder="We are adding new projects and details. Please check back soon. For anything urgent, reach the studio directly.">' + esc(m.message) + '</textarea></label>' +
      '<label class="f"><span>Back by (optional)</span><input type="text" data-set="maintenance.until" value="' + esc(m.until) + '" placeholder="e.g. Monday 10 am"></label>' +
      '<p class="hint">To check the real website while it is closed, open it with <b>?preview</b> at the end of the address, e.g. <a href="../index.html?preview" target="_blank" rel="noopener">index.html?preview</a>.</p></section>';
  }
  function careersHTML() {
    var k = S.site.settings.careers;
    function radio(v, label, note) {
      return '<label class="opt"><input type="radio" name="intern" data-set="careers.internship" value="' + v + '"' + (k.internship === v ? ' checked' : '') + '><span><b>' + esc(label) + '</b><small>' + esc(note) + '</small></span></label>';
    }
    return '<div class="ed-head"><div><p class="kicker">Job Enquiry page</p><h1 class="serif">Careers &amp; internships</h1></div>' +
      '<a class="btn ghost sm" href="' + SITE_URL + 'careers.html" target="_blank" rel="noopener">View on website</a></div>' +
      '<section class="card"><h2 class="serif">Job Enquiry tab</h2>' +
      '<label class="check"><input type="checkbox" data-set="careers.showTab"' + (k.showTab ? ' checked' : '') + '> <span><b>Show the Job Enquiry tab</b> in the menu, footer and About page</span></label>' +
      '<label class="check"><input type="checkbox" data-set="careers.portalOpen"' + (k.portalOpen ? ' checked' : '') + (k.showTab ? '' : ' disabled') + '> <span><b>Job portal open</b> — people can send applications from the form</span></label>' +
      '<p class="hint" style="margin:0">' + (!k.showTab ? 'The tab is removed. Anyone with an old link sees “Applications are closed right now”.' : !k.portalOpen ? 'The tab shows, but the form is hidden and the page says applications are closed.' : 'The tab shows and the application form is open.') + '</p></section>' +
      '<section class="card"><h2 class="serif">Now hiring notice</h2><p class="hint">A looping strip at the top of the Job Enquiry page: “We are now searching for …”. Shown only while the job portal is open.</p>' +
      '<label class="check"><input type="checkbox" data-set="careers.hiringOn"' + (k.hiringOn ? ' checked' : '') + '> <span><b>Show the “now hiring” notice</b></span></label>' +
      '<label class="f"><span>Positions (one per line)</span><textarea rows="3" data-set="careers.hiringRoles" placeholder="e.g. Architect (2+ years)&#10;Interior designer">' + esc(k.hiringRoles) + '</textarea></label></section>' +
      '<section class="card"><h2 class="serif">Internships</h2><p class="hint">The notice shown at the top of the Job Enquiry page.</p>' +
      '<div class="opts">' +
      radio('accepting', 'We are now accepting interns', 'Green notice. “Intern” can be chosen in the form.') +
      radio('closed', 'We are not accepting interns right now', '“Intern” is removed from the form.') +
      radio('full', 'Our slots are full', '“Intern” is removed from the form.') +
      radio('hidden', 'Say nothing about internships', 'No notice; “Intern” stays in the form.') +
      '</div>' +
      '<label class="f"><span>Internship duration (shown when accepting)</span><input type="text" data-set="careers.internDuration" value="' + esc(k.internDuration) + '" placeholder="e.g. 6 months, starting June 2027"></label>' +
      '<label class="f"><span>Extra message (optional)</span><textarea rows="3" data-set="careers.message" placeholder="e.g. Send your portfolio as one PDF under 10 MB.">' + esc(k.message) + '</textarea></label>' +
      '</section>';
  }
  function teamHTML() {
    var t = S.site.team, f = t.founders, ft = thumb(f.photo.src);
    function photoBox(src, ratio) { var u = thumb(src); return '<div class="im-ph" style="aspect-ratio:' + ratio + '">' + (u ? '<img src="' + esc(u) + '" alt="">' : '<span class="ph-person" aria-hidden="true"></span>') + (src.indexOf('pending:') === 0 ? '<span class="badge new">New</span>' : '') + '</div>'; }
    return '<div class="ed-head"><div><p class="kicker">Team page</p><h1 class="serif">Team</h1></div>' +
      '<a class="btn ghost sm" href="' + SITE_URL + 'team.html" target="_blank" rel="noopener">View on website</a></div>' +
      '<section class="card"><h2 class="serif">The founders &amp; philosophy</h2><div class="page-imgs"><figure class="im">' + photoBox(f.photo.src, '4/5') +
      '<div class="im-body">' + specHint('founders') +
      '<div class="im-actions"><label class="btn sm">' + (ft ? 'Replace photo' : 'Upload photo') + '<input type="file" accept="image/*" data-act="team-photo" data-i="founders" hidden></label>' +
      (f.photo.src ? '<button type="button" class="btn sm danger" data-act="team-photo-remove" data-i="founders">Remove photo</button>' : '') + '</div>' +
      '<label class="f"><span>Caption under the photo</span><input type="text" data-tf="caption" value="' + esc(f.photo.caption) + '"></label>' +
      '</div></figure></div>' +
      '<label class="f"><span>Philosophy line (shown as a quote)</span><input type="text" data-tf="quote" value="' + esc(f.quote) + '"></label>' +
      '<label class="f"><span>About the studio</span><textarea rows="4" data-tf="text">' + esc(f.text) + '</textarea></label>' +
      f.people.map(function (x, i) {
        return '<div class="seq"><div class="seq-head"><span class="kicker">Founder ' + pad(i + 1) + '</span><span class="sp"></span><button type="button" class="btn sm danger" data-act="founder-remove" data-i="' + i + '">Remove</button></div>' +
          '<label class="f"><span>Name (e.g. Ar. Firstname Lastname)</span><input type="text" data-fp="name" data-i="' + i + '" value="' + esc(x.name) + '"></label>' +
          '<label class="f"><span>A few lines about them</span><textarea rows="3" data-fp="bio" data-i="' + i + '">' + esc(x.bio) + '</textarea></label></div>';
      }).join('') +
      '<div><button type="button" class="btn sm ghost" data-act="founder-add">+ Add a founder</button></div></section>' +

      '<section class="card"><h2 class="serif">The crew</h2>' +
      '<label class="f"><span>Statement above the team</span><input type="text" data-tf="crewTitle" value="' + esc(t.crewTitle) + '"></label>' + specHint('portrait') +
      '<div class="li-list">' + t.people.map(function (x, i) {
        return '<figure class="li">' + photoBox(x.photo.src, '4/5') + '<div class="li-body">' +
          '<label class="f"><span>Name</span><input type="text" data-tm="name" data-i="' + i + '" value="' + esc(x.name) + '"></label>' +
          '<label class="f"><span>Role</span><input type="text" data-tm="role" data-i="' + i + '" value="' + esc(x.role) + '"></label>' +
          '<label class="f"><span>Group (for the filter)</span><select data-tm="group" data-i="' + i + '">' + GROUPS.map(function (g) { return '<option value="' + g[0] + '"' + (x.group === g[0] ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') + '</select></label>' +
          '<div class="im-actions"><label class="btn sm ghost">' + (x.photo.src ? 'Replace' : 'Photo') + '<input type="file" accept="image/*" data-act="team-photo" data-i="' + i + '" hidden></label>' +
          (x.photo.src ? '<button type="button" class="ic" data-act="team-photo-remove" data-i="' + i + '" aria-label="Remove photo">⌫</button>' : '') + '<span class="sp"></span>' +
          '<button type="button" class="ic" data-act="member-move" data-dir="-1" data-i="' + i + '" aria-label="Move earlier"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="ic" data-act="member-move" data-dir="1" data-i="' + i + '" aria-label="Move later"' + (i === t.people.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="btn sm danger" data-act="member-remove" data-i="' + i + '">Remove</button></div></div></figure>';
      }).join('') + '</div>' +
      '<div><button type="button" class="btn sm" data-act="member-add">+ Add a team member</button></div></section>';
  }
  function setPath(path, v) {
    var parts = path.split('.'), o = S.site.settings;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = v;
  }

  function pageCard(key, title, note, withCaption) {
    var im = S.site[key], t = thumb(im.src), isNew = im.src.indexOf('pending:') === 0;
    return '<figure class="im">' +
      '<div class="im-ph" style="aspect-ratio:16/9">' + (t ? '<img src="' + esc(t) + '" alt="' + esc(im.alt) + '">' : '') + (isNew ? '<span class="badge new">New</span>' : '') + '</div>' +
      '<div class="im-body"><h2 class="serif" style="font-size:24px;margin:0">' + esc(title) + '</h2><p class="hint" style="margin:0">' + esc(note) + '</p>' +
      (withCaption ? '<label class="f"><span>Caption</span><input type="text" data-page="' + key + '" data-pf="caption" value="' + esc(im.caption || '') + '"></label>' : '') +
      '<label class="f"><span>Describe the photo (for screen readers)</span><input type="text" data-page="' + key + '" data-pf="alt" value="' + esc(im.alt) + '"></label>' +
      specHint(key === 'heroImage' ? 'hero' : 'studio') + '<div class="im-actions"><label class="btn sm">Replace photo<input type="file" accept="image/*" data-act="replace-page" data-key="' + key + '" hidden></label></div>' +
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
    if (S.sel === 'fields') { ed.innerHTML = fieldsHTML(); return; }
    if (S.sel === 'contact') { ed.innerHTML = contactHTML(); return; }
    if (S.sel === 'careers') { ed.innerHTML = careersHTML(); return; }
    if (S.sel === 'maint') { ed.innerHTML = maintHTML(); return; }
    if (S.sel === 'team') { ed.innerHTML = teamHTML(); return; }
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

    if (t.dataset.sel != null) { select(SECTIONS.indexOf(t.dataset.sel) >= 0 ? t.dataset.sel : +t.dataset.sel); return; }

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
    } else if (act === 'li-place' && w) {
      (async function (key, jj) {
        try {
          var it = listOf(w, key)[jj], b = await (await fetch(thumb(it.src))).blob();
          it.src = await readImage(new File([b], 'layer-' + (jj + 1) + '.webp', { type: b.type || 'image/webp' }),
            Object.assign({}, SPECS[key === 'drawings' ? 'drawing' : 'frame'], { min: 0, align: alignOpts(w, key, jj, false) }));
          setDirty(true); renderEditor(); toast('Placement saved. It goes online when you publish.');
        } catch (err) { if (err.message !== 'Upload cancelled.') toast('Could not adjust: ' + err.message, 'err'); }
      })(t.dataset.list, j);
    } else if (act === 'recrop' && w) {
      (async function (im) {
        try {
          var b = await (await fetch(thumb(im.src))).blob();
          var sp = Object.assign(photoSpec(w), { minW: 0, minH: 0, label: 'Re-crop · ' + RATIOS[w.ratio].name });
          im.src = await readImage(new File([b], 'photo-' + (j + 1) + '.webp', { type: b.type || 'image/webp' }), sp);
          setDirty(true); renderList(); renderEditor(); toast('Photo re-cropped. It goes online when you publish.');
        } catch (err) { if (err.message !== 'Upload cancelled.') toast('Could not re-crop: ' + err.message, 'err'); }
      })(w.images[j]);
    } else if (act === 'cover' && w) {
      w.images.forEach(function (im, k) { im.cover = k === j; });
      setDirty(true); renderList(); renderEditor();
    } else if (act === 'img-move' && w) {
      var k2 = j + (+t.dataset.dir);
      if (k2 < 0 || k2 >= w.images.length) return;
      var x = w.images[j]; w.images[j] = w.images[k2]; w.images[k2] = x;
      setDirty(true); renderList(); renderEditor();
    } else if (act === 'fact-add' && w) {
      w.facts.push({ label: '', value: '' }); setDirty(true); renderEditor();
      var fl = document.querySelectorAll('[data-fact=label]'); if (fl.length) fl[fl.length - 1].focus();
    } else if (act === 'fact-remove' && w) {
      w.facts.splice(j, 1); setDirty(true); renderEditor();
    } else if (act === 'seq-add' && w) {
      w.sequences.push({ title: '', note: '', frames: [] }); setDirty(true); renderEditor();
    } else if (act === 'seq-remove' && w) {
      var q = w.sequences[+t.dataset.s];
      if (!confirm('Remove the concept sequence “' + (q.title || 'untitled') + '” and its ' + q.frames.length + ' frames?')) return;
      w.sequences.splice(+t.dataset.s, 1); setDirty(true); renderEditor();
    } else if (act === 'seq-move' && w) {
      var a1 = +t.dataset.s, b1 = a1 + (+t.dataset.dir);
      if (b1 < 0 || b1 >= w.sequences.length) return;
      var q1 = w.sequences[a1]; w.sequences[a1] = w.sequences[b1]; w.sequences[b1] = q1;
      setDirty(true); renderEditor();
    } else if ((act === 'li-move' || act === 'li-remove') && w) {
      var L = listOf(w, t.dataset.list); if (!L) return;
      if (act === 'li-remove') {
        if (!confirm('Remove this image?')) return;
        L.splice(j, 1);
      } else {
        var k3 = j + (+t.dataset.dir); if (k3 < 0 || k3 >= L.length) return;
        var y = L[j]; L[j] = L[k3]; L[k3] = y;
      }
      setDirty(true); renderEditor();
    } else if (act === 'founder-add') {
      S.site.team.founders.people.push({ name: '', bio: '' }); setDirty(true); renderEditor();
    } else if (act === 'founder-remove') {
      if (!confirm('Remove this founder?')) return;
      S.site.team.founders.people.splice(j, 1); setDirty(true); renderEditor();
    } else if (act === 'member-add') {
      S.site.team.people.push({ name: '', role: '', group: 'arch', photo: { src: '', alt: '' } }); setDirty(true); renderEditor();
      var ms = document.querySelectorAll('[data-tm=name]'); if (ms.length) ms[ms.length - 1].focus();
    } else if (act === 'member-remove') {
      if (!confirm('Remove ' + (S.site.team.people[j].name || 'this team member') + ' from the team page?')) return;
      S.site.team.people.splice(j, 1); setDirty(true); renderEditor();
    } else if (act === 'member-move') {
      var TP = S.site.team.people, k4 = j + (+t.dataset.dir); if (k4 < 0 || k4 >= TP.length) return;
      var tm = TP[j]; TP[j] = TP[k4]; TP[k4] = tm; setDirty(true); renderEditor();
    } else if (act === 'team-photo-remove') {
      var ph0 = t.dataset.i === 'founders' ? S.site.team.founders.photo : S.site.team.people[j].photo;
      ph0.src = ''; setDirty(true); renderEditor();
    } else if (act === 'phone-add') {
      S.site.settings.contact.phones.push({ number: '', whatsapp: true }); setDirty(true); renderEditor();
      var pl = document.querySelectorAll('[data-phone=number]'); if (pl.length) pl[pl.length - 1].focus();
    } else if (act === 'phone-remove') {
      S.site.settings.contact.phones.splice(j, 1); setDirty(true); renderEditor();
    } else if (act === 'phone-move') {
      var P = S.site.settings.contact.phones; if (j < 1) return;
      var z = P[j]; P[j] = P[j - 1]; P[j - 1] = z; setDirty(true); renderEditor();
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
    } else if (t.dataset.fact && w) {
      w.facts[+t.dataset.i][t.dataset.fact] = t.value; setDirty(true);
    } else if (t.dataset.seq && w) {
      w.sequences[+t.dataset.s][t.dataset.seq] = t.value; setDirty(true);
    } else if (t.dataset.li && w) {
      var L = listOf(w, t.dataset.list); if (L) { L[+t.dataset.i][t.dataset.li] = t.value; setDirty(true); }
    } else if (t.dataset.fld && t.type !== 'checkbox') {
      var fd = S.site.fields[+t.dataset.i];
      if (t.dataset.fld === 'alt') fd.image.alt = t.value; else fd[t.dataset.fld] = t.value;
      setDirty(true);
    } else if (t.dataset.tf) {
      if (t.dataset.tf === 'crewTitle') S.site.team.crewTitle = t.value;
      else if (t.dataset.tf === 'caption') S.site.team.founders.photo.caption = t.value;
      else S.site.team.founders[t.dataset.tf] = t.value;
      setDirty(true);
    } else if (t.dataset.fp) {
      S.site.team.founders.people[+t.dataset.i][t.dataset.fp] = t.value; setDirty(true);
    } else if (t.dataset.tm) {
      S.site.team.people[+t.dataset.i][t.dataset.tm] = t.value; setDirty(true);
    } else if (t.dataset.phone === 'number') {
      S.site.settings.contact.phones[+t.dataset.i].number = t.value; setDirty(true);
    } else if (t.dataset.set && t.type !== 'checkbox' && t.type !== 'radio') {
      setPath(t.dataset.set, t.dataset.set === 'contact.instagram' ? t.value.replace(/^@/, '') : t.value); setDirty(true);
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
    } else if (t.dataset.field === 'ratio' && w) {
      w.ratio = t.value; setDirty(true); renderEditor();
    } else if (t.dataset.field === 'fit' && w) {
      w.fit = t.checked ? 'whole' : 'fill'; setDirty(true); renderEditor();
    } else if (t.dataset.img === 'focus' && w) {
      w.images[+t.dataset.i].focus = t.value; setDirty(true); renderEditor();
    } else if (t.dataset.field === 'featured' && w) {
      w.featured = t.checked; setDirty(true); renderList();
    } else if (t.dataset.fld === 'hidden') {
      S.site.fields[+t.dataset.i].hidden = t.checked; setDirty(true);
    } else if (t.dataset.phone === 'whatsapp') {
      S.site.settings.contact.phones[+t.dataset.i].whatsapp = t.checked; setDirty(true);
    } else if (t.dataset.set && (t.type === 'checkbox' || t.type === 'radio')) {
      setPath(t.dataset.set, t.type === 'checkbox' ? t.checked : t.value);
      if (t.dataset.set === 'maintenance.on') renderList();
      setDirty(true); renderList(); renderEditor();
    } else if (t.dataset.act === 'li-add' && w) {
      var key = t.dataset.list, L = listOf(w, key), files = Array.prototype.slice.call(t.files), n0 = 0, auto = false;
      for (var q = 0; q < files.length; q++) {
        try {
          var ao = alignOpts(w, key, L.length, files.length > 1); ao.auto = auto;
          L.push({ src: await readImage(files[q], Object.assign({}, SPECS[key === 'drawings' ? 'drawing' : 'frame'], { align: ao })) }); n0++;
          if (ao.all) auto = true;
        } catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
      }
      t.value = '';
      if (n0) { setDirty(true); renderEditor(); toast(n0 + (n0 > 1 ? ' images added.' : ' image added.') + ' They go online when you publish.'); }
    } else if (t.dataset.act === 'li-replace' && w && t.files[0]) {
      try {
        var k2 = t.dataset.list, j2 = +t.dataset.i;
        listOf(w, k2)[j2].src = await readImage(t.files[0], Object.assign({}, SPECS[k2 === 'drawings' ? 'drawing' : 'frame'], { align: alignOpts(w, k2, j2, false) }));
        setDirty(true); renderEditor(); toast('Image replaced. It goes online when you publish.');
      } catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
      t.value = '';
    } else if (t.dataset.act === 'team-photo' && t.files[0]) {
      try {
        var fo = t.dataset.i === 'founders', ph1 = fo ? S.site.team.founders.photo : S.site.team.people[+t.dataset.i].photo;
        ph1.src = await readImage(t.files[0], fo ? 'founders' : 'portrait');
        setDirty(true); renderEditor(); toast('Photo added. It goes online when you publish.');
      } catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
      t.value = '';
    } else if (t.dataset.act === 'replace-field' && t.files[0]) {
      try { S.site.fields[+t.dataset.i].image.src = await readImage(t.files[0], 'field'); setDirty(true); renderEditor(); toast('Photo replaced. It goes online when you publish.'); }
      catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
    } else if (t.dataset.act === 'add-files') {
      await addFiles(Array.prototype.slice.call(t.files));
    } else if (t.dataset.act === 'replace' && w && t.files[0]) {
      try {
        w.images[+t.dataset.i].src = await readImage(t.files[0], photoSpec(w));
        setDirty(true); renderList(); renderEditor(); toast('Photo replaced. It goes online when you publish.');
      } catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
    } else if (t.dataset.act === 'replace-page' && t.files[0]) {
      try {
        S.site[t.dataset.key].src = await readImage(t.files[0], t.dataset.key === 'heroImage' ? 'hero' : 'studio');
        setDirty(true); renderList(); renderEditor(); toast('Photo replaced. It goes online when you publish.');
      } catch (err) { if (err.message !== 'Upload cancelled.') toast(err.message, 'err'); }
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
    var c = S.site.settings.contact;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.email).trim())) return 'Contact details: the email address does not look right.';
    for (var p2 = 0; p2 < c.phones.length; p2++) {
      if (String(c.phones[p2].number).replace(/\D/g, '').length < 8) return 'Contact details: phone ' + (p2 + 1) + ' is incomplete. Fix it or remove it.';
    }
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
          if (!uploads[pid]) uploads[pid] = 'images/works/' + (slugify(prefix) || 'photo') + '-' + pid + '.' + (S.pending[pid].ext || 'jpg');
          im.src = uploads[pid];
        }
      }
      mapImg(out.heroImage, 'hero');
      mapImg(out.studioImage, 'studio');
      out.works.forEach(function (w) { eachSrc(w, function (im) { mapImg(im, w.id); }); });
      eachSrc(out.fields, function (im) { mapImg(im, 'field'); });
      eachSrc(out, function (im) { mapImg(im, 'photo'); });

      var entries = [], pids = Object.keys(uploads);
      for (var n = 0; n < pids.length; n++) {
        status('Uploading photo ' + (n + 1) + ' of ' + pids.length + '…');
        var blob = await gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: { content: S.pending[pids[n]].base64, encoding: 'base64' } });
        entries.push({ path: uploads[pids[n]], mode: '100644', type: 'blob', sha: blob.sha });
      }

      // remove photos this editor uploaded earlier that nothing uses any more
      var used = {};
      eachSrc(out, function (im) { if (im.src) used[im.src] = 1; });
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
      S.sel = typeof keepSel === 'number' ? (keepSel < S.site.works.length ? keepSel : 'page') : keepSel;
      setDirty(false);
      renderList(); renderEditor();
      status('Published ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      toast('Published — live on the website now. Just refresh it. (New photos may take a minute to show everywhere.)', 'ok');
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
