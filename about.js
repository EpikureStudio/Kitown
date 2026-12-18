/* Kitown — About runtime, v1.3.7.
   Team portraits: infinite Swiper loop with arrows + pagination dots.
   LinkedIn icons use URLs from the live kitown.fr team data (CMS field when bound).
   Reuses the same Swiper 14 bundle as Home (loaded on the About page). */
(function () {
  'use strict';
  if (window.KitownAbout && window.KitownAbout.version === '1.3.7' &&
      typeof window.KitownAbout.refresh === 'function') {
    window.KitownAbout.refresh();
    return;
  }
  if (window.KitownAbout && typeof window.KitownAbout.destroy === 'function') {
    try { window.KitownAbout.destroy(); } catch (_) {}
  }

  var config = Object.assign({sliderDuration: 650, sliderGap: 1}, window.KitownAboutConfig || {});
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var states = new Map();
  var errors = [];
  var started = false;
  var waiters = [];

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

  function rem() {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }

  function number(value, fallback, min, max) {
    var n = Number(value);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(min, Math.min(max, n));
  }

  function listen(state, target, name, fn, options) {
    target.addEventListener(name, fn, options);
    state.cleanups.push(function () { target.removeEventListener(name, fn, options); });
  }

  function speed() {
    return reduce.matches ? 0 : number(config.sliderDuration, 650, 0, 2500);
  }

  function gapPx(state) {
    var gapRem = number(state.root.getAttribute('data-ki-slider-gap'), config.sliderGap, 0, 6);
    var cssGap = Number.parseFloat(getComputedStyle(state.track).columnGap);
    if (Number.isFinite(cssGap) && cssGap > 0) return cssGap;
    return gapRem * rem();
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

  function originals(state) {
    return Array.from(state.track.querySelectorAll(':scope > .team--item')).filter(function (el) {
      return !el.classList.contains('swiper-slide-duplicate');
    });
  }

  // Sourced from https://kitown.fr/ team SPA payload (Laetitia has no public LinkedIn there).
  var LINKEDIN_BY_NAME = {
    'alexandre morineau': 'https://www.linkedin.com/in/alexandre-morineau-177576375/',
    'pierre rakotovao': 'https://www.linkedin.com/in/pierre-rakotovao-3a9001100/',
    'yankel bensoussan': 'https://www.linkedin.com/in/yankel-bensoussan-14881940/',
    'marine schermesser': 'https://www.linkedin.com/in/marine-schermesser-9651b4159/',
    'hugo de la chapelle': 'https://www.linkedin.com/in/hugo-de-la-chapelle/'
  };

  var LINKEDIN_ICON =
    '<svg preserveAspectRatio="xMidYMid meet" width="100%" height="100%" viewBox="0 0 16 16" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" class="team--linkedin-icon">' +
    '<path d="M4 2H12C13.1046 2 14 2.89543 14 4V12C14 13.1046 13.1046 14 12 14H4C2.89543 14 2 13.1046 2 12V4C2 2.89543 2.89543 2 4 2Z" stroke-width="1.06667" stroke="currentColor"></path>' +
    '<path d="M5.33333 7.33333V10.6667M5.33333 5.33333V5.34M8 10.6667V7.33333M8 8.66667C8 7.66667 8.66667 7.33333 9.33333 7.33333C10 7.33333 10.6667 7.66667 10.6667 8.66667V10.6667" stroke-width="1.06667" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor"></path>' +
    '</svg>';

  function normalizeName(value) {
    return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function linkedInUrlForCard(card) {
    var existing = card.querySelector('[data-ki-team-linkedin], a.team--linkedin');
    if (existing) {
      var href = existing.getAttribute('href') || '';
      if (/linkedin\.com/i.test(href)) return href;
    }
    var bound = card.getAttribute('data-ki-linkedin') ||
      (card.querySelector('[data-ki-linkedin]') && card.querySelector('[data-ki-linkedin]').getAttribute('href'));
    if (bound && /linkedin\.com/i.test(bound)) return bound;
    var nameEl = card.querySelector('.is--team-name, .team--name');
    var name = normalizeName(nameEl && nameEl.textContent);
    return LINKEDIN_BY_NAME[name] || '';
  }

  function openLinkedInInNewTab(card) {
    card.querySelectorAll('a.team--linkedin, a[data-ki-team-linkedin]').forEach(function (link) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    });
  }

  function ensureLinkedInIcons(state) {
    originals(state).forEach(function (item) {
      var card = item.querySelector('.team--card') || item;
      // Native Webflow CMS-bound icon takes priority; skip JS inject.
      if (card.querySelector('[data-ki-team-linkedin], a.team--linkedin')) {
        openLinkedInInNewTab(card);
        return;
      }
      var url = linkedInUrlForCard(card);
      if (!url) return;
      var nameEl = card.querySelector('.is--team-name, .team--name');
      var labelName = (nameEl && nameEl.textContent.trim()) || 'team member';
      var row = card.querySelector('.team--name-row');
      if (!row && nameEl && nameEl.parentNode) {
        row = document.createElement('div');
        row.className = 'team--name-row';
        nameEl.parentNode.insertBefore(row, nameEl);
        row.appendChild(nameEl);
      }
      var host = row || card.querySelector('.team--meta') || card;
      var link = document.createElement('a');
      link.className = 'team--linkedin';
      link.setAttribute('data-ki-team-linkedin', '');
      link.setAttribute('href', url);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('aria-label', 'LinkedIn profile of ' + labelName);
      link.innerHTML = LINKEDIN_ICON;
      host.appendChild(link);
    });
  }

  function makeArrow(dir) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'team--arrow';
    button.setAttribute(dir === 'prev' ? 'data-ki-team-prev' : 'data-ki-team-next', '');
    button.setAttribute('aria-label', dir === 'prev' ? 'Previous team member' : 'Next team member');
    button.textContent = dir === 'prev' ? '←' : '→';
    return button;
  }

  function ensureControls(state) {
    var existing = state.section && state.section.querySelector('[data-ki-team-controls]');
    var controls = existing;
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'team--controls';
      controls.setAttribute('data-ki-team-controls', '');
      state.root.insertAdjacentElement('afterend', controls);
    }
    state.controls = controls;

    // Normalize to centered layout: prev · dots · next (no arrows wrapper).
    var prev = controls.querySelector('[data-ki-team-prev]') || makeArrow('prev');
    var next = controls.querySelector('[data-ki-team-next]') || makeArrow('next');
    var pagination = controls.querySelector('[data-ki-team-pagination]');
    if (!pagination) {
      pagination = document.createElement('div');
      pagination.className = 'pagination--wrapper is--team';
      pagination.setAttribute('data-ki-team-pagination', '');
      pagination.setAttribute('aria-label', 'Choose a team member');
    }
    [prev, next, pagination].forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    var legacyArrows = controls.querySelector('[data-ki-team-arrows]');
    if (legacyArrows) legacyArrows.remove();
    controls.append(prev, pagination, next);

    var toolbarArrows = state.section && state.section.querySelector('.team--toolbar [data-ki-team-arrows]');
    if (toolbarArrows) toolbarArrows.remove();

    state.pagination = pagination;
    state.prev = prev;
    state.next = next;
    enhanceArrow(state.prev);
    enhanceArrow(state.next);
  }

  function prepareMarkup(state) {
    state.root.classList.add('swiper', 'is--team');
    state.track.classList.add('swiper-wrapper');
    originals(state).forEach(function (item) {
      item.classList.add('swiper-slide');
      item.setAttribute('data-ki-team-slide', '');
    });
  }

  function syncPagination(state) {
    if (!state.pagination) return;
    var count = Math.max(originals(state).length, 1);
    var bullets = Array.from(state.pagination.querySelectorAll('[data-ki-team-dot]'));
    while (bullets.length < count) {
      var item = document.createElement('div');
      item.className = 'pagination--item';
      item.setAttribute('data-ki-team-dot', '');
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      var index = bullets.length;
      item.setAttribute('aria-label', 'Show team member ' + (index + 1));
      var dot = document.createElement('div');
      dot.className = 'pagination--dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.setAttribute('data-ki-team-dot-mark', '');
      item.appendChild(dot);
      state.pagination.appendChild(item);
      bullets.push(item);
    }
    while (bullets.length > count) {
      var extra = bullets.pop();
      if (extra && extra.parentNode) extra.parentNode.removeChild(extra);
    }
    state.bullets = bullets;
    bullets.forEach(function (bullet, index) {
      if (bullet.getAttribute('data-ki-team-dot-bound') === 'true') return;
      bullet.setAttribute('data-ki-team-dot-bound', 'true');
      listen(state, bullet, 'click', function () { select(state, index); });
      listen(state, bullet, 'keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(state, index);
        }
      });
    });
  }

  function realIndex(state) {
    if (state.instance && !state.instance.destroyed && Number.isFinite(state.instance.realIndex)) {
      return state.instance.realIndex;
    }
    return state.index || 0;
  }

  function paint(state) {
    var count = originals(state).length;
    var locked = count < 2;
    state.index = realIndex(state);

    [[state.prev, locked], [state.next, locked]].forEach(function (pair) {
      var button = pair[0];
      var disabled = pair[1];
      if (!button) return;
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
      button.classList.toggle('is--disabled', disabled);
    });

    if (state.controls) state.controls.hidden = locked;
    if (state.bullets) {
      state.bullets.forEach(function (bullet, index) {
        var active = index === state.index;
        bullet.classList.toggle('is--active', active);
        bullet.setAttribute('aria-current', active ? 'true' : 'false');
        var mark = bullet.querySelector('[data-ki-team-dot-mark]');
        if (mark) mark.classList.toggle('is--active', active);
      });
    }
  }

  function select(state, index, instant) {
    var count = originals(state).length;
    if (!count) return;
    index = ((index % count) + count) % count;
    if (state.instance && !state.instance.destroyed) {
      if (typeof state.instance.slideToLoop === 'function') {
        state.instance.slideToLoop(index, instant ? 0 : speed());
      } else {
        state.instance.slideTo(index, instant ? 0 : speed());
      }
      paint(state);
      return;
    }
    state.index = index;
    paint(state);
  }

  function step(state, direction) {
    if (state.instance && !state.instance.destroyed) {
      if (direction > 0) state.instance.slideNext(speed());
      else state.instance.slidePrev(speed());
      return;
    }
    select(state, realIndex(state) + direction);
  }

  function destroySwiper(state) {
    if (state.instance && !state.instance.destroyed) {
      try { state.instance.destroy(true, true); } catch (_) {}
    }
    state.instance = null;
    try { delete state.root.swiper; } catch (_) { state.root.swiper = undefined; }
  }

  function initSwiper(state) {
    if (typeof window.Swiper !== 'function') return false;
    destroySwiper(state);
    prepareMarkup(state);
    var count = originals(state).length;
    if (count < 2) {
      paint(state);
      return true;
    }

    try {
      state.instance = new window.Swiper(state.root, {
        slidesPerView: 'auto',
        slidesPerGroup: 1,
        spaceBetween: gapPx(state),
        speed: speed(),
        loop: true,
        loopAdditionalSlides: Math.min(count, 4),
        watchOverflow: true,
        centeredSlides: false,
        grabCursor: true,
        keyboard: {enabled: false},
        navigation: {enabled: false, addIcons: false},
        a11y: {
          enabled: true,
          containerMessage: 'Team portraits',
          prevSlideMessage: 'Previous team member',
          nextSlideMessage: 'Next team member',
          slideLabelMessage: 'Team member {{index}} of {{slidesLength}}'
        },
        on: {
          init: function () { paint(state); },
          slideChange: function () { paint(state); },
          realIndexChange: function () { paint(state); },
          resize: function (swiper) {
            var nextGap = gapPx(state);
            if (swiper.params.spaceBetween !== nextGap) {
              swiper.params.spaceBetween = nextGap;
              swiper.update();
            }
            paint(state);
          },
          loopFix: function () { paint(state); }
        }
      });
    } catch (error) {
      errors.push({feature: 'team swiper', message: error.message});
      state.instance = null;
      return false;
    }

    if (state.instance && state.instance.navigation && state.instance.navigation.destroy) {
      state.instance.navigation.destroy();
    }
    state.instance.update();
    paint(state);
    return true;
  }

  function whenSwiperReady(fn) {
    if (typeof window.Swiper === 'function') {
      fn();
      return;
    }
    waiters.push(fn);
    if (whenSwiperReady.listening) return;
    whenSwiperReady.listening = true;
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (typeof window.Swiper === 'function' || tries > 40) {
        clearInterval(timer);
        var queue = waiters.splice(0, waiters.length);
        queue.forEach(function (cb) { try { cb(); } catch (_) {} });
      }
    }, 50);
    document.querySelectorAll('script[src*="swiper"]').forEach(function (script) {
      script.addEventListener('load', function () {
        var queue = waiters.splice(0, waiters.length);
        queue.forEach(function (cb) { try { cb(); } catch (_) {} });
      }, {once: true});
    });
  }

  function init(root) {
    var old = states.get(root);
    if (old) {
      syncPagination(old);
      if (!initSwiper(old)) paint(old);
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
      controls: null,
      pagination: null,
      bullets: [],
      instance: null,
      index: 0,
      destroyed: false,
      cleanups: []
    };
    states.set(root, state);

    root.setAttribute('data-ki-team-slider', 'true');
    root.setAttribute('aria-roledescription', 'carousel');
    root.removeAttribute('data-ki-marquee-ready');
    root.removeAttribute('data-ki-marquee-dragging');
    root.removeAttribute('data-ki-marquee-mode');

    ensureLinkedInIcons(state);
    ensureControls(state);
    syncPagination(state);

    if (state.prev) listen(state, state.prev, 'click', function () { step(state, -1); });
    if (state.next) listen(state, state.next, 'click', function () { step(state, 1); });

    listen(state, reduce, 'change', function () {
      if (state.instance && !state.instance.destroyed) {
        state.instance.params.speed = speed();
        state.instance.update();
      }
    });

    root.addEventListener('keydown', function (event) {
      if (event.target.closest('a,input,textarea,select,button')) return;
      var nextIndex = event.key === 'ArrowRight' ? realIndex(state) + 1
        : event.key === 'ArrowLeft' ? realIndex(state) - 1
        : event.key === 'Home' ? 0
        : event.key === 'End' ? originals(state).length - 1
        : null;
      if (nextIndex === null) return;
      event.preventDefault();
      if (event.key === 'ArrowRight') step(state, 1);
      else if (event.key === 'ArrowLeft') step(state, -1);
      else select(state, nextIndex);
    });
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '0');

    whenSwiperReady(function () {
      if (state.destroyed) return;
      if (!initSwiper(state)) paint(state);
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
      destroySwiper(state);
      state.cleanups.forEach(function (cleanup) { cleanup(); });
      state.root.removeAttribute('data-ki-team-slider');
      state.root.classList.remove('swiper', 'is--team');
      if (state.track) state.track.classList.remove('swiper-wrapper');
      if (state.controls && state.controls.parentNode) state.controls.parentNode.removeChild(state.controls);
    });
    states.clear();
  }

  window.KitownAbout = {
    version: '1.3.7',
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
