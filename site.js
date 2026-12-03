/* naked matter — draws the work list and project sections from content/site.json,
   and runs the intro's Skip / Replay buttons. Edit content with the editor at /admin/. */
(function () {
  'use strict';

  var root = document.querySelector('.nm');
  var heroTpl = null;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function coverOf(w) {
    var imgs = w.images || [];
    for (var i = 0; i < imgs.length; i++) if (imgs[i].cover) return imgs[i];
    return imgs[0] || null;
  }

  var ARROW = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
  var PAD = 'padding: clamp(88px, 10vw, 150px) clamp(20px, 4vw, 56px)';

  /* ---------- work list ---------- */
  function rowHTML(w, i) {
    var c = coverOf(w);
    var metaM = [w.summary, (w.place || '').split(',')[0]].filter(Boolean).join(' · ');
    return '<a class="row" href="#' + esc(w.id) + '">' +
      '<span style="font-size: 13px; color: #5E564D">' + pad(i + 1) + '</span>' +
      '<span><span class="serif nm-name">' + esc(w.title) + '</span><span class="meta-m">' + esc(metaM) + '</span></span>' +
      '<span class="meta" style="font-size: 14px; line-height: 1.55; color: #4A433B">' + esc(w.summary) + (w.place ? '<br>' + esc(w.place) : '') + '</span>' +
      '<span class="thumb">' + (c ? '<img src="' + esc(c.src) + '" alt="" loading="lazy">' : '') + '</span>' +
      '<span class="arrow">' + ARROW + '</span></a>';
  }

  /* ---------- project layouts ---------- */
  function eyebrow(label, color) {
    return '<p class="eyebrow" data-label="' + esc(label) + '" style="margin: 0; color: ' + color + '">' + esc(label) + '</p>';
  }
  function metaList(w, dt) {
    var rows = '';
    if (w.place) rows += '<dt style="color: ' + dt + '">Place</dt><dd style="margin: 0">' + esc(w.place) + '</dd>';
    if (w.matter) rows += '<dt style="color: ' + dt + '">Matter</dt><dd style="margin: 0">' + esc(w.matter) + '</dd>';
    return rows ? '<dl style="margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 10px 28px; font-size: 14px">' + rows + '</dl>' : '';
  }
  function img(im, eager) {
    return '<img src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || '') + '"' + (eager ? '' : ' loading="lazy"') + '>';
  }

  // Dark gallery: rows of 2, 2, 3 photos on a 12-column grid
  function gallery(w, k) {
    var imgs = w.images || [], html = '', i = 0, r = 0, n = 0;
    var ROWS = [
      { n: 2, spans: ['c8', 'c4'], h: 'hA' },
      { n: 2, spans: ['c5', 'c7'], h: 'hB' },
      { n: 3, spans: ['c4', 'c4', 'c4'], h: 'hC' }
    ];
    while (i < imgs.length) {
      var row = ROWS[r % 3], left = imgs.length - i, spans = row.spans, h = row.h;
      if (left < row.n) { spans = left === 1 ? ['c12'] : ['c6', 'c6']; h = left === 1 ? 'hA' : 'hB'; }
      for (var j = 0; j < spans.length && i < imgs.length; j++, i++) {
        n++;
        html += '<figure class="' + spans[j] + '" style="margin: 0"><div class="ph ' + h + '">' + img(imgs[i]) + '</div>' +
          (imgs[i].caption ? '<figcaption class="cap" style="color: #A59C90"><span>' + pad(n) + '</span><span>' + esc(imgs[i].caption) + '</span></figcaption>' : '') +
          '</figure>';
      }
      r++;
    }
    return '<section id="' + esc(w.id) + '" class="dark" style="' + PAD + '"><div style="max-width: 1328px; margin: 0 auto">' +
      '<div style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 32px 64px; margin-bottom: clamp(48px, 6vw, 88px)">' +
      '<div style="display: flex; flex-direction: column; gap: 20px; min-width: 0">' + eyebrow('Project ' + pad(k), '#A59C90') +
      '<h2 class="serif rv" style="margin: 0; font-size: clamp(64px, 11vw, 168px); line-height: .82; letter-spacing: -.045em; overflow-wrap: anywhere">' + esc(w.title) + '<span style="color: #D7774F">.</span></h2></div>' +
      '<div style="flex: 0 1 420px; display: flex; flex-direction: column; gap: 24px">' +
      (w.description ? '<p style="margin: 0; font-size: 17px; line-height: 1.65; color: #D3CABE">' + esc(w.description) + '</p>' : '') +
      metaList(w, '#A59C90') + '</div></div>' +
      '<div class="g12">' + html + '</div></div></section>';
  }

  // Light: text sticky on the left, photos on the right
  function side(w, k) {
    var imgs = w.images || [], rest = imgs.slice(1), html = '';
    if (imgs[0]) html += figure(imgs[0], '16 / 10', '1 / -1');
    rest.forEach(function (im) { html += figure(im, '4 / 3', rest.length === 1 ? '1 / -1' : ''); });
    function figure(im, ratio, col) {
      return '<figure style="margin: 0' + (col ? '; grid-column: ' + col : '') + '"><div class="ph" style="aspect-ratio: ' + ratio + '">' + img(im) + '</div>' +
        (im.caption ? '<figcaption class="cap" style="color: #5E564D"><span>' + esc(im.caption) + '</span></figcaption>' : '') + '</figure>';
    }
    return '<section id="' + esc(w.id) + '" style="' + PAD + '"><div style="max-width: 1328px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 48px 64px; align-items: flex-start">' +
      '<div style="flex: 1 1 320px; display: flex; flex-direction: column; gap: 24px; position: sticky; top: 40px; min-width: 0">' + eyebrow('Project ' + pad(k), '#5E564D') +
      '<h2 class="serif" style="margin: 0; font-size: clamp(56px, 7vw, 112px); line-height: .88; letter-spacing: -.04em; text-wrap: balance; overflow-wrap: anywhere">' + esc(w.title) + '<span style="color: #9C4322">.</span></h2>' +
      (w.description ? '<p style="margin: 0; max-width: 380px; font-size: 17px; line-height: 1.65; color: #4A433B">' + esc(w.description) + '</p>' : '') +
      metaList(w, '#5E564D') + '</div>' +
      '<div style="flex: 2 1 560px; min-width: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 16px">' + html + '</div></div></section>';
  }

  // Laterite story: big question, photos with italic lines, closing sentence
  function story(w, k) {
    var html = (w.images || []).map(function (im) {
      return '<figure style="margin: 0"><div class="ph" style="aspect-ratio: 4 / 5; background: #4E2111">' + img(im) + '</div>' +
        (im.caption ? '<figcaption class="serif" style="margin-top: 16px; font-size: 24px; line-height: 1.2; font-style: italic">' + esc(im.caption) + '</figcaption>' : '') + '</figure>';
    }).join('');
    var label = 'Project ' + pad(k) + (w.place ? ' — ' + w.place : '');
    return '<section id="' + esc(w.id) + '" style="background: #6B2E18; color: #EEE8DF; ' + PAD + '">' +
      '<div style="max-width: 1328px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 56px 72px; align-items: flex-start">' +
      '<div style="flex: 1 1 360px; display: flex; flex-direction: column; gap: 28px; position: sticky; top: 40px; min-width: 0">' + eyebrow(label, '#E2C9B8') +
      '<h2 class="serif" style="margin: 0; font-size: clamp(44px, 5.4vw, 84px); line-height: .98; letter-spacing: -.025em; text-wrap: balance">' + esc(w.headline || w.title) + '</h2>' +
      (w.description ? '<p style="margin: 0; max-width: 420px; font-size: 17px; line-height: 1.65; color: #E2C9B8">' + esc(w.description) + '</p>' : '') + '</div>' +
      '<div style="flex: 1.4 1 520px; min-width: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 48px 20px">' + html + '</div></div>' +
      (w.closing ? '<p class="serif rv" style="max-width: 1100px; margin: clamp(88px, 10vw, 140px) auto 0; text-align: center; font-size: clamp(40px, 5.6vw, 88px); line-height: 1; letter-spacing: -.03em; text-wrap: balance">' + esc(w.closing) + '</p>' : '') +
      '</section>';
  }

  var LAYOUTS = { gallery: gallery, side: side, story: story };

  /* ---------- apply content ---------- */
  function apply(data) {
    var works = (data.works || []).filter(function (w) { return !w.hidden && w.id && w.title; });
    document.getElementById('work-rows').innerHTML = works.map(rowHTML).join('');
    document.getElementById('projects').innerHTML = works.map(function (w, i) {
      return (LAYOUTS[w.layout] || gallery)(w, i + 1);
    }).join('');

    var hero = document.getElementById('hero-img');
    if (hero && data.heroImage && data.heroImage.src && hero.getAttribute('src') !== data.heroImage.src) {
      hero.src = data.heroImage.src;
      hero.alt = data.heroImage.alt || '';
    }
    var st = document.getElementById('studio-img'), cap = document.getElementById('studio-cap');
    if (st && data.studioImage && data.studioImage.src) {
      st.src = data.studioImage.src;
      st.alt = data.studioImage.alt || '';
      if (cap) {
        cap.innerHTML = data.studioImage.caption ? '<span>' + esc(data.studioImage.caption) + '</span>' : '';
      }
    }
  }

  function numberSections() {
    var n = 0;
    document.querySelectorAll('.eyebrow[data-label]').forEach(function (el) {
      n++;
      el.textContent = '( ' + pad(n) + ' ) ' + el.getAttribute('data-label');
    });
  }

  /* ---------- intro: skip & replay ---------- */
  function bindSkip() {
    var b = document.querySelector('[data-skip]');
    if (b) b.addEventListener('click', function () {
      root.classList.add('skipped');
      var i = document.querySelector('.intro');
      if (i) i.remove();
    });
  }
  bindSkip();
  var replay = document.querySelector('[data-replay]');
  if (replay) replay.addEventListener('click', function () {
    window.scrollTo(0, 0);
    root.classList.remove('skipped');
    var t = document.createElement('div');
    t.innerHTML = heroTpl || document.querySelector('.hero').outerHTML;
    document.querySelector('.hero').replaceWith(t.firstElementChild);
    bindSkip();
  });

  heroTpl = document.querySelector('.hero').outerHTML;
  fetch('content/site.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      apply(data);
      // keep Replay in step with the hero image from the content file
      var t = document.createElement('div');
      t.innerHTML = heroTpl;
      var im = t.querySelector('#hero-img'), cur = document.getElementById('hero-img');
      if (im && cur) { im.setAttribute('src', cur.getAttribute('src')); im.setAttribute('alt', cur.getAttribute('alt')); }
      heroTpl = t.innerHTML;
      if (location.hash) {
        var target = document.getElementById(location.hash.slice(1));
        if (target) target.scrollIntoView();
      }
    })
    .catch(function () {
      document.getElementById('work-rows').innerHTML =
        '<p style="margin: 0; padding: 26px 0; border-top: 1px solid rgba(21,18,15,.2); color: #5E564D">Projects could not load. Please refresh the page.</p>';
    })
    .then(numberSections);
})();
