/* Dani Awaka — progressive enhancement (the site works without JS) */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var WA = '__WA__';
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionOff = function () { return reduce || root.classList.contains('a11y-motion'); };

  /* Light / dark theme (the initial theme is set before paint by the inline script in <head>) */
  (function () {
    var btns = $$('[data-theme-toggle]');
    var meta = $('[data-theme-color]');
    if (!btns.length || getComputedStyle(btns[0]).display === 'none') return; // design without themes (v1)
    var saved = function () { try { return localStorage.getItem('da-theme'); } catch (e) { return null; } };
    var apply = function (t, animate) {
      if (animate && !motionOff()) { root.classList.add('theme-anim'); setTimeout(function () { root.classList.remove('theme-anim'); }, 500); }
      root.setAttribute('data-theme', t);
      if (meta) meta.setAttribute('content', t === 'light' ? '#FFFFFF' : '#050C1C');
      btns.forEach(function (b) { b.setAttribute('aria-label', t === 'light' ? 'מעבר למצב כהה' : 'מעבר למצב בהיר'); });
    };
    apply(root.getAttribute('data-theme') || 'dark', false);
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        try { localStorage.setItem('da-theme', t); } catch (e) {}
        apply(t, true);
      });
    });
    // follow the system setting until the visitor picks a theme
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: light)');
      var onSys = function (e) { if (!saved()) apply(e.matches ? 'light' : 'dark', true); };
      if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
    }
  })();

  /* Header border on scroll */
  var header = $('[data-header]');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* Focus trap helper for dialogs */
  function trap(container, onClose) {
    var last = d.activeElement;
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key !== 'Tab') return;
      var f = $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', container).filter(function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    function close() { d.removeEventListener('keydown', key); root.style.overflow = ''; onClose(); if (last && last.focus) last.focus(); }
    d.addEventListener('keydown', key); root.style.overflow = 'hidden';
    return close;
  }

  /* Mobile drawer */
  var drawer = $('[data-drawer]'), menuBtn = $('[data-menu-open]');
  if (drawer && menuBtn) {
    var closeDrawer = null;
    menuBtn.addEventListener('click', function () {
      drawer.hidden = false; menuBtn.setAttribute('aria-expanded', 'true');
      closeDrawer = trap(drawer, function () { drawer.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); closeDrawer = null; });
      var first = $('.drawer-head .icon-btn', drawer); if (first) first.focus();
    });
    $$('[data-menu-close]', drawer).forEach(function (b) { b.addEventListener('click', function () { if (closeDrawer) closeDrawer(); }); });
    $$('.drawer-nav a', drawer).forEach(function (a) { a.addEventListener('click', function () { if (closeDrawer) closeDrawer(); }); });
  }

  /* Reveal on scroll */
  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !motionOff()) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    reveals.forEach(function (el, i) { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add('is-in'); });

  /* Symptom checker: accessible tabs (arrow keys, Home/End) */
  $$('[data-checker]').forEach(function (box) {
    var tabs = $$('[role="tab"]', box);
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var p = d.getElementById(t.getAttribute('aria-controls'));
        if (p) { if (on) p.removeAttribute('data-inactive'); else p.setAttribute('data-inactive', ''); }
      });
      if (focus) tab.focus();
      if (tab.scrollIntoView && window.matchMedia('(max-width: 860px)').matches) tab.scrollIntoView({ block: 'nearest', inline: 'center', behavior: motionOff() ? 'auto' : 'smooth' });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') n = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') n = tabs[0];
        else if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
  });

  /* Quote forms → WhatsApp message */
  $$('[data-wa-form]').forEach(function (form) {
    var err = $('[data-form-error]', form);
    var f = function (n) { return form.elements[n]; };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f('name').value.trim(), model = f('model').value.trim();
      var bad = [];
      if (!name) bad.push(f('name'));
      if (!model) bad.push(f('model'));
      [f('name'), f('model')].forEach(function (el) { if (bad.indexOf(el) > -1) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); });
      if (bad.length) { err.hidden = false; bad[0].focus(); return; }
      err.hidden = true;
      var lines = ['היי דני, הגעתי מהאתר 👋', 'שם: ' + name];
      var br = f('brand').value, dev = br && model.toLowerCase().indexOf(br.toLowerCase().split(' ')[0]) === -1 ? br + ' ' + model : model;
      lines.push('מכשיר: ' + dev);
      if (f('fault').value) lines.push('תקלה: ' + f('fault').value);
      if (f('message').value.trim()) lines.push('פרטים: ' + f('message').value.trim());
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    });
    ['name', 'model'].forEach(function (n) { f(n).addEventListener('input', function () { if (f(n).value.trim()) f(n).removeAttribute('aria-invalid'); }); });
  });

  /* "Open now" badge — computed in Israel time from the hours in data/site.json */
  (function () {
    var badges = $$('[data-open-hours]');
    if (!badges.length) return;
    var parts;
    try { parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()); } catch (e) { return; }
    var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ''; };
    var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    var now = (+get('hour')) * 60 + (+get('minute'));
    var min = function (s) { var p = s.split(':'); return +p[0] * 60 + +p[1]; };
    badges.forEach(function (b) {
      var rows; try { rows = JSON.parse(b.getAttribute('data-open-hours')); } catch (e) { return; }
      var today = rows.filter(function (r) { return r.d.indexOf(day) > -1; })[0];
      var open = today && now >= min(today.f) && now < min(today.t);
      var txt = open ? 'פתוח עכשיו · עד ' + today.t : (today && now < min(today.f) ? 'נפתח היום ב-' + today.f : 'סגור עכשיו');
      b.querySelector('span').textContent = txt;
      b.classList.toggle('is-closed', !open);
      b.hidden = false;
    });
  })();

  /* Lab video: muted inline autoplay (iOS needs muted + playsinline), only while on screen; button toggles */
  $$('video[data-autoplay]').forEach(function (v) {
    var btn = v.parentNode.querySelector('[data-video-toggle]');
    var userPaused = false;
    v.muted = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    var sync = function () { if (!btn) return; var on = !v.paused; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.setAttribute('aria-label', on ? 'השהיית הסרטון' : 'הפעלת הסרטון'); };
    var play = function () { v.preload = 'auto'; var p = v.play(); if (p && p.catch) p.catch(function () { sync(); }); };
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    if (btn) btn.addEventListener('click', function () { if (v.paused) { userPaused = false; play(); } else { userPaused = true; v.pause(); } });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (e) { if (e.isIntersecting) { if (!userPaused && !motionOff()) play(); } else if (!v.paused) v.pause(); });
      }, { threshold: 0.35 }).observe(v);
    }
  });

  /* Lightbox (certificate) — the link opens the image directly when <dialog> is unsupported */
  var lb = $('[data-lightbox-dialog]');
  if (lb && typeof lb.showModal === 'function') {
    var lbImg = $('img', lb);
    $$('[data-lightbox]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var im = $('img', a);
        lbImg.src = a.getAttribute('href'); lbImg.alt = im ? im.alt : '';
        lb.showModal();
      });
    });
    $('[data-lightbox-close]', lb).addEventListener('click', function () { lb.close(); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
  }

  /* SVG (SMIL) animations follow the "stop animations" setting */
  var svgMotion = function () { $$('svg.xray').forEach(function (s) { if (!s.pauseAnimations) return; if (root.classList.contains('a11y-motion')) s.pauseAnimations(); else s.unpauseAnimations(); }); };

  /* Accessibility menu */
  var aBtn = $('[data-a11y-open]'), aPanel = $('[data-a11y]');
  if (aBtn && aPanel) {
    var state; try { state = JSON.parse(localStorage.getItem('da-a11y') || '{}'); } catch (e) { state = {}; }
    var save = function () { try { localStorage.setItem('da-a11y', JSON.stringify(state)); } catch (e) {} };
    var sync = function () {
      ['contrast', 'links', 'motion', 'readable'].forEach(function (k) { root.classList.toggle('a11y-' + k, !!state[k]); var b = $('[data-a11y-toggle="' + k + '"]', aPanel); if (b) b.setAttribute('aria-pressed', state[k] ? 'true' : 'false'); });
      root.style.setProperty('--fs-scale', state.font || 1);
      svgMotion();
      if (state.motion) $$('video[data-autoplay]').forEach(function (v) { v.pause(); });
    };
    sync();
    var setOpen = function (o) { aPanel.hidden = !o; aBtn.setAttribute('aria-expanded', o ? 'true' : 'false'); if (o) $('button', aPanel).focus(); };
    aBtn.addEventListener('click', function () { setOpen(aPanel.hidden); });
    $('[data-a11y-close]', aPanel).addEventListener('click', function () { setOpen(false); aBtn.focus(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !aPanel.hidden) { setOpen(false); aBtn.focus(); } });
    $$('[data-a11y-toggle]', aPanel).forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-a11y-toggle'); state[k] = !state[k]; save(); sync(); }); });
    $$('[data-a11y-font]', aPanel).forEach(function (b) { b.addEventListener('click', function () { var v = (state.font || 1) + (+b.getAttribute('data-a11y-font')) * 0.1; state.font = Math.min(1.5, Math.max(0.9, Math.round(v * 10) / 10)); save(); sync(); }); });
    $('[data-a11y-reset]', aPanel).addEventListener('click', function () { state = {}; save(); sync(); });
  }
})();
