/* naked matter — shared script for every page.
   Draws the header, menus, end band and footer, reads projects from
   content/site.json (edit them with the editor at /admin/), and runs the
   project sliders, lightbox, enquiry forms and the intro's Skip / Replay. */
(function () {
  'use strict';

  var PAGE = document.body.getAttribute('data-page') || '';
  var root = document.querySelector('.nm');
  var EMAIL = 'nakedmatterstudio@gmail.com';
  var PHONES = [{ tel: '+916235889200', show: '+91 62358 89200', wa: '916235889200' },
                { tel: '+918078191915', show: '+91 80781 91915', wa: '918078191915' }];
  var IG = 'https://www.instagram.com/naked_matter/';
  var CATS = [
    { id: 'architecture', name: 'Architecture' },
    { id: 'interior', name: 'Interior' },
    { id: 'landscaping', name: 'Landscaping' }
  ];
  var HOVER = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var params = new URLSearchParams(location.search);

  /* ---------- helpers ---------- */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function catName(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].name; return ''; }
  function wa(num, text) { return 'https://wa.me/' + num + '?text=' + encodeURIComponent(text); }
  var WA_HI = 'Hi naked matter, I’d like to talk about a project.';

  var I = {
    arrow: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    left: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    down: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    up: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    replay: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
    ig: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/></svg>',
    wa: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 20.4l1.3-4.1A8.6 8.6 0 1 1 8 19.3z"/><path d="M9.2 8.6c.2 3 3.2 6 6.2 6.2l1-1.4-2-1-1 .8a5.6 5.6 0 0 1-2.6-2.6l.8-1-1-2z"/></svg>',
    call: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h3.4l1.6 4-2.1 1.4a11 11 0 0 0 6.7 6.7L16 14l4 1.6V19a1.6 1.6 0 0 1-1.7 1.6A16.2 16.2 0 0 1 3.4 5.7 1.6 1.6 0 0 1 5 4z"/></svg>',
    mail: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  function cur(href) {
    // which nav item is the current page
    if (href === 'projects.html') return PAGE === 'projects' && !params.get('cat') || PAGE === 'project';
    if (href.indexOf('projects.html?cat=') === 0) return PAGE === 'projects' && href.split('=')[1] === params.get('cat');
    return { 'index.html': 'home', 'about.html': 'about', 'enquiry.html': 'enquiry', 'careers.html': 'careers' }[href] === PAGE;
  }
  function ac(href) { return cur(href) ? ' aria-current="page"' : ''; }

  /* ---------- header + mobile menu ---------- */
  function headerHTML() {
    var cats = CATS.map(function (c) {
      return '<a href="projects.html?cat=' + c.id + '"' + ac('projects.html?cat=' + c.id) + '>' + c.name + ' <small data-count="' + c.id + '"></small></a>';
    }).join('');
    return '<header class="hdr' + (PAGE === 'home' ? ' over wait' : '') + '" id="hdr">' +
      '<a class="logo" href="index.html" aria-label="naked matter, home">naked<br>matter<i>.</i></a>' +
      '<nav class="nav" aria-label="Main">' +
      '<a href="index.html"' + ac('index.html') + '>Home</a>' +
      '<a href="about.html"' + ac('about.html') + '>About Us</a>' +
      '<div class="dd"><a href="projects.html"' + (PAGE === 'projects' || PAGE === 'project' ? ' aria-current="page"' : '') + '>Projects</a>' +
      '<button class="dd-btn" type="button" aria-expanded="false" aria-controls="dd-projects" aria-label="Show project categories">' + I.down + '</button>' +
      '<div class="dd-menu" id="dd-projects">' + cats + '<hr><a href="projects.html"' + ac('projects.html') + '>All projects <small data-count="all"></small></a></div></div>' +
      '<a href="enquiry.html"' + ac('enquiry.html') + '>Project Enquiry</a>' +
      '<a href="careers.html"' + ac('careers.html') + '>Job Enquiry</a>' +
      '</nav>' +
      '<div class="hdr-end"><a class="icon-btn ig" href="' + IG + '" target="_blank" rel="noopener" aria-label="naked matter on Instagram">' + I.ig + '</a>' +
      '<button class="menu-btn" type="button" aria-expanded="false" aria-controls="mnav">Menu <i aria-hidden="true"></i></button></div>' +
      '</header>';
  }
  function mnavHTML() {
    var cats = CATS.map(function (c) {
      return '<li><a href="projects.html?cat=' + c.id + '"' + ac('projects.html?cat=' + c.id) + '>' + c.name + ' <small data-count="' + c.id + '"></small></a></li>';
    }).join('');
    return '<div class="mnav" id="mnav" role="dialog" aria-modal="true" aria-label="Menu">' +
      '<div class="mnav-top"><a class="logo" href="index.html" aria-label="naked matter, home">naked<br>matter<i>.</i></a>' +
      '<button class="menu-btn" type="button" data-close style="display:inline-flex">Close ' + I.close + '</button></div>' +
      '<ul class="mnav-list">' +
      '<li><a href="index.html"' + ac('index.html') + '>Home</a></li>' +
      '<li><a href="about.html"' + ac('about.html') + '>About Us</a></li>' +
      '<li><a href="projects.html"' + ac('projects.html') + '>Projects</a><ul class="mnav-sub">' + cats + '</ul></li>' +
      '<li><a href="enquiry.html"' + ac('enquiry.html') + '>Project Enquiry</a></li>' +
      '<li><a href="careers.html"' + ac('careers.html') + '>Job Enquiry</a></li>' +
      '</ul>' +
      '<div class="mnav-foot"><a href="mailto:' + EMAIL + '">' + EMAIL + '</a>' +
      PHONES.map(function (p) { return '<a href="tel:' + p.tel + '">' + p.show + '</a>'; }).join('') +
      '<a href="' + IG + '" target="_blank" rel="noopener">Instagram @naked_matter</a></div></div>';
  }

  function endHTML() {
    var replay = PAGE === 'home'
      ? '<button class="end-btn replay" type="button" data-replay><span class="dot">' + I.replay + '</span>Replay intro</button>'
      : '<a class="end-btn replay" href="index.html"><span class="dot">' + I.replay + '</span>Replay intro</a>';
    return '<section class="endband" aria-label="End of page"><div class="wrap">' +
      '<div style="display:flex;flex-direction:column;gap:8px"><p class="eyebrow">End of page</p><p class="h2">naked matter<span class="em">.</span> — art | architecture</p></div>' +
      '<div class="end-btns"><button class="end-btn top" type="button" data-top><span class="dot">' + I.up + '</span>Back to top</button>' + replay + '</div>' +
      '</div></section>';
  }

  function footHTML() {
    return '<footer class="foot dark"><div class="wrap">' +
      '<p class="foot-wm" aria-hidden="true">naked matter<i>.</i></p>' +
      '<div class="foot-grid">' +
      '<div><h4>Explore</h4><a href="index.html">Home</a><a href="about.html">About Us</a><a href="projects.html">Projects</a><a href="enquiry.html">Project Enquiry</a><a href="careers.html">Job Enquiry</a></div>' +
      '<div><h4>Projects</h4>' + CATS.map(function (c) { return '<a href="projects.html?cat=' + c.id + '">' + c.name + '</a>'; }).join('') + '</div>' +
      '<div><h4>Contact</h4><a href="mailto:' + EMAIL + '">' + EMAIL + '</a>' + PHONES.map(function (p) { return '<a href="tel:' + p.tel + '">' + p.show + '</a>'; }).join('') + '</div>' +
      '<div><h4>Follow</h4><a href="' + IG + '" target="_blank" rel="noopener">Instagram</a><a href="' + wa(PHONES[0].wa, WA_HI) + '" target="_blank" rel="noopener">WhatsApp</a></div>' +
      '</div>' +
      '<div class="foot-base"><span>© 2026 naked matter · art | architecture · Kasaragod, Kerala</span><span>It’s all about what you experience, your space, your life.</span></div>' +
      '</div></footer>' +
      '<div class="mbar' + (PAGE === 'home' ? ' wait' : '') + '" role="navigation" aria-label="Quick contact">' +
      '<a class="btn btn-clay" href="' + wa(PHONES[0].wa, WA_HI) + '" target="_blank" rel="noopener">' + I.wa + ' WhatsApp</a>' +
      '<a class="btn btn-light" href="tel:' + PHONES[0].tel + '">' + I.call + ' Call</a></div>';
  }

  function mount(id, html) { var el = document.getElementById(id); if (el) el.outerHTML = html; }
  mount('hdr', headerHTML());
  mount('end', endHTML());
  mount('foot', footHTML());
  document.body.insertAdjacentHTML('beforeend', mnavHTML());

  /* header behaviour */
  var hdr = $('#hdr'), dd = $('.dd'), mnav = $('#mnav'), menuBtn = $('.hdr .menu-btn');
  if (dd) {
    var ddBtn = $('.dd-btn', dd);
    ddBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !dd.classList.contains('open');
      dd.classList.toggle('open', open); ddBtn.setAttribute('aria-expanded', open);
    });
    document.addEventListener('click', function (e) {
      if (!dd.contains(e.target)) { dd.classList.remove('open'); ddBtn.setAttribute('aria-expanded', 'false'); }
    });
  }
  function setMenu(open) {
    mnav.classList.toggle('open', open);
    document.body.classList.toggle('lock', open);
    menuBtn.setAttribute('aria-expanded', open);
    if (open) $('[data-close]', mnav).focus(); else menuBtn.focus();
  }
  menuBtn.addEventListener('click', function () { setMenu(true); });
  $('[data-close]', mnav).addEventListener('click', function () { setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (mnav.classList.contains('open')) setMenu(false);
    if (dd) { dd.classList.remove('open'); }
  });

  // on Home the header sits over the hero photo until you scroll past it
  function headerState() {
    if (PAGE !== 'home') return;
    var hero = $('.hero');
    var over = hero && window.scrollY < hero.offsetHeight - hdr.offsetHeight;
    hdr.classList.toggle('over', !!over);
  }
  window.addEventListener('scroll', headerState, { passive: true });
  window.addEventListener('resize', headerState);
  headerState();

  // back to top
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-top]')) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // keep the mobile WhatsApp / Call bar off the end band and footer
  var mbar = $('.mbar'), endband = $('.endband');
  if (mbar && endband && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      var seen = en.some(function (x) { return x.isIntersecting; });
      mbar.classList.toggle('away', seen);
    }).observe(endband);
  }

  /* ---------- slider (used by project cards and the big project viewer) ---------- */
  function Slider(box, o) {
    var slides = $$('.slide', box), idx = 0, timer = null, playing = false, token = 0;
    var bars = $$('.card-bars i', box);
    function load(im) { if (im && im.dataset.src) { im.src = im.dataset.src; im.removeAttribute('data-src'); } }
    function paintBars() {
      bars.forEach(function (b, i) {
        b.classList.remove('on'); b.classList.toggle('done', i < idx);
        if (i === idx && playing) { void b.offsetWidth; b.classList.add('on'); }
      });
    }
    function go(i, user) {
      var n = slides.length; if (!n) return;
      i = (i + n) % n;
      var im = slides[i], my = ++token;
      load(im); load(slides[(i + 1) % n]);
      function show() {
        if (my !== token) return;
        slides.forEach(function (s, k) { s.classList.toggle('on', k === i); });
        idx = i; paintBars();
        if (o.onChange) o.onChange(i);
      }
      if (im.complete && im.naturalWidth) show(); else { im.addEventListener('load', show, { once: true }); im.addEventListener('error', show, { once: true }); }
      if (user && playing) restart();
    }
    function tick() { go(idx + 1); }
    function restart() { clearInterval(timer); timer = setInterval(tick, o.every); }
    function play(first) {
      if (playing || slides.length < 2) return;
      playing = true; box.classList.add('playing'); paintBars();
      load(slides[(idx + 1) % slides.length]);
      clearInterval(timer);
      timer = setTimeout(function () { tick(); restart(); }, first == null ? o.every : first);
    }
    function stop(reset) {
      playing = false; box.classList.remove('playing');
      clearTimeout(timer); clearInterval(timer);
      if (reset && idx !== 0) go(0); else paintBars();
    }
    box.style.setProperty('--dur', o.every + 'ms');
    return { go: go, play: play, stop: stop, get i() { return idx; }, get n() { return slides.length; } };
  }

  function autoplay(box, s, o) {
    if (HOVER) {
      box.addEventListener('mouseenter', function () { s.play(o.first); });
      box.addEventListener('mouseleave', function () { s.stop(o.resetOnLeave); });
      box.addEventListener('focusin', function () { s.play(o.first); });
      box.addEventListener('focusout', function () { s.stop(o.resetOnLeave); });
    } else if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (x) { if (x.isIntersecting) s.play(); else s.stop(false); });
      }, { threshold: 0.6 }).observe(box);
    }
  }

  /* ---------- project cards ---------- */
  function ordered(w) {
    // cover photo first, then the rest in the order set in the editor
    var imgs = (w.images || []).slice(), c = -1;
    imgs.forEach(function (im, i) { if (im.cover && c < 0) c = i; });
    if (c > 0) imgs.unshift(imgs.splice(c, 1)[0]);
    return imgs;
  }
  function metaLine(w) {
    var cats = (w.categories || []).map(catName).filter(Boolean).join(', ');
    return [cats, (w.place || '').split(',')[0]].filter(Boolean).join(' · ');
  }
  function cardHTML(w, eager) {
    var imgs = ordered(w), max = Math.min(imgs.length, 8);
    var slides = imgs.slice(0, max).map(function (im, i) {
      return i === 0
        ? '<img class="slide on" src="' + esc(im.src) + '" alt="' + esc(im.alt || w.title) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async">'
        : '<img class="slide" data-src="' + esc(im.src) + '" alt="" decoding="async">';
    }).join('');
    var bars = max > 1 ? '<div class="card-bars" aria-hidden="true">' + new Array(max + 1).join('<i></i>') + '</div>' : '';
    return '<a class="card" href="project.html?id=' + encodeURIComponent(w.id) + '">' +
      '<div class="card-media">' + slides + (imgs.length > 1 ? '<span class="card-count">' + imgs.length + ' photos</span>' : '') + bars + '</div>' +
      '<div class="card-text"><div><h3 class="h3">' + esc(w.title) + '</h3><p class="card-meta">' + esc(metaLine(w) || w.summary) + '</p></div>' +
      '<span class="card-arrow">' + I.arrow + '</span></div></a>';
  }
  function drawCards(el, works) {
    el.innerHTML = works.map(function (w, i) { return cardHTML(w, i < 3); }).join('');
    $$('.card', el).forEach(function (card) {
      var s = Slider($('.card-media', card), { every: HOVER ? 1500 : 2600 });
      autoplay(card, s, { first: 450, resetOnLeave: true });
    });
  }

  /* ---------- lightbox ---------- */
  var LB = null;
  function lightbox(imgs, start) {
    if (!LB) {
      document.body.insertAdjacentHTML('beforeend',
        '<div class="lb" role="dialog" aria-modal="true" aria-label="Photo viewer"><div class="lb-top"><span class="v-count" data-c></span>' +
        '<button class="v-btn" type="button" data-x aria-label="Close">' + I.close + '</button></div>' +
        '<div class="lb-stage"><img alt=""><button class="v-btn prev" type="button" aria-label="Previous photo">' + I.left + '</button>' +
        '<button class="v-btn next" type="button" aria-label="Next photo">' + I.arrow + '</button></div><p class="lb-cap" data-cap></p></div>');
      var el = $('.lb'), x0 = null;
      LB = { el: el, img: $('img', el), i: 0, imgs: [], back: null };
      LB.show = function (i) {
        var n = LB.imgs.length; LB.i = (i + n) % n; var im = LB.imgs[LB.i];
        LB.img.src = im.src; LB.img.alt = im.alt || '';
        $('[data-c]', el).textContent = (LB.i + 1) + ' / ' + n;
        $('[data-cap]', el).textContent = im.caption || '';
      };
      LB.close = function () { el.classList.remove('open'); document.body.classList.remove('lock'); if (LB.back) LB.back.focus(); };
      $('[data-x]', el).addEventListener('click', LB.close);
      $('.prev', el).addEventListener('click', function () { LB.show(LB.i - 1); });
      $('.next', el).addEventListener('click', function () { LB.show(LB.i + 1); });
      el.addEventListener('click', function (e) { if (e.target === el || e.target.classList.contains('lb-stage')) LB.close(); });
      document.addEventListener('keydown', function (e) {
        if (!el.classList.contains('open')) return;
        if (e.key === 'Escape') LB.close();
        if (e.key === 'ArrowLeft') LB.show(LB.i - 1);
        if (e.key === 'ArrowRight') LB.show(LB.i + 1);
      });
      el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      el.addEventListener('touchend', function (e) {
        if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) LB.show(LB.i + (dx < 0 ? 1 : -1));
      });
    }
    LB.imgs = imgs; LB.back = document.activeElement; LB.show(start);
    LB.el.classList.add('open'); document.body.classList.add('lock');
    $('[data-x]', LB.el).focus();
  }

  /* ---------- pages ---------- */
  function visible(data) {
    return (data.works || []).filter(function (w) { return !w.hidden && w.id && w.title && (w.images || []).length; })
      .map(function (w) {
        if (!Array.isArray(w.categories) || !w.categories.length) w.categories = ['architecture'];
        return w;
      });
  }
  function counts(works) {
    $$('[data-count]').forEach(function (el) {
      var c = el.getAttribute('data-count');
      el.textContent = c === 'all' ? works.length : works.filter(function (w) { return w.categories.indexOf(c) >= 0; }).length;
    });
  }

  function homePage(data, works) {
    // old links like …/naked-matter/#ram-earth now open the project page
    var h = location.hash.slice(1);
    if (h && works.some(function (w) { return w.id === h; })) { location.replace('project.html?id=' + encodeURIComponent(h)); return; }
    var hero = $('#hero-img');
    if (hero && data.heroImage && data.heroImage.src && hero.getAttribute('src') !== data.heroImage.src) {
      hero.src = data.heroImage.src; hero.alt = data.heroImage.alt || '';
    }
    heroTpl = $('.hero').outerHTML;
    var el = $('#home-projects');
    if (el) drawCards(el, works.slice(0, 6));
  }

  function aboutPage(data) {
    var st = $('#studio-img'), cap = $('#studio-cap');
    if (st && data.studioImage && data.studioImage.src) {
      st.src = data.studioImage.src; st.alt = data.studioImage.alt || '';
      if (cap) cap.textContent = data.studioImage.caption || '';
    }
  }

  function projectsPage(works) {
    var cat = params.get('cat'); if (!catName(cat)) cat = '';
    var list = cat ? works.filter(function (w) { return w.categories.indexOf(cat) >= 0; }) : works;
    $('#pj-title').textContent = cat ? catName(cat) : 'Projects';
    $('#pj-crumb').innerHTML = cat ? '<a href="projects.html">Projects</a><span>/</span><span>' + esc(catName(cat)) + '</span>' : '<span>Projects</span>';
    if (cat) document.title = catName(cat) + ' — naked matter';
    $('#pj-tabs').innerHTML = [{ id: '', name: 'All' }].concat(CATS).map(function (c) {
      var n = c.id ? works.filter(function (w) { return w.categories.indexOf(c.id) >= 0; }).length : works.length;
      return '<a class="tab" href="projects.html' + (c.id ? '?cat=' + c.id : '') + '"' + (c.id === cat ? ' aria-current="page"' : '') + '>' + c.name + ' <small>' + n + '</small></a>';
    }).join('');
    var grid = $('#pj-grid');
    if (list.length) drawCards(grid, list);
    else grid.outerHTML = '<div class="empty"><p class="h2">' + esc(catName(cat)) + ' projects are on their way.</p>' +
      '<p class="body">New work will be added here soon. Meanwhile, see all our projects or tell us about yours.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px"><a class="btn btn-dark" href="projects.html">All projects</a><a class="btn btn-line" href="enquiry.html">Project enquiry</a></div></div>';
  }

  function projectPage(works) {
    var id = params.get('id'), k = -1;
    works.forEach(function (w, i) { if (w.id === id) k = i; });
    var box = $('#project');
    if (k < 0) {
      box.innerHTML = '<section class="phead"><div class="wrap"><div class="phead-text"><p class="crumb"><a href="projects.html">Projects</a></p>' +
        '<h1 class="h1">This project could not be found.</h1><p class="body">It may have been renamed or removed.</p>' +
        '<div><a class="btn btn-dark" href="projects.html">See all projects</a></div></div></div></section>';
      return;
    }
    var w = works[k], imgs = ordered(w), cat = w.categories[0];
    document.title = w.title + ' — naked matter';
    var slides = imgs.map(function (im, i) {
      return i === 0 ? '<img class="slide on" src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || w.title) + '" fetchpriority="high">'
        : '<img class="slide" data-src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || '') + '">';
    }).join('');
    var thumbs = imgs.length > 1 ? '<div class="thumbs" role="group" aria-label="Choose a photo">' + imgs.map(function (im, i) {
      return '<button type="button" data-go="' + i + '" aria-label="Photo ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : '') + '><img src="' + esc(im.src) + '" alt="" loading="lazy"></button>';
    }).join('') + '</div>' : '';
    var facts = '<dl class="facts">' +
      '<dt>Category</dt><dd>' + w.categories.map(function (c) { return '<a href="projects.html?cat=' + c + '">' + esc(catName(c)) + '</a>'; }).join(', ') + '</dd>' +
      (w.place ? '<dt>Location</dt><dd>' + esc(w.place) + '</dd>' : '') +
      (w.matter ? '<dt>Materials</dt><dd>' + esc(w.matter) + '</dd>' : '') +
      '<dt>Photos</dt><dd>' + imgs.length + '</dd></dl>';
    var coll = imgs.map(function (im, i) {
      return '<figure style="margin:0"><button type="button" data-lb="' + i + '" aria-label="Open photo ' + (i + 1) + ' larger"><img src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || '') + '" loading="lazy"></button>' +
        (im.caption ? '<figcaption class="cap">' + esc(im.caption) + '</figcaption>' : '') + '</figure>';
    }).join('');
    var prev = works[(k - 1 + works.length) % works.length], next = works[(k + 1) % works.length];
    var pn = works.length > 1 ? '<nav class="pn" aria-label="More projects">' +
      '<a href="project.html?id=' + encodeURIComponent(prev.id) + '"><span class="eyebrow">← Previous</span><span class="h3">' + esc(prev.title) + '</span></a>' +
      '<a href="project.html?id=' + encodeURIComponent(next.id) + '"><span class="eyebrow">Next →</span><span class="h3">' + esc(next.title) + '</span></a></nav>' : '';

    box.innerHTML =
      '<section class="phead"><div class="wrap"><div class="phead-text">' +
      '<p class="crumb"><a href="projects.html">Projects</a><span>/</span><a href="projects.html?cat=' + cat + '">' + esc(catName(cat)) + '</a></p>' +
      '<h1 class="h1">' + esc(w.title) + '<span class="em">.</span></h1>' +
      (w.summary ? '<p class="lead">' + esc(w.summary) + (w.place ? ' — ' + esc(w.place) : '') + '</p>' : '') +
      '</div><a class="link hide-m" href="projects.html?cat=' + cat + '">All ' + esc(catName(cat).toLowerCase()) + ' ' + I.arrow + '</a></div></section>' +

      '<section style="padding:0 var(--pad)"><div class="wrap">' +
      '<div class="viewer" tabindex="0" aria-roledescription="carousel" aria-label="' + esc(w.title) + ' photos">' + slides +
      (imgs.length > 1 ? (HOVER ? '<span class="v-hint">Hover to play · ' + imgs.length + ' photos</span>' : '') +
        '<div class="v-ui"><span class="v-count" data-count-v>1 / ' + imgs.length + '</span><span class="v-cap" data-cap-v></span>' +
        '<span class="v-btns"><button class="v-btn" type="button" data-prev aria-label="Previous photo">' + I.left + '</button>' +
        '<button class="v-btn" type="button" data-next aria-label="Next photo">' + I.arrow + '</button></span></div>' : '') +
      '</div>' + thumbs + '</div></section>' +

      '<section class="sec tight"><div class="wrap split">' + facts +
      '<div style="display:flex;flex-direction:column;gap:18px;max-width:680px">' +
      (w.headline ? '<p class="h2">' + esc(w.headline) + '</p>' : '') +
      (w.description ? '<p class="body">' + esc(w.description) + '</p>' : '') +
      (w.closing ? '<p class="h3 em">' + esc(w.closing) + '</p>' : '') +
      '</div></div></section>' +

      '<section class="sec tight" style="padding-top:0"><div class="wrap">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:20px"><p class="h2">Collection</p><p class="small">' + imgs.length + ' photos · tap to enlarge</p></div>' +
      '<div class="coll">' + coll + '</div>' +
      '<div style="margin-top:56px">' + pn + '</div></div></section>';

    var vbox = $('.viewer', box);
    var s = Slider(vbox, {
      every: 3200,
      onChange: function (i) {
        var c = $('[data-count-v]', vbox); if (c) c.textContent = (i + 1) + ' / ' + imgs.length;
        var cp = $('[data-cap-v]', vbox); if (cp) cp.textContent = imgs[i].caption || '';
        $$('.thumbs button', box).forEach(function (b, j) { b.setAttribute('aria-current', j === i); if (j === i && b.scrollIntoView && b.parentNode.scrollWidth > b.parentNode.clientWidth) b.parentNode.scrollTo({ left: b.offsetLeft - b.parentNode.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); });
      }
    });
    var cp0 = $('[data-cap-v]', vbox); if (cp0) cp0.textContent = imgs[0].caption || '';
    autoplay(vbox, s, { first: 700, resetOnLeave: false });
    box.addEventListener('click', function (e) {
      var t = e.target.closest('[data-go],[data-prev],[data-next],[data-lb]'); if (!t) return;
      if (t.hasAttribute('data-go')) s.go(+t.getAttribute('data-go'), true);
      if (t.hasAttribute('data-prev')) s.go(s.i - 1, true);
      if (t.hasAttribute('data-next')) s.go(s.i + 1, true);
      if (t.hasAttribute('data-lb')) lightbox(imgs, +t.getAttribute('data-lb'));
    });
    vbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') s.go(s.i - 1, true);
      if (e.key === 'ArrowRight') s.go(s.i + 1, true);
    });
    var x0 = null;
    vbox.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    vbox.addEventListener('touchend', function (e) {
      if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) s.go(s.i + (dx < 0 ? 1 : -1), true);
    });
  }

  /* ---------- enquiry forms (open WhatsApp or the email app, filled in) ---------- */
  function forms() {
    $$('form[data-form]').forEach(function (f) {
      var kind = f.getAttribute('data-form');
      f.addEventListener('submit', function (e) { e.preventDefault(); });
      f.addEventListener('input', function (e) { var p = e.target.closest('.fld'); if (p) p.classList.remove('bad'); });
      f.addEventListener('click', function (e) {
        var b = e.target.closest('[data-send]'); if (!b) return;
        e.preventDefault();
        var bad = null;
        $$('[required]', f).forEach(function (el) {
          var ok = el.value.trim() && (el.type !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
          el.closest('.fld').classList.toggle('bad', !ok);
          if (!ok && !bad) bad = el;
        });
        if (bad) { bad.focus(); return; }
        var lines = [], name = '';
        $$('[name]', f).forEach(function (el) {
          var v = el.value.trim(); if (!v) return;
          if (el.name === 'Name') name = v;
          lines.push(el.name + ': ' + v);
        });
        var head = kind === 'job' ? 'Job enquiry' : 'Project enquiry';
        var viaWa = b.getAttribute('data-send') === 'wa';
        var text = 'Hi naked matter,\n\n' + head + ' from the website:\n\n' + lines.join('\n') +
          (kind === 'job' ? (viaWa ? '\n\nI can send my CV and portfolio here.' : '\n\n(CV and portfolio attached)') : '');
        if (viaWa) {
          window.open(wa(PHONES[0].wa, text), '_blank', 'noopener');
        } else {
          var pos = (f.querySelector('[name=Position]') || {}).value || '';
          var subject = head + (pos ? ' — ' + pos : '') + (name ? ' — ' + name : '');
          location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
        }
        var done = $('[data-done]', f); if (done) done.hidden = false;
      });
    });
  }

  /* ---------- home intro: skip & replay ---------- */
  var heroTpl = null;
  function bindSkip() {
    var b = $('[data-skip]');
    if (b) b.addEventListener('click', function () {
      root.classList.add('skipped');
      var i = $('.intro'); if (i) i.remove();
    });
  }
  if (PAGE === 'home') {
    heroTpl = $('.hero').outerHTML;
    bindSkip();
    document.addEventListener('click', function (e) {
      if (!e.target.closest('[data-replay]')) return;
      window.scrollTo(0, 0);
      root.classList.remove('skipped');
      var t = document.createElement('div'); t.innerHTML = heroTpl;
      $('.hero').replaceWith(t.firstElementChild);
      [hdr, mbar].forEach(function (el) { if (!el) return; el.classList.remove('wait'); void el.offsetWidth; el.classList.add('wait'); });
      headerState(); bindSkip();
    });
  }

  forms();

  /* ---------- content ---------- */
  if (['home', 'about', 'projects', 'project'].indexOf(PAGE) < 0 && !$('[data-count]')) return;
  fetch('content/site.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var works = visible(data);
      counts(works);
      if (PAGE === 'home') homePage(data, works);
      if (PAGE === 'about') aboutPage(data);
      if (PAGE === 'projects') projectsPage(works);
      if (PAGE === 'project') projectPage(works);
    })
    .catch(function () {
      var el = $('#home-projects') || $('#pj-grid') || $('#project');
      if (el) el.innerHTML = '<p class="body" style="padding:24px 0">Projects could not load. Please refresh the page.</p>';
    });
})();
