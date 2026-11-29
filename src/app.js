/* Dani Awaka — progressive enhancement (the site works without JS) */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var WA = '__WA__';
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionOff = function () { return reduce || root.classList.contains('a11y-motion'); };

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

  /* Accessibility menu */
  var aBtn = $('[data-a11y-open]'), aPanel = $('[data-a11y]');
  if (aBtn && aPanel) {
    var state; try { state = JSON.parse(localStorage.getItem('da-a11y') || '{}'); } catch (e) { state = {}; }
    var save = function () { try { localStorage.setItem('da-a11y', JSON.stringify(state)); } catch (e) {} };
    var sync = function () {
      ['contrast', 'links', 'motion', 'readable'].forEach(function (k) { root.classList.toggle('a11y-' + k, !!state[k]); var b = $('[data-a11y-toggle="' + k + '"]', aPanel); if (b) b.setAttribute('aria-pressed', state[k] ? 'true' : 'false'); });
      root.style.setProperty('--fs-scale', state.font || 1);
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
