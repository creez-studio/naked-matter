/* naked matter — shared script for every page.
   Draws the header, menus, end band and footer, reads projects from
   content/site.json (edit them with the editor at /admin/), and runs the
   project sliders, lightbox, enquiry forms and the intro's Skip / Replay. */
(function () {
  'use strict';

  var PAGE = document.body.getAttribute('data-page') || '';
  var root = document.querySelector('.nm');
  // Home intro plays once per visit; later visits (and Replay intro) are handled below
  var SEEN = PAGE === 'home' && document.documentElement.classList.contains('nm-seen');
  if (SEEN) root.classList.add('skipped'); // the intro stays in the page (hidden) so Replay intro can play it
  else if (PAGE === 'home') { try { sessionStorage.setItem('nm_intro', '1'); } catch (e) {} }

  // loading mark: never on normal page changes. It shows on a refresh, or if a page
  // is still loading after 0.9 s, over the dimmed page, and leaves as soon as it is ready.
  (function () {
    var ld = document.querySelector('.loader'); if (!ld) return;
    if (PAGE === 'home' && !SEEN) { ld.parentNode.removeChild(ld); return; } // the intro plays instead
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var shownAt = 0, done = false, wait = null;
    function show() { if (done || shownAt) return; shownAt = Date.now(); ld.classList.add('on'); }
    function hide() {
      if (done) return; done = true; clearTimeout(wait);
      var left = shownAt ? Math.max(0, 500 - (Date.now() - shownAt)) : 0;
      setTimeout(function () { ld.classList.remove('on'); setTimeout(function () { if (ld.parentNode) ld.parentNode.removeChild(ld); }, 500); }, left);
    }
    if (document.readyState === 'complete') { if (nav.type === 'reload') { show(); hide(); } else hide(); return; }
    if (nav.type === 'reload') show(); else wait = setTimeout(show, 900);
    window.addEventListener('load', hide);
    setTimeout(hide, 8000);
  })();
  // contact details and careers switches come from content/site.json → settings
  // (set in the editor). The last copy is kept in localStorage so pages draw right away.
  var DEF = {
    contact: { email: 'nakedmatterstudio@gmail.com', phones: [{ number: '+91 62358 89200', whatsapp: true }, { number: '+91 80781 91915', whatsapp: true }], instagram: 'naked_matter', location: 'Kasaragod, Kerala' },
    careers: { showTab: true, portalOpen: true, internship: 'hidden', internDuration: '', message: '' }
  };
  function norm(s) {
    s = s || {};
    var c = Object.assign({}, DEF.contact, s.contact || {}), k = Object.assign({}, DEF.careers, s.careers || {});
    var phones = (Array.isArray(c.phones) ? c.phones : []).filter(function (p) { return p && String(p.number || '').replace(/\D/g, '').length >= 6; }).map(function (p) {
      var raw = String(p.number).trim(), d = raw.replace(/\D/g, '');
      if (raw.charAt(0) !== '+' && d.length === 10) d = '91' + d;
      return { show: raw, tel: '+' + d, wa: p.whatsapp === false ? '' : d };
    });
    var ig = String(c.instagram || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[@\/]/g, '');
    return {
      email: String(c.email || DEF.contact.email).trim(), phones: phones, ig: ig,
      igUrl: ig ? 'https://www.instagram.com/' + ig + '/' : '', location: c.location || '',
      jobs: k.showTab !== false, portal: k.showTab !== false && k.portalOpen !== false,
      intern: ['accepting', 'closed', 'full'].indexOf(k.internship) >= 0 ? k.internship : 'hidden',
      internDuration: k.internDuration || '', jobsMsg: k.message || '',
      maint: (function (m) { m = s.maintenance || {}; return { on: !!m.on, msg: m.message || '', until: m.until || '' }; })(),
      hiring: k.hiringOn ? String(k.hiringRoles || '').split(/\n|,/).map(function (r) { return r.trim(); }).filter(Boolean) : []
    };
  }
  var SET = (function () { try { return norm(JSON.parse(localStorage.getItem('nm_settings') || 'null')); } catch (e) { return norm(null); } })();
  function EMAILx() { return SET.email; }
  function waNum() { for (var i = 0; i < SET.phones.length; i++) if (SET.phones[i].wa) return SET.phones[i].wa; return ''; }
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
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V19h12V9.5"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  function cur(href) {
    // which nav item is the current page
    if (href === 'projects.html') return PAGE === 'projects' && !params.get('cat') || PAGE === 'project';
    if (href.indexOf('projects.html?cat=') === 0) return PAGE === 'projects' && href.split('=')[1] === params.get('cat');
    return { 'index.html': 'home', 'about.html': 'about', 'team.html': 'team', 'enquiry.html': 'enquiry', 'careers.html': 'careers' }[href] === PAGE;
  }
  function ac(href) { return cur(href) ? ' aria-current="page"' : ''; }

  /* ---------- header + mobile menu ---------- */
  function jobsLink(tag) {
    if (!SET.jobs) return '';
    var a = '<a href="careers.html"' + ac('careers.html') + '>Job Enquiry</a>';
    return tag ? '<' + tag + '>' + a + '</' + tag + '>' : a;
  }
  function phoneLinks() { return SET.phones.map(function (p) { return '<a href="tel:' + p.tel + '">' + esc(p.show) + '</a>'; }).join(''); }
  // Home: header and quick bar fade in at the end of the intro. When they are redrawn
  // later (new settings arrived), keep them on the same clock.
  var redraw = false;
  function waitAttr(delay) {
    if (PAGE !== 'home' || root.classList.contains('skipped')) return '';
    if (!redraw) return ' wait"';
    var left = delay - performance.now() / 1000;
    return left < -1 ? '"' : ' wait" style="animation-delay:' + left.toFixed(2) + 's"';
  }
  function headerHTML() {
    var cats = CATS.map(function (c) {
      return '<a href="projects.html?cat=' + c.id + '"' + ac('projects.html?cat=' + c.id) + '>' + c.name + ' <small data-count="' + c.id + '"></small></a>';
    }).join('');
    var wt = waitAttr(5.25);
    return '<header id="hdr" class="hdr' + (PAGE === 'home' ? ' over' : '') + (wt || '"') + '>' +
      '<a class="logo" href="index.html" aria-label="naked matter, home">naked<br>matter<i>.</i></a>' +
      '<nav class="nav" aria-label="Main">' +
      '<a href="index.html"' + ac('index.html') + '>Home</a>' +
      '<a href="about.html"' + ac('about.html') + '>About Us</a>' +
      '<a href="team.html"' + ac('team.html') + '>Team</a>' +
      '<div class="dd"><a href="projects.html"' + (PAGE === 'projects' || PAGE === 'project' ? ' aria-current="page"' : '') + '>Projects</a>' +
      '<button class="dd-btn" type="button" aria-expanded="false" aria-controls="dd-projects" aria-label="Show project categories">' + I.down + '</button>' +
      '<div class="dd-menu" id="dd-projects">' + cats + '<hr><a href="projects.html"' + ac('projects.html') + '>All projects <small data-count="all"></small></a></div></div>' +
      '<a href="enquiry.html"' + ac('enquiry.html') + '>Project Enquiry</a>' + jobsLink() +
      '</nav>' +
      '<div class="hdr-end">' + (SET.igUrl ? '<a class="icon-btn ig" href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener" aria-label="naked matter on Instagram">' + I.ig + '</a>' : '') +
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
      '<li><a href="team.html"' + ac('team.html') + '>Team</a></li>' +
      '<li><a href="projects.html"' + ac('projects.html') + '>Projects</a><ul class="mnav-sub">' + cats + '</ul></li>' +
      '<li><a href="enquiry.html"' + ac('enquiry.html') + '>Project Enquiry</a></li>' + jobsLink('li') +
      '</ul>' +
      '<div class="mnav-foot"><a href="mailto:' + esc(EMAILx()) + '">' + esc(EMAILx()) + '</a>' + phoneLinks() +
      (SET.igUrl ? '<a href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener">Instagram @' + esc(SET.ig) + '</a>' : '') + '</div></div>';
  }

  // the page after this one, in menu order (project pages go to the next project once loaded)
  function nextPage() {
    var order = [['index.html', 'home', 'About Us'], ['about.html', 'about', 'Team'], ['team.html', 'team', 'Projects'], ['projects.html', 'projects', 'Project Enquiry'],
      ['project.html', 'project', 'All projects'], ['enquiry.html', 'enquiry', SET.jobs ? 'Job Enquiry' : 'Home'], ['careers.html', 'careers', 'Home']];
    var go = { 'About Us': 'about.html', 'Team': 'team.html', 'Projects': 'projects.html', 'Project Enquiry': 'enquiry.html', 'All projects': 'projects.html', 'Job Enquiry': 'careers.html', 'Home': 'index.html' };
    for (var i = 0; i < order.length; i++) if (order[i][1] === PAGE) return { name: order[i][2], href: go[order[i][2]] };
    return { name: 'Home', href: 'index.html' };
  }
  function endHTML() {
    var replay = PAGE === 'home'
      ? '<button class="end-btn replay" type="button" data-replay><span class="dot">' + I.replay + '</span>Replay intro</button>'
      : '<a class="end-btn replay" href="index.html"><span class="dot">' + I.replay + '</span>Replay intro</a>';
    return '<section class="endband" aria-label="End of page"><div class="wrap">' +
      '<div style="display:flex;flex-direction:column;gap:8px"><p class="eyebrow">naked matter<span class="em">.</span> — art | architecture</p>' +
      '<p class="h2 roll">It’s all about <span class="roll-w" aria-hidden="true"><span>your experience.</span><span>your space.</span><span>your life.</span><span>your experience.</span></span>' +
      '<span class="sr">your experience, your space, your life.</span></p></div>' +
      '<div class="end-btns"><button class="end-btn top" type="button" data-top><span class="dot">' + I.up + '</span>Back to top</button>' + replay + '</div>' +
      '<nav class="end-nav" aria-label="Keep browsing">' +
      (PAGE !== 'home' ? '<a class="end-ic" href="index.html" aria-label="Home">' + I.home + '<span>Home</span></a>' : '') +
      '<a class="end-ic next" href="' + nextPage().href + '" data-next-page aria-label="Next: ' + nextPage().name + '"><span>' + nextPage().name + '</span>' + I.arrow + '</a></nav>' +
      '</div></section>';
  }

  function footHTML() {
    var w = waNum(), p0 = SET.phones[0];
    var wt = waitAttr(5.6);
    return '<footer class="foot dark" id="foot"><div class="wrap">' +
      '<p class="foot-wm" aria-hidden="true">naked matter<i>.</i></p>' +
      '<div class="foot-grid">' +
      '<div><h4>Explore</h4><a href="index.html">Home</a><a href="about.html">About Us</a><a href="team.html">Team</a><a href="projects.html">Projects</a><a href="enquiry.html">Project Enquiry</a>' + jobsLink() + '</div>' +
      '<div><h4>Projects</h4>' + CATS.map(function (c) { return '<a href="projects.html?cat=' + c.id + '">' + c.name + '</a>'; }).join('') + '</div>' +
      '<div><h4>Contact</h4><a href="mailto:' + esc(EMAILx()) + '">' + esc(EMAILx()) + '</a>' + phoneLinks() + '</div>' +
      '<div><h4>Follow</h4>' + (SET.igUrl ? '<a href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener">Instagram</a>' : '') +
      (w ? '<a href="' + wa(w, WA_HI) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '</div>' +
      '</div>' +
      '<div class="foot-base"><span>© 2026 naked matter · art | architecture' + (SET.location ? ' · ' + esc(SET.location) : '') + '</span><span>It’s all about what you experience, your space, your life.</span></div>' +
      '</div></footer>' +
      (w || p0 ? '<div id="mbar" class="mbar' + (wt || '"') + ' role="navigation" aria-label="Quick contact">' +
        (w ? '<a class="btn btn-clay" href="' + wa(w, WA_HI) + '" target="_blank" rel="noopener">' + I.wa + ' WhatsApp</a>' : '') +
        (p0 ? '<a class="btn btn-light" href="tel:' + p0.tel + '">' + I.call + ' Call</a>' : '') + '</div>' : '');
  }

  function mount(id, html) { var el = document.getElementById(id); if (el) el.outerHTML = html; }
  function drawChrome(again) {
    redraw = again;
    if (again) {
      ['mnav', 'mbar'].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
    }
    mount('hdr', headerHTML());
    if (!again) mount('end', endHTML());
    mount('foot', footHTML());
    var m = document.getElementById('mbar'), f = document.getElementById('foot');
    if (m && f && m.previousElementSibling !== f) f.insertAdjacentElement('afterend', m);
    document.body.insertAdjacentHTML('beforeend', mnavHTML());
    headerState(); watchMbar();
  }

  /* header behaviour (delegated, so it keeps working when the header is redrawn) */
  function setMenu(open) {
    var mnav = $('#mnav'), menuBtn = $('.hdr .menu-btn');
    mnav.classList.toggle('open', open);
    document.body.classList.toggle('lock', open);
    menuBtn.setAttribute('aria-expanded', open);
    if (open) $('[data-close]', mnav).focus(); else menuBtn.focus();
  }
  function closeDd() { var d = $('.dd'); if (d) { d.classList.remove('open'); $('.dd-btn', d).setAttribute('aria-expanded', 'false'); } }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.dd-btn');
    if (b) {
      var d = b.closest('.dd'), open = !d.classList.contains('open');
      d.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
      return;
    }
    if (!e.target.closest('.dd')) closeDd();
    if (e.target.closest('.hdr .menu-btn')) setMenu(true);
    else if (e.target.closest('#mnav [data-close]')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var mnav = $('#mnav');
    if (mnav && mnav.classList.contains('open')) setMenu(false);
    closeDd();
  });

  // on Home the header sits over the hero photo until you scroll past it
  function headerState() {
    if (PAGE !== 'home') return;
    var hero = $('.hero'), hdr = $('#hdr');
    if (!hdr) return;
    var over = hero && window.scrollY < hero.offsetHeight - hdr.offsetHeight;
    hdr.classList.toggle('over', !!over);
  }
  window.addEventListener('scroll', headerState, { passive: true });
  window.addEventListener('resize', headerState);

  // back to top
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-top]')) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // keep the mobile WhatsApp / Call bar off the end band and footer
  var mbarIO = null;
  function watchMbar() {
    var endband = $('.endband');
    if (!endband || !('IntersectionObserver' in window)) return;
    if (!mbarIO) mbarIO = new IntersectionObserver(function (en) {
      var seen = en.some(function (x) { return x.isIntersecting; }), m = $('.mbar');
      if (m) m.classList.toggle('away', seen);
    });
    mbarIO.disconnect(); mbarIO.observe(endband);
  }
  drawChrome(false);

  /* contact details written into the pages (asides, Home contact rows, form notes) */
  function asideHTML() {
    return '<a href="mailto:' + esc(EMAILx()) + '"><small>Email</small>' + esc(EMAILx()) + '</a>' +
      SET.phones.map(function (p) { return '<a href="tel:' + p.tel + '"><small>Phone' + (p.wa ? ' · WhatsApp' : '') + '</small>' + esc(p.show) + '</a>'; }).join('') +
      (SET.igUrl ? '<a href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener"><small>Instagram</small>@' + esc(SET.ig) + '</a>' : '') +
      (SET.location ? '<div><small>Studio</small>' + esc(SET.location) + '</div>' : '');
  }
  function rowsHTML() {
    var mailto = 'mailto:' + esc(EMAILx()) + '?subject=Project%20enquiry';
    return '<div class="crow"><div><span class="eyebrow">Email</span><a class="cval" href="' + mailto + '">' + esc(EMAILx()) + '</a></div>' +
      '<a class="icon-btn" href="' + mailto + '" aria-label="Send an email to naked matter">' + I.mail + '</a></div>' +
      SET.phones.map(function (p) {
        return '<div class="crow"><div><span class="eyebrow">Phone' + (p.wa ? ' · WhatsApp' : '') + '</span><a class="cval" href="tel:' + p.tel + '">' + esc(p.show) + '</a></div>' +
          '<div class="crow-btns">' + (p.wa ? '<a class="btn btn-ghost" href="' + wa(p.wa, WA_HI) + '" target="_blank" rel="noopener" aria-label="WhatsApp ' + esc(p.show) + '">WhatsApp</a>' : '') +
          '<a class="btn btn-light" href="tel:' + p.tel + '" aria-label="Call ' + esc(p.show) + '">Call</a></div></div>';
      }).join('') +
      (SET.igUrl ? '<div class="crow"><div><span class="eyebrow">Instagram</span><a class="cval" href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener">@' + esc(SET.ig) + '</a></div>' +
        '<a class="icon-btn" href="' + esc(SET.igUrl) + '" target="_blank" rel="noopener" aria-label="Open naked matter on Instagram">' + I.ig + '</a></div>' : '');
  }
  function pageContact() {
    $$('[data-contact-aside]').forEach(function (el) { el.innerHTML = asideHTML(); });
    $$('[data-contact-rows]').forEach(function (el) { el.innerHTML = rowsHTML(); });
    $$('[data-done]').forEach(function (el) {
      var p = el.closest('form[data-form=job]') ? null : SET.phones.filter(function (x) { return x.wa; })[0];
      el.innerHTML = 'If nothing opened, write to <a href="mailto:' + esc(EMAILx()) + '" style="text-decoration: underline">' + esc(EMAILx()) + '</a>' + (p ? ' or WhatsApp ' + esc(p.show) : '') + '.';
    });
    $$('.nm a[href^="mailto:"]').forEach(function (a) {
      var h = a.getAttribute('href'), q = h.indexOf('?');
      a.setAttribute('href', 'mailto:' + EMAILx() + (q >= 0 ? h.slice(q) : ''));
    });
    $$('[data-jobs]').forEach(function (el) { el.hidden = !SET.jobs; });
    careersPage();
  }

  /* careers page: open / closed portal and internship status, all set in the editor */
  function careersPage() {
    if (PAGE !== 'careers') return;
    var st = $('#careers-status'), form = $('form[data-form=job]');
    var msgs = [];
    if (!SET.portal) {
      msgs.push({ cls: 'off', title: 'Applications are closed right now.', text: 'We are not taking job applications at the moment. Follow us on Instagram to hear when we open again.' });
    } else if (SET.intern === 'accepting') {
      msgs.push({ cls: 'on', title: 'We are now accepting interns.', text: SET.internDuration ? 'Internship duration: ' + SET.internDuration + '.' : 'Choose “Intern” as the position below.' });
    } else if (SET.intern === 'closed') {
      msgs.push({ cls: 'off', title: 'We are not accepting interns right now.', text: 'Other positions are open below.' });
    } else if (SET.intern === 'full') {
      msgs.push({ cls: 'full', title: 'Our internship slots are full.', text: 'Other positions are open below.' });
    }
    if (st) {
      st.innerHTML = msgs.map(function (m) {
        return '<div class="notice ' + m.cls + '"><span class="notice-dot" aria-hidden="true"></span><div><p class="h3">' + esc(m.title) + '</p>' +
          '<p class="body">' + esc(m.text) + '</p>' + (SET.jobsMsg ? '<p class="body">' + esc(SET.jobsMsg) + '</p>' : '') + '</div></div>';
      }).join('') || (SET.jobsMsg ? '<div class="notice on"><span class="notice-dot" aria-hidden="true"></span><div><p class="body">' + esc(SET.jobsMsg) + '</p></div></div>' : '');
      st.hidden = !st.innerHTML;
    }
    var hb = $('#hiring');
    if (!hb) { document.querySelector('.phead').insertAdjacentHTML('beforebegin', '<div id="hiring"></div>'); hb = $('#hiring'); }
    if (SET.portal && SET.hiring.length) {
      var line = '<span><i class="tk-dot" aria-hidden="true"></i>We are now searching for ' + SET.hiring.map(function (r) { return '<b>' + esc(r) + '</b>'; }).join(' · ') + '<em>Apply below ↓</em></span>';
      hb.innerHTML = '<a class="ticker" href="#job-grid" aria-label="We are now searching for ' + esc(SET.hiring.join(', ')) + '. Apply below."><div class="ticker-track" aria-hidden="true">' + line + line + line + line + '</div></a>';
    } else hb.innerHTML = '';
    if (form) {
      form.hidden = !SET.portal;
      var sel = form.querySelector('[name=Position]');
      if (sel) {
        if (!sel._all) sel._all = sel.innerHTML;
        sel.innerHTML = sel._all;
        if (SET.intern === 'closed' || SET.intern === 'full') $$('option', sel).forEach(function (o) { if (o.value === 'Intern' || o.textContent === 'Intern') o.remove(); });
      }
    }
  }
  pageContact();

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
      load(im); load(slides[(i + 1) % n]); load(slides[(i - 1 + n) % n]);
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
    return { go: go, play: play, stop: stop, slides: slides, load: load, get i() { return idx; }, get n() { return slides.length; } };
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
  var RATIOS = { landscape: '3/2', wide: '16/9', classic: '4/3', portrait: '4/5', square: '1/1' };
  var FOCUS = { center: 'center', top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center' };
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
        ? '<img class="slide on" style="object-position:' + (FOCUS[im.focus] || 'center') + '" src="' + esc(im.src) + '" alt="' + esc(im.alt || w.title) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async">'
        : '<img class="slide" style="object-position:' + (FOCUS[im.focus] || 'center') + '" data-src="' + esc(im.src) + '" alt="" decoding="async">';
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
    drawFields(data.fields, works);
  }
  var DEF_FIELDS = [
    { id: 'architecture', title: 'Architecture', text: 'Homes and places shaped from the site — its sun, wind and matter — and built with laterite, stone, timber and light.', image: { src: 'images/ram-aerial.jpg', alt: '' } },
    { id: 'interior', title: 'Interior', text: 'Rooms that carry the building inside: honest materials, made furniture, and daylight that moves through the day.', image: { src: 'images/works/venugopalan/r23.jpg', alt: '' } },
    { id: 'landscaping', title: 'Landscaping', text: 'Courtyards, gardens and edges planted to keep the land cool, shaded and alive around the house.', image: { src: 'images/works/venugopalan/r21.jpg', alt: '' } }
  ];
  function drawFields(fields, works) {
    var el = $('#home-fields'); if (!el) return;
    fields = (Array.isArray(fields) && fields.length ? fields : DEF_FIELDS).filter(function (f) { return f && f.title && !f.hidden; });
    el.innerHTML = fields.map(function (f, i) {
      var n = works ? works.filter(function (w) { return w.categories.indexOf(f.id) >= 0; }).length : null;
      var href = catName(f.id) ? 'projects.html?cat=' + f.id : 'projects.html';
      return '<a class="field rv" href="' + href + '">' +
        '<div class="field-media">' + (f.image && f.image.src ? '<img src="' + esc(f.image.src) + '" alt="' + esc(f.image.alt || '') + '" loading="lazy" decoding="async">' : '') + '</div>' +
        '<div class="field-text"><span class="small">' + ['i.', 'ii.', 'iii.', 'iv.', 'v.', 'vi.'][i % 6] + '</span>' +
        '<h3 class="h2">' + esc(f.title) + '</h3><p class="body">' + esc(f.text || '') + '</p>' +
        '<span class="link">' + (n ? n + ' project' + (n === 1 ? '' : 's') : 'See projects') + ' ' + I.arrow + '</span></div></a>';
    }).join('');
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
    var feat = cat ? [] : list.filter(function (w) { return w.featured; });
    if (feat.length && feat.length < list.length) {
      grid.insertAdjacentHTML('beforebegin', '<div class="sel-head"><p class="eyebrow">Selected works</p><span class="small">' + feat.length + '</span></div><div class="grid feat" id="pj-feat"></div>' +
        '<div class="sel-head"><p class="eyebrow">More projects</p><span class="small">' + (list.length - feat.length) + '</span></div>');
      drawCards($('#pj-feat'), feat);
      list = list.filter(function (w) { return !w.featured; });
    }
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
    var ratio = RATIOS[w.ratio] || RATIOS.landscape, whole = w.fit === 'whole';
    function pos(im) { return FOCUS[im.focus] || 'center'; }
    document.title = w.title + ' — naked matter';
    var slides = imgs.map(function (im, i) {
      var st = ' style="object-position:' + pos(im) + '"';
      return i === 0 ? '<img class="slide on"' + st + ' src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || w.title) + '" fetchpriority="high">'
        : '<img class="slide"' + st + ' data-src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || '') + '">';
    }).join('');
    var thumbs = imgs.length > 1 ? '<div class="thumbs" role="group" aria-label="Choose a photo">' + imgs.map(function (im, i) {
      return '<button type="button" data-go="' + i + '" aria-label="Photo ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : '') + '><img src="' + esc(im.src) + '" alt="" loading="lazy"></button>';
    }).join('') + '</div>' : '';
    var facts = '<dl class="facts">' +
      '<dt>Category</dt><dd>' + w.categories.map(function (c) { return '<a href="projects.html?cat=' + c + '">' + esc(catName(c)) + '</a>'; }).join(', ') + '</dd>' +
      (w.place ? '<dt>Location</dt><dd>' + esc(w.place) + '</dd>' : '') +
      (w.matter ? '<dt>Materials</dt><dd>' + esc(w.matter) + '</dd>' : '') +
      (w.facts || []).filter(function (f) { return f && f.label && f.value; }).map(function (f) { return '<dt>' + esc(f.label) + '</dt><dd>' + esc(f.value) + '</dd>'; }).join('') +
      '<dt>Photos</dt><dd>' + imgs.length + '</dd></dl>';
    var seqs = (w.sequences || []).map(function (q) {
      return { title: q.title || '', note: q.note || '', frames: (q.frames || []).filter(function (f) { return f && f.src; }) };
    }).filter(function (q) { return q.frames.length; });
    var drawings = (w.drawings || []).filter(function (d) { return d && d.src; });
    // all concept sequences play in one viewer; frame k stays visible under frame k+1,
    // so moving forward lays a stage on top and moving back lifts it off
    var frames = [];
    seqs.forEach(function (q, qi) { q.frames.forEach(function (f, i) { frames.push({ src: f.src, title: f.title || 'Stage ' + (i + 1), text: f.text || '', seq: q.title, qi: qi, first: i === 0 }); }); });
    var pad2 = function (v) { return ('0' + v).slice(-2); };
    var stagesHTML = frames.length ? '<section class="sec tight stages-sec" aria-label="Concept"><div class="wrap">' +
      '<div class="sec-head row"><div style="display:flex;flex-direction:column;gap:8px"><p class="eyebrow">Concept</p><h2 class="h2">How the design came together</h2></div>' +
      '<p class="small">' + (HOVER ? 'Click' : 'Tap') + ' the drawing — each stage is laid over the last.</p></div>' +
      '<div class="stage" data-stage>' +
      '<div class="stage-view" tabindex="0" role="button" aria-label="Concept drawings: show the next stage">' +
      frames.map(function (f, i) {
        return '<img class="layer' + (i === 0 ? ' on' : '') + '" src="' + esc(f.src) + '" alt="' + esc(f.seq + ': ' + f.title) + '" loading="' + (i < 2 ? 'eager' : 'lazy') + '" decoding="async">';
      }).join('') +
      '<span class="stage-n" data-n>01 / ' + pad2(frames.length) + '</span>' +
      '<span class="stage-tap" aria-hidden="true">' + (HOVER ? 'Click' : 'Tap') + ' for the next stage</span>' +
      '<span class="stage-cap" aria-live="polite"><small data-q></small><b data-t></b></span>' +
      '<div class="stage-bar" aria-hidden="true">' + frames.map(function (f) { return '<i' + (f.first && f.qi ? ' class="gap"' : '') + '></i>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="stage-row"><div class="stage-chips" role="group" aria-label="Concept sequences">' + seqs.map(function (q, qi) {
        var start = 0; frames.some(function (f, k) { if (f.qi === qi) { start = k; return true; } return false; });
        return '<button type="button" class="tab" data-jump="' + start + '" data-qi="' + qi + '">' + pad2(qi + 1) + ' ' + esc(q.title || 'Sequence') + ' <small>' + q.frames.length + '</small></button>';
      }).join('') + '</div>' +
      '<div class="stage-ctl"><button class="v-btn" type="button" data-sprev aria-label="Previous stage">' + I.left + '</button>' +
      '<button class="v-btn" type="button" data-splay aria-label="Play all stages">' + I.play + '</button>' +
      '<button class="v-btn" type="button" data-snext aria-label="Next stage">' + I.arrow + '</button></div></div>' +
      '<p class="stage-text body" data-x></p>' +
      '</div></div></section>' : '';
    var drawHTML = drawings.length ? '<section class="sec tight" style="padding-top:0" aria-label="Drawings"><div class="wrap">' +
      '<div class="sec-head row"><p class="h2">Drawings</p><p class="small">' + drawings.length + ' sheets · tap to enlarge</p></div>' +
      '<div class="dwg">' + drawings.map(function (d, i) {
        return '<figure><button type="button" data-dwg="' + i + '" aria-label="Open ' + esc(d.caption || 'drawing ' + (i + 1)) + ' larger"><img src="' + esc(d.src) + '" alt="' + esc(d.alt || d.caption || '') + '" loading="lazy" decoding="async"></button>' +
          (d.caption ? '<figcaption class="cap">' + esc(d.caption) + '</figcaption>' : '') + '</figure>';
      }).join('') + '</div></div></section>' : '';
    var COLL = 8;
    var coll = imgs.map(function (im, i) {
      var peek = i === COLL - 1 && imgs.length > COLL;
      return '<figure style="margin:0"' + (i >= COLL ? ' class="more"' : peek ? ' class="peek"' : '') + '><button type="button" data-lb="' + i + '" aria-label="' + (peek ? 'Show all ' + imgs.length + ' photos' : 'Open photo ' + (i + 1) + ' larger') + '"><img style="object-position:' + pos(im) + '" src="' + esc(im.src) + '" alt="' + esc(im.alt || im.caption || '') + '" loading="lazy">' + (peek ? '<span class="peek-n"><b>+' + (imgs.length - COLL + 1) + '</b>photos left</span>' : '') + '</button>' +
        (im.caption ? '<figcaption class="cap">' + esc(im.caption) + '</figcaption>' : '') + '</figure>';
    }).join('');
    var prev = works[(k - 1 + works.length) % works.length], next = works[(k + 1) % works.length];
    var pn = works.length > 1 ? '<nav class="pn" aria-label="More projects">' +
      '<a href="project.html?id=' + encodeURIComponent(prev.id) + '"><span class="pn-img"><img src="' + esc((ordered(prev)[0] || {}).src || '') + '" alt="" loading="lazy"></span><span class="eyebrow">← Previous</span><span class="h3">' + esc(prev.title) + '</span></a>' +
      '<a href="project.html?id=' + encodeURIComponent(next.id) + '"><span class="pn-img"><img src="' + esc((ordered(next)[0] || {}).src || '') + '" alt="" loading="lazy"></span><span class="eyebrow">Next →</span><span class="h3">' + esc(next.title) + '</span></a></nav>' : '';

    box.innerHTML =
      '<section class="phead"><div class="wrap"><div class="phead-text">' +
      '<p class="crumb"><a href="projects.html">Projects</a><span>/</span><a href="projects.html?cat=' + cat + '">' + esc(catName(cat)) + '</a></p>' +
      '<h1 class="h1">' + esc(w.title) + '<span class="em">.</span></h1>' +
      (w.summary ? '<p class="lead">' + esc(w.summary) + (w.place ? ' — ' + esc(w.place) : '') + '</p>' : '') +
      '</div><a class="link hide-m" href="projects.html?cat=' + cat + '">All ' + esc(catName(cat).toLowerCase()) + ' ' + I.arrow + '</a></div></section>' +

      '<section style="padding:0 var(--pad)"><div class="wrap">' +
      '<div class="viewer' + (whole ? ' whole' : '') + '" style="--r:' + ratio + '" tabindex="0" aria-roledescription="carousel" aria-label="' + esc(w.title) + ' photos">' + slides +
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
      '</div></div></section>' + stagesHTML + drawHTML +

      '<section class="sec tight" style="padding-top:0"><div class="wrap">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:20px"><p class="h2">Collection</p><p class="small">' + imgs.length + ' photos · tap to enlarge</p></div>' +
      '<div class="coll" id="coll" style="--r:' + ratio + '">' + coll + '</div>' +
      (imgs.length > COLL ? '<div class="coll-more" hidden><button class="btn btn-line" type="button" data-more aria-expanded="true" aria-controls="coll">Show fewer photos</button></div>' : '') +
      '<div style="margin-top:56px">' + pn + '</div></div></section>';

    var np = $('[data-next-page]');
    if (np && works.length > 1) { np.href = 'project.html?id=' + encodeURIComponent(next.id); np.setAttribute('aria-label', 'Next project: ' + next.title); np.querySelector('span').textContent = 'Next project'; }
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
      if (t.hasAttribute('data-lb')) {
        if (t.closest('.peek') && !$('#coll').classList.contains('open')) collOpen(true);
        else lightbox(imgs, +t.getAttribute('data-lb'));
      }
    });
    function collOpen(open) {
      var c = $('#coll'); c.classList.toggle('open', open);
      var pk = $('.peek button', c); if (pk) pk.setAttribute('aria-label', open ? 'Open photo ' + COLL + ' larger' : 'Show all ' + imgs.length + ' photos');
      $('.coll-more', box).hidden = !open;
      if (!open) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    box.addEventListener('click', function (e) {
      var t = e.target.closest('[data-dwg]');
      if (t) lightbox(drawings, +t.getAttribute('data-dwg'));
      if (e.target.closest('[data-more]')) collOpen(false);
    });
    $$('[data-stage]', box).forEach(function (el) { Stages(el, frames); });
    vbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') s.go(s.i - 1, true);
      if (e.key === 'ArrowRight') s.go(s.i + 1, true);
    });
    // tap / click the photo: next one, straight away
    vbox.addEventListener('click', function (e) {
      if (e.target.closest('button') || dragged) return;
      s.go(s.i + 1, true);
    });
    // swipe: the photo follows the finger and the next one slides in beside it
    var d = null, dragged = false;
    function nb(dir) { var n = s.n; return s.slides[(s.i + dir + n) % n]; }
    vbox.addEventListener('touchstart', function (e) {
      if (e.touches.length > 1 || s.n < 2) return;
      d = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: null, t: Date.now(), w: vbox.clientWidth };
      dragged = false;
    }, { passive: true });
    vbox.addEventListener('touchmove', function (e) {
      if (!d) return;
      var dx = e.touches[0].clientX - d.x, dy = e.touches[0].clientY - d.y;
      if (!d.lock && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) d.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (d.lock !== 'x') return;
      e.preventDefault(); dragged = true; s.stop(false);
      vbox.classList.add('dragging');
      var dir = dx < 0 ? 1 : -1, other = nb(dir), cur = s.slides[s.i];
      if (d.other && d.other !== other) { d.other.style.cssText = d.other.dataset.st || ''; }
      if (!other.dataset.st) other.dataset.st = other.style.cssText;
      if (!cur.dataset.st) cur.dataset.st = cur.style.cssText;
      s.load(other); d.other = other; d.dx = dx; d.dir = dir;
      cur.style.transform = 'translateX(' + dx + 'px)';
      other.style.opacity = 1; other.style.zIndex = 2;
      other.style.transform = 'translateX(' + (dx + (dir === 1 ? d.w : -d.w)) + 'px)';
    }, { passive: false });
    vbox.addEventListener('touchend', function () {
      if (!d) return;
      var g = d; d = null;
      if (g.lock !== 'x' || !g.other) { vbox.classList.remove('dragging'); return; }
      var cur = s.slides[s.i], fast = Math.abs(g.dx) / (Date.now() - g.t) > 0.4, go = Math.abs(g.dx) > g.w * 0.18 || fast;
      vbox.classList.remove('dragging'); vbox.classList.add('settle');
      cur.style.transform = 'translateX(' + (go ? (g.dir === 1 ? -g.w : g.w) : 0) + 'px)';
      g.other.style.transform = 'translateX(' + (go ? 0 : (g.dir === 1 ? g.w : -g.w)) + 'px)';
      setTimeout(function () {
        vbox.classList.remove('settle'); vbox.classList.add('dragging');
        if (go) s.go(s.i + g.dir, true);
        [cur, g.other].forEach(function (el) { el.style.cssText = el.dataset.st || ''; delete el.dataset.st; });
        requestAnimationFrame(function () { vbox.classList.remove('dragging'); });
        setTimeout(function () { dragged = false; }, 50);
      }, 240);
    });
  }

  /* ---------- concept stages: drawings laid one on top of the next ----------
     Every frame of a sequence has the same size and framing, so frame i fades in
     exactly over frame i-1 and the drawing seems to grow layer by layer. */
  function Stages(el, frames) {
    var view = $('.stage-view', el), layers = $$('.layer', view), bars = $$('.stage-bar i', el), chips = $$('[data-jump]', el);
    var n = layers.length, idx = 0, timer = null, playBtn = $('[data-splay]', el);
    function pad2(v) { return ('0' + v).slice(-2); }
    function go(i) {
      i = Math.max(0, Math.min(n - 1, i)); idx = i;
      var f = frames[i];
      layers.forEach(function (l, k) { l.classList.toggle('on', k <= i); });
      bars.forEach(function (b, k) { b.classList.toggle('on', k <= i); });
      chips.forEach(function (c) { if (+c.getAttribute('data-qi') === f.qi) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
      $('[data-n]', el).textContent = pad2(i + 1) + ' / ' + pad2(n);
      $('[data-q]', el).textContent = f.seq;
      $('[data-t]', el).textContent = f.title;
      $('[data-x]', el).textContent = f.text;
      el.classList.toggle('end', i === n - 1);
      if (layers[i + 1]) layers[i + 1].loading = 'eager';
    }
    function stop() { clearInterval(timer); timer = null; playBtn.innerHTML = I.play; playBtn.setAttribute('aria-label', 'Play all stages'); el.classList.remove('playing'); }
    function play() {
      if (timer) { stop(); return; }
      if (idx === n - 1) go(0);
      playBtn.innerHTML = I.pause; playBtn.setAttribute('aria-label', 'Pause'); el.classList.add('playing');
      timer = setInterval(function () { if (idx >= n - 1) stop(); else go(idx + 1); }, 1600);
    }
    function next() { stop(); go(idx === n - 1 ? 0 : idx + 1); }
    view.addEventListener('click', next);
    view.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); go(idx - 1); }
    });
    chips.forEach(function (c) { c.addEventListener('click', function () { stop(); go(+c.getAttribute('data-jump')); }); });
    $('[data-sprev]', el).addEventListener('click', function () { stop(); go(idx - 1); });
    $('[data-snext]', el).addEventListener('click', function () { stop(); go(idx + 1); });
    playBtn.addEventListener('click', play);
    var x0 = null;
    view.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    view.addEventListener('touchend', function (e) {
      if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { stop(); go(idx + (dx < 0 ? 1 : -1)); e.preventDefault(); }
    });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (en.some(function (x) { return x.isIntersecting; })) { layers.forEach(function (l) { l.loading = 'eager'; }); io.disconnect(); }
      }, { rootMargin: '600px 0px' });
      io.observe(el);
    }
    go(0);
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
          window.open(wa(waNum() || (SET.phones[0] || {}).tel.replace('+', ''), text), '_blank', 'noopener');
        } else {
          var pos = (f.querySelector('[name=Position]') || {}).value || '';
          var subject = head + (pos ? ' — ' + pos : '') + (name ? ' — ' + name : '');
          location.href = 'mailto:' + EMAILx() + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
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
      [$('#hdr'), $('.mbar')].forEach(function (el) { if (el) el.style.animationDelay = ''; });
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
      document.documentElement.classList.remove('nm-seen');
      [$('#hdr'), $('.mbar')].forEach(function (el) { if (el) el.style.animationDelay = ''; });
      var t = document.createElement('div'); t.innerHTML = heroTpl;
      $('.hero').replaceWith(t.firstElementChild);
      [$('#hdr'), $('.mbar')].forEach(function (el) { if (!el) return; el.classList.remove('wait'); void el.offsetWidth; el.classList.add('wait'); });
      headerState(); bindSkip();
    });
  }

  forms();

  /* ---------- team: founders + crew from content/site.json (team) ---------- */
  var COLS = [1, 2, 3, 4, 6, 2, 4, 5, 6, 1, 3];
  function teamPage(t) {
    if (!t) return;
    var f = t.founders || {};
    var ph = $('#founders-photo');
    if (ph) ph.outerHTML = '<div id="founders-photo">' + (f.photo && f.photo.src ? '<img src="' + esc(f.photo.src) + '" alt="' + esc(f.photo.alt || 'The founders of naked matter') + '">' : '<div class="person-ph duo" role="img" aria-label="Photo of the founders, coming soon"></div>') + '</div>';
    var cap = $('#founders-cap'); if (cap) cap.textContent = (f.photo && f.photo.caption) || '';
    var names = (f.people || []).filter(function (x) { return x && x.name; });
    var q = $('#founders-quote');
    if (q) q.innerHTML = (f.quote ? '<p><em>“' + esc(f.quote) + '”</em>' + (names.length ? ' is the idea naked matter was started on, by its founder' + (names.length > 1 ? 's ' : ' ') + names.map(function (x) { return '<b>' + esc(x.name) + '</b>'; }).join(' and ') + '.' : '') + '</p>' : '') +
      (f.text ? '<p>' + esc(f.text) + '</p>' : '');
    var bios = $('#founders-bios');
    if (bios) bios.innerHTML = names.map(function (x, i) { return '<div><span class="small">' + ('0' + (i + 1)).slice(-2) + '</span><h3 class="h3">' + esc(x.name) + '</h3>' + (x.bio ? '<p class="body">' + esc(x.bio) + '</p>' : '') + '</div>'; }).join('');
    var ct = $('#c-title'); if (ct && t.crewTitle) ct.textContent = t.crewTitle;
    var pe = $('#people');
    if (pe && Array.isArray(t.people)) pe.innerHTML = t.people.filter(function (x) { return x && (x.name || x.role); }).map(function (x, i) {
      return '<figure class="person" style="--c:' + COLS[i % COLS.length] + '" data-group="' + esc(x.group || 'studio') + '">' +
        (x.photo && x.photo.src ? '<div class="person-img"><img src="' + esc(x.photo.src) + '" alt="' + esc(x.photo.alt || x.name || '') + '" loading="lazy" decoding="async"></div>' : '<div class="person-ph" role="img" aria-label="Photo coming soon"></div>') +
        '<figcaption><b>' + esc(x.name) + '</b><span>' + esc(x.role || '') + '</span></figcaption></figure>';
    }).join('');
    // chips with nobody in them are hidden
    $$('[data-filter]').forEach(function (b) {
      var g = b.getAttribute('data-filter');
      b.hidden = g !== 'all' && !t.people.some(function (x) { return x.group === g; });
    });
  }
  if (PAGE === 'team') {
    var people = $('#people');
    $$('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter');
        $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        people.classList.toggle('filtered', f !== 'all');
        $$('.person', people).forEach(function (p) { p.hidden = f !== 'all' && p.getAttribute('data-group') !== f; });
      });
    });
  }

  /* ---------- snappy navigation: fetch a page as soon as someone shows intent ---------- */
  var pre = {};
  function prefetch(e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !/\.html$|\/$/.test(u.pathname) || pre[u.pathname]) return;
    pre[u.pathname] = 1;
    var l = document.createElement('link'); l.rel = 'prefetch'; l.href = u.pathname; document.head.appendChild(l);
  }
  document.addEventListener('pointerover', prefetch, { passive: true });
  document.addEventListener('touchstart', prefetch, { passive: true });

  // thin progress line on long project pages
  if (PAGE === 'project') {
    document.body.insertAdjacentHTML('beforeend', '<div class="readbar" aria-hidden="true"><i></i></div>');
    var rb = $('.readbar i'), rbq = false;
    window.addEventListener('scroll', function () {
      if (rbq) return; rbq = true;
      requestAnimationFrame(function () {
        rbq = false;
        var h = document.documentElement.scrollHeight - innerHeight;
        rb.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')';
      });
    }, { passive: true });
  }

  /* ---------- maintenance mode (editor → Maintenance) ---------- */
  // add ?preview to any address to see the real site while it is switched on
  var PREVIEW = /[?&]preview\b/.test(location.search);
  try { if (PREVIEW) sessionStorage.setItem('nm_preview', '1'); else if (sessionStorage.getItem('nm_preview')) PREVIEW = true; } catch (e) {}
  function maintenance() {
    var m = SET.maint, el = document.getElementById('maint');
    if (!m.on || PREVIEW) { if (el) { el.parentNode.removeChild(el); document.documentElement.classList.remove('nm-maint'); } return; }
    var links = '<a class="mt-btn" href="mailto:' + esc(SET.email) + '">Email ' + esc(SET.email) + '</a>' +
      SET.phones.map(function (p) { return '<a class="mt-btn" href="tel:' + p.tel + '">Call ' + esc(p.show) + '</a>' + (p.wa ? '<a class="mt-btn" href="https://wa.me/' + p.wa + '" target="_blank" rel="noopener">WhatsApp</a>' : ''); }).join('') +
      (SET.igUrl ? '<a class="mt-btn" href="' + SET.igUrl + '" target="_blank" rel="noopener">Instagram @' + esc(SET.ig) + '</a>' : '');
    var html = '<div class="mt-in"><img src="images/logo-mark-white.png" alt="naked matter" width="150" height="78">' +
      '<p class="eyebrow">Under maintenance</p><h1 class="mt-h">We are updating the website.</h1>' +
      '<p class="mt-p">' + esc(m.msg || 'We are adding new projects and details. Please check back soon. For anything urgent, reach the studio directly.') + '</p>' +
      (m.until ? '<p class="mt-until">Back by ' + esc(m.until) + '</p>' : '') +
      '<div class="mt-links">' + links + '</div></div>';
    if (!el) { el = document.createElement('div'); el.id = 'maint'; el.setAttribute('role', 'alert'); document.body.appendChild(el); }
    el.innerHTML = html;
    document.documentElement.classList.add('nm-maint');
  }
  maintenance();

  /* ---------- content ---------- */
  function applySettings(raw) {
    var n = norm(raw);
    try { localStorage.setItem('nm_settings', JSON.stringify(raw || null)); } catch (e) {}
    if (JSON.stringify(n) === JSON.stringify(SET)) return;
    SET = n;
    maintenance();
    drawChrome(true);
    pageContact();
  }
  if (PAGE === 'home') drawFields(null, null);
  function local() { return fetch('content/site.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function fresh() {
    try { var c = JSON.parse(sessionStorage.getItem('nm_fresh') || 'null'); if (c && Date.now() - c.t < 30000) return Promise.resolve(c.d); } catch (e) {}
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 2500);
    return fetch('https://api.github.com/repos/creez-studio/naked-matter/contents/content/site.json?ref=main&t=' + Date.now(),
      { headers: { Accept: 'application/vnd.github.raw' }, cache: 'no-store', signal: ctl && ctl.signal })
      .then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { try { sessionStorage.setItem('nm_fresh', JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} return d; });
  }
  // a photo published seconds ago may not be on the site yet: show it from GitHub meanwhile
  document.addEventListener('error', function (e) {
    var im = e.target, src = im && im.getAttribute && im.getAttribute('src');
    if (!im || im.tagName !== 'IMG' || !src || /^(https?:|data:)/.test(src) || im.dataset.gh) return;
    im.dataset.gh = 1; im.src = 'https://raw.githubusercontent.com/creez-studio/naked-matter/main/' + src.replace(/^\.?\//, '');
  }, true);
  (location.protocol === 'https:' ? fresh().catch(local) : local())
    .then(function (data) {
      var works = visible(data);
      applySettings(data.settings);
      counts(works);
      if (PAGE === 'home') homePage(data, works);
      if (PAGE === 'about') aboutPage(data);
      if (PAGE === 'projects') projectsPage(works);
      if (PAGE === 'project') projectPage(works);
      if (PAGE === 'team') teamPage(data.team);
    })
    .catch(function () {
      var el = $('#pj-grid') || $('#project');
      if (el) el.innerHTML = '<p class="body" style="padding:24px 0">Projects could not load. Please refresh the page.</p>';
    });
})();
