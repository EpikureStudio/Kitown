/* Kitown — About runtime, v1.2.0.
   Team portraits: snap slider with prev/next arrows (no infinite marquee).
   Uses the authored CMS list + scroll-snap; arrows are injected into .team--toolbar. */
(function () {
  'use strict';
  if (window.KitownAbout && typeof window.KitownAbout.refresh === 'function') {
    window.KitownAbout.refresh();
    return;
  }

  var config = Object.assign({}, window.KitownAboutConfig || {});
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var states = new Map();
  var errors = [];
  var started = false;

  function editing() {
    try {
      return !!(window.Webflow && window.Webflow.env &&
        (window.Webflow.env('design') || window.Webflow.env('editor')));
    } catch (_) {
      return false;
    }
  }

  function safe(name, fn) {
    try { return fn(); }
    catch (error) { errors.push({feature: name, message: error.message}); return null; }
  }

  function listen(state, target, name, fn, options) {
    target.addEventListener(name, fn, options);
    state.cleanups.push(function () { target.removeEventListener(name, fn, options); });
  }

  function enhanceArrow(button) {
    if (!button || button.querySelector('.team--arrow-mark')) return;
    var mark = document.createElement('span');
    mark.className = 'team--arrow-mark';
    while (button.firstChild) mark.appendChild(button.firstChild);
    var copy = document.createElement('span');
    copy.className = 'team--arrow-copy';
    copy.setAttribute('aria-hidden', 'true');
    copy.textContent = mark.textContent;
    button.append(mark, copy);
  }

  function ensureArrows(state) {
    var toolbar = state.section && state.section.querySelector('.team--toolbar');
    if (!toolbar) return;
    var host = toolbar.querySelector('[data-ki-team-arrows]');
    if (!host) {
      host = document.createElement('div');
      host.className = 'team--arrows';
      host.setAttribute('data-ki-team-arrows', '');
      var prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'team--arrow';
      prev.setAttribute('data-ki-team-prev', '');
      prev.setAttribute('aria-label', 'Previous team member');
      prev.textContent = '←';
      var next = document.createElement('button');
      next.type = 'button';
      next.className = 'team--arrow';
      next.setAttribute('data-ki-team-next', '');
      next.setAttribute('aria-label', 'Next team member');
      next.textContent = '→';
      host.append(prev, next);
      toolbar.appendChild(host);
    }
    state.prev = host.querySelector('[data-ki-team-prev]');
    state.next = host.querySelector('[data-ki-team-next]');
    enhanceArrow(state.prev);
    enhanceArrow(state.next);
  }

  function items(state) {
    return Array.from(state.track.querySelectorAll(':scope > .team--item'));
  }

  function stepPx(state) {
    var list = items(state);
    if (!list.length) return 0;
    var gap = Number.parseFloat(getComputedStyle(state.track).columnGap) || 0;
    return list[0].getBoundingClientRect().width + gap;
  }

  function maxScroll(state) {
    return Math.max(0, state.root.scrollWidth - state.root.clientWidth);
  }

  function nearestIndex(state) {
    var list = items(state);
    if (!list.length) return 0;
    var left = state.root.scrollLeft;
    var best = 0;
    var bestDist = Infinity;
    list.forEach(function (item, index) {
      var dist = Math.abs(item.offsetLeft - left);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    return best;
  }

  function paint(state) {
    var max = maxScroll(state);
    var atStart = state.root.scrollLeft <= 1;
    var atEnd = max - state.root.scrollLeft <= 1;
    var locked = max <= 1;
    state.index = nearestIndex(state);
    [[state.prev, atStart || locked], [state.next, atEnd || locked]].forEach(function (pair) {
      var button = pair[0];
      var disabled = pair[1];
      if (!button) return;
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
      button.classList.toggle('is--disabled', disabled);
    });
    if (state.arrows) state.arrows.hidden = locked;
  }

  function select(state, index, instant) {
    var list = items(state);
    if (!list.length) return;
    index = Math.max(0, Math.min(list.length - 1, index));
    var left = list[index].offsetLeft;
    var behavior = instant || reduce.matches ? 'auto' : 'smooth';
    if (typeof state.root.scrollTo === 'function') {
      state.root.scrollTo({left: left, behavior: behavior});
    } else {
      state.root.scrollLeft = left;
    }
    state.index = index;
    if (instant || reduce.matches) paint(state);
  }

  function step(state, direction) {
    select(state, nearestIndex(state) + direction);
  }

  function init(root) {
    var old = states.get(root);
    if (old) {
      paint(old);
      return;
    }
    if (editing() || root.closest('[data-ki-motion="off"]')) return;
    var track = root.querySelector('.team--list');
    if (!track) return;

    var section = root.closest('.section.is--about-team') || root.parentElement;
    var state = {
      root: root,
      track: track,
      section: section,
      prev: null,
      next: null,
      arrows: null,
      index: 0,
      destroyed: false,
      frame: 0,
      cleanups: []
    };
    states.set(root, state);

    root.setAttribute('data-ki-team-slider', 'true');
    root.setAttribute('aria-roledescription', 'carousel');
    root.removeAttribute('data-ki-marquee-ready');
    root.removeAttribute('data-ki-marquee-dragging');
    root.removeAttribute('data-ki-marquee-mode');

    ensureArrows(state);
    state.arrows = state.section && state.section.querySelector('[data-ki-team-arrows]');

    if (state.prev) {
      listen(state, state.prev, 'click', function () { step(state, -1); });
    }
    if (state.next) {
      listen(state, state.next, 'click', function () { step(state, 1); });
    }

    var pending = 0;
    function requestPaint() {
      if (pending || state.destroyed) return;
      pending = requestAnimationFrame(function () {
        pending = 0;
        paint(state);
      });
    }
    listen(state, root, 'scroll', requestPaint, {passive: true});
    listen(state, window, 'resize', requestPaint, {passive: true});
    listen(state, reduce, 'change', requestPaint);

    root.addEventListener('keydown', function (event) {
      if (event.target.closest('a,input,textarea,select,button')) return;
      var nextIndex = event.key === 'ArrowRight' ? state.index + 1
        : event.key === 'ArrowLeft' ? state.index - 1
        : event.key === 'Home' ? 0
        : event.key === 'End' ? items(state).length - 1
        : null;
      if (nextIndex === null) return;
      event.preventDefault();
      select(state, nextIndex);
    });
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '0');

    if ('ResizeObserver' in window) {
      state.resize = new ResizeObserver(requestPaint);
      state.resize.observe(root);
      var first = items(state)[0];
      if (first) state.resize.observe(first);
    }

    // Prefer one card per arrow press even if scroll-snap settles mid-way.
    void stepPx(state);
    paint(state);
    state.cleanups.push(function () {
      if (pending) cancelAnimationFrame(pending);
    });
  }

  function refresh() {
    if (!started || editing()) return;
    document.querySelectorAll('[data-animation="team-marquee"]').forEach(function (root) {
      safe('team slider', function () { init(root); });
    });
    if (document.querySelector('[data-ki-page="about"]')) {
      document.querySelectorAll('[data-ki-footer] a[href]').forEach(function (link) {
        var routes = {'#main-content': '/', '#portfolio': '/#portfolio', '#about': '/about'};
        var href = link.getAttribute('href');
        if (routes[href]) link.setAttribute('href', routes[href]);
      });
    }
    document.querySelectorAll('[data-ki-page="about"] [data-ki-nav] a[href]').forEach(function (link) {
      try {
        var url = new URL(link.getAttribute('href'), window.location.href);
        if (url.origin === window.location.origin &&
            url.pathname.replace(/\/$/, '') === window.location.pathname.replace(/\/$/, '') &&
            !url.hash) {
          link.setAttribute('aria-current', 'page');
        }
      } catch (_) {}
    });
  }

  function destroy() {
    states.forEach(function (state) {
      state.destroyed = true;
      if (state.resize) state.resize.disconnect();
      state.cleanups.forEach(function (cleanup) { cleanup(); });
      state.root.removeAttribute('data-ki-team-slider');
    });
    states.clear();
  }

  window.KitownAbout = {
    version: '1.2.0',
    config: config,
    refresh: refresh,
    destroy: destroy,
    get sliderCount() { return states.size; },
    get errors() { return errors.slice(); }
  };

  function start() {
    if (started) return;
    started = true;
    refresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once: true});
  } else {
    start();
  }
  window.addEventListener('pagehide', destroy);
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) refresh();
  });
})();
