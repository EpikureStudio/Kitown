/* Kitown — Style guide, v1.0.0.
   Layout and content live in Webflow. This file gives the samples the behaviour of the originals.
   [data-ki-arrow="prev|next"]  arrow hover swap
   [data-ki-controls]           arrows and [data-ki-dot] items that move together
   [data-ki-demo-form]          form wrapper that shows its success state without sending
   [data-ki-replay]             wrapper of the button that replays every [data-ki-demo] */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var NEARBY = [
    [/metro|\brer\b|station|\bgare\b|train|tram|subway/, '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>'],
    [/garden|jardin|\bparc\b|\bpark|square|\bbois\b|forest|tuileries/, '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>']
  ];

  function all(scope, selector) { return Array.from(scope.querySelectorAll(selector)); }
  function safe(name, fn) {
    try { fn(); } catch (error) { console.warn('[Kitown style guide] ' + name, error); }
  }

  // Runs fn on click, Enter and Space, whether the control is a button, a link or a div.
  function press(el, fn) {
    if (!el) return;
    el.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      fn(event);
    });
    if (el.tagName === 'BUTTON') return;
    el.setAttribute('role', 'button');
    if (el.tagName === 'A' && !el.hasAttribute('href')) el.setAttribute('href', '#');
    el.addEventListener('keydown', function (event) {
      if (event.key !== ' ' && !(event.key === 'Enter' && el.tagName !== 'A')) return;
      event.preventDefault();
      fn(event);
    });
  }

  function initControls(root) {
    all(root, '[data-ki-arrow]').forEach(function (arrow) {
      var mark = document.createElement('span');
      mark.className = 'portfolio--arrow-mark';
      mark.append.apply(mark, Array.from(arrow.childNodes));
      var copy = mark.cloneNode(true);
      copy.className = 'portfolio--arrow-copy';
      copy.setAttribute('aria-hidden', 'true');
      arrow.append(mark, copy);
      if (!arrow.closest('[data-ki-controls]')) press(arrow, function () {});
    });
    all(root, '[data-ki-demo-control]').forEach(function (el) { press(el, function () {}); });

    all(root, '[data-ki-controls]').forEach(function (group) {
      var dots = all(group, '[data-ki-dot]');
      if (!dots.length) return;
      var active = Math.max(0, dots.findIndex(function (dot) { return dot.classList.contains('is--active'); }));
      function select(i) {
        active = (i + dots.length) % dots.length;
        dots.forEach(function (dot, j) {
          var on = j === active;
          dot.classList.toggle('is--active', on);
          dot.setAttribute('aria-current', on ? 'true' : 'false');
          if (dot.firstElementChild) dot.firstElementChild.classList.toggle('is--active', on);
        });
      }
      dots.forEach(function (dot, i) { press(dot, function () { select(i); }); });
      press(group.querySelector('[data-ki-arrow="prev"]'), function () { select(active - 1); });
      press(group.querySelector('[data-ki-arrow="next"]'), function () { select(active + 1); });
    });
  }

  function initForms(root) {
    all(root, '[data-ki-demo-form]').forEach(function (wrapper) {
      var form = wrapper.querySelector('form'), done = wrapper.querySelector('.w-form-done');
      if (!form) return;
      // Nothing is sent, so skip Webflow's anti-spam check, which locks the submit button.
      form.removeAttribute('data-turnstile-sitekey');
      form.setAttribute('aria-label', 'Demo form');
      all(form, '[type="submit"]').forEach(function (el) {
        function unlock() { if (el.disabled) el.disabled = false; }
        unlock();
        new MutationObserver(unlock).observe(el, { attributes: true, attributeFilter: ['disabled'] });
      });
      var timer = 0;
      function reset() {
        clearTimeout(timer);
        wrapper.setAttribute('data-ki-demo-form', '');
      }
      if (done) {
        done.setAttribute('role', 'status');
        done.setAttribute('aria-label', 'Demo confirmation');
        done.setAttribute('tabindex', '-1');
        done.addEventListener('click', reset);
      }
      // Captured on window so Webflow's own handler never sends the form.
      window.addEventListener('submit', function (event) {
        if (event.target !== form) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        form.reset();
        if (!done) return;
        wrapper.setAttribute('data-ki-demo-form', 'sent');
        done.focus({ preventScroll: true });
        timer = setTimeout(reset, 4000);
      }, true);
    });
  }

  function initCards(root) {
    all(root, '.transaction--card').forEach(function (card) {
      var href = card.getAttribute('href');
      if (href && href !== '#') return;
      var slug = (card.getAttribute('data-ki-slug') || '').trim();
      if (slug) card.setAttribute('href', '/transaction/' + encodeURIComponent(slug));
      else card.removeAttribute('href');
    });

    all(root, '[data-ki-amenity-icon]').forEach(function (chip) {
      var img = chip.querySelector('img'), src = img ? img.getAttribute('src') || '' : '';
      if (!src || img.classList.contains('w-dyn-bind-empty') || /placeholder/i.test(src)) chip.remove();
    });

    all(root, '[data-ki-nearby-icon]').forEach(function (chip) {
      var item = chip.closest('[data-ki-optional]'), svg = chip.querySelector('svg');
      var label = item && item.querySelector('[data-ki-value]');
      if (!svg || !label) return;
      var plain = label.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var hit = NEARBY.find(function (row) { return row[0].test(plain); });
      if (hit) svg.innerHTML = hit[1];
    });

    var api = window.KitownMotion;
    if (!api || !api.observe) return;
    all(root, '[data-ki-stat]').forEach(function (card) {
      var media = card.querySelector('[data-ki-stat-media]'), image = card.querySelector('[data-ki-stat-image]');
      if (!media || !image) return;
      api.observe(media, function () {
        if (reduced.matches) return;
        api.animate(media, [{ clipPath: 'inset(0rem 0rem 15% 0rem)' }, { clipPath: 'inset(0rem)' }], { duration: 1000, delay: 0 });
        api.animate(image, [{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 1200, delay: 0 });
      });
    });
  }

  // The shared reveals play once per element, so a replay swaps in untouched copies.
  function initReplay(root) {
    var button = root.querySelector('[data-ki-replay] a, [data-ki-replay] button');
    if (!button) return;
    var demos = all(root, '[data-ki-demo]').map(function (el) {
      return { el: el, source: Array.from(el.childNodes).map(function (node) { return node.cloneNode(true); }) };
    });
    if (button.tagName === 'A') button.setAttribute('href', '#');
    press(button, function () {
      var api = window.KitownMotion;
      if (!api) return;
      demos.forEach(function (demo) {
        demo.el.replaceChildren.apply(demo.el, demo.source.map(function (node) {
          var copy = node.cloneNode(true);
          if (copy.tagName === 'IMG') copy.loading = 'eager';
          return copy;
        }));
        api.refresh(demo.el);
      });
    });
  }

  function boot() {
    var root = document.querySelector('[data-ki-page="styleguide"]');
    if (!root || root.hasAttribute('data-ki-styleguide-ready')) return;
    root.setAttribute('data-ki-styleguide-ready', '');
    safe('forms', function () { initForms(root); });
    safe('replay', function () { initReplay(root); });
    safe('controls', function () { initControls(root); });
    safe('cards', function () { initCards(root); });
  }

  // Run at once when the markup is already parsed, before the shared reveals start.
  if (document.readyState === 'loading' && !document.querySelector('[data-ki-page="styleguide"]')) document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
