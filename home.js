/* Kitown — Home runtime, v1.0.0.
   Reuses the single Swiper bundle already loaded on Home. No autoplay or loop.
   Can load before or after script.js; all modules tolerate absent elements. */
   (function () {
    'use strict';
    var VERSION = '1.0.0';
    if (window.KitownHome && window.KitownHome.version === VERSION) {
      window.KitownHome.refresh(); return;
    }
    var config = Object.assign({sliderDuration: 650, sliderGap: 0.5,
      processScale: 0.96, processTilt: 5, processShade: 0.12}, window.KitownHomeConfig || {});
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var desktop = window.matchMedia('(min-width: 62rem)');
    var sliders = new Map(), processes = new Map(), errors = [];
    var booted = false, queued = false, pendingScroll = 0;
    function motion() { return window.KitownMotion; }
    function editing() {
      try { return !!(window.Webflow && window.Webflow.env && window.Webflow.env()); }
      catch (_) { return false; }
    }
    function number(el, attr, fallback, min, max) {
      var raw = el.getAttribute(attr);
      var value = raw === null || raw === '' ? fallback : Number(raw);
      return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }
    function rem() { return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }
    function safely(name, fn) {
      try { return fn(); } catch (error) { errors.push({feature: name, message: error.message}); return null; }
    }
    function paint(state, index, beginning, end, locked) {
      index = Math.max(0, Math.min(state.slides.length - 1, index || 0));
      state.index = index;
      state.bullets.forEach(function (bullet, i) {
        var selected = i === index;
        bullet.classList.toggle('is--active', selected); bullet.setAttribute('aria-current', String(selected));
        var dot = bullet.querySelector('[data-ki-pagination-dot],.pagination--dot');
        if (dot) dot.classList.toggle('is--active', selected);
      });
      [[state.prev, beginning || locked], [state.next, end || locked]].forEach(function (entry) {
        if (!entry[0]) return;
        entry[0].classList.toggle('is--disabled', Boolean(entry[1]));
        entry[0].disabled = Boolean(entry[1]); entry[0].setAttribute('aria-disabled', String(Boolean(entry[1])));
      });
    }
    function animateSlide(state, index) {
      var slide = state.slides[index];
      if (!slide || state.revealed.has(slide)) return;
      if (state.root.getBoundingClientRect().top >= window.innerHeight || state.root.getBoundingClientRect().bottom <= 0) return;
      var api = motion();
      if (!api) return;
      state.revealed.add(slide);
      if (reduce.matches) return;
      // The photo stays opaque throughout, avoiding grey flashes during navigation.
      var image = slide.querySelector('[data-ki-slide-image]');
      if (image) api.animate(image, [{transform: 'scale(1.025)'}, {transform: 'scale(1)'}], {duration: 800, delay: 0});
      slide.querySelectorAll('[data-ki-slide-text]').forEach(function (el, i) {
        api.animate(el, [{opacity: 0, transform: 'translateY(0.5rem)'}, {opacity: 1, transform: 'translateY(0rem)'}],
          {duration: 600, delay: i * 65});
      });
    }
    function speed(state) {
      return reduce.matches ? 0 : number(state.outer, 'data-ki-slider-duration', config.sliderDuration, 0, 2500);
    }
    function gap(state) {
      return number(state.outer, 'data-ki-slider-gap', config.sliderGap, 0, 6);
    }
    function moved(state) {
      var instance = state.instance;
      if (!instance || instance.destroyed) return;
      // The final snap may share realIndex with the penultimate slide in auto width.
      var index = instance.isEnd ? state.slides.length - 1 : instance.realIndex;
      paint(state, index, instance.isBeginning, instance.isEnd, instance.isLocked);
      animateSlide(state, state.index);
    }
    function initSwiper(state) {
      if (state.instance && !state.instance.destroyed) return;
      if (typeof window.Swiper !== 'function') { initFallback(state); return; }
      if (state.fallbackCleanup) { state.fallbackCleanup(); state.fallbackCleanup = null; }
      state.outer.removeAttribute('data-ki-slider-fallback');
      var existing = state.root.swiper;
      state.instance = existing && !existing.destroyed ? existing : new window.Swiper(state.root, {
        slidesPerView: 'auto', spaceBetween: gap(state) * rem(), speed: speed(state),
        loop: false, watchOverflow: true,
        keyboard: {enabled: true, onlyInViewport: true, pageUpDown: false},
        navigation: {prevEl: state.prev, nextEl: state.next, addIcons: false},
        a11y: {enabled: true, containerMessage: 'Property slides',
          prevSlideMessage: 'Previous residence', nextSlideMessage: 'Next residence',
          slideLabelMessage: 'Residence {{index}} of {{slidesLength}}'}
      });
      state.instance.params.speed = speed(state);
      state.instance.params.spaceBetween = gap(state) * rem();
      state.sync = function () { moved(state); };
      ['slideChange','snapIndexChange','fromEdge','reachEnd','resize','lock','unlock'].forEach(function (name) {
        state.instance.on(name, state.sync);
      });
      state.beforeResize = function () { state.instance.params.spaceBetween = gap(state) * rem(); };
      state.instance.on('beforeResize', state.beforeResize);
      state.instance.update(); moved(state);
    }
    function initFallback(state) {
      if (state.fallbackCleanup) return;
      state.outer.setAttribute('data-ki-slider-fallback', 'true');
      state.outer.style.setProperty('--ki-slider-gap', gap(state) + 'rem');
      var pending = 0;
      function update() {
        pending = 0;
        var left = state.root.getBoundingClientRect().left;
        var index = state.slides.reduce(function (best, slide, i) {
          return Math.abs(slide.getBoundingClientRect().left - left) <
            Math.abs(state.slides[best].getBoundingClientRect().left - left) ? i : best;
        }, 0);
        var end = state.root.scrollWidth - state.root.clientWidth - state.root.scrollLeft <= 1;
        paint(state, end ? state.slides.length - 1 : index, state.root.scrollLeft <= 1, end, false);
      }
      function request() { if (!pending) pending = requestAnimationFrame(update); }
      function prev() { select(state, Math.max(0, state.index - 1)); }
      function next() { select(state, Math.min(state.slides.length - 1, state.index + 1)); }
      state.root.addEventListener('scroll', request, {passive: true});
      if (state.prev) state.prev.addEventListener('click', prev);
      if (state.next) state.next.addEventListener('click', next);
      state.fallbackCleanup = function () {
        state.root.removeEventListener('scroll', request);
        if (state.prev) state.prev.removeEventListener('click', prev);
        if (state.next) state.next.removeEventListener('click', next);
        if (pending) cancelAnimationFrame(pending);
        state.root.scrollLeft = 0;
      };
      update();
    }
    function select(state, index) {
      if (state.instance && !state.instance.destroyed) {
        state.instance.slideTo(index, speed(state)); moved(state); return;
      }
      var slide = state.slides[index];
      if (!slide) return;
      var left = state.root.scrollLeft + slide.getBoundingClientRect().left - state.root.getBoundingClientRect().left;
      state.root.scrollTo({left: left, behavior: reduce.matches ? 'auto' : 'smooth'});
      paint(state, index, index === 0, index === state.slides.length - 1, false);
    }
    function initSliders() {
      document.querySelectorAll('[data-ki-slider]').forEach(function (outer) {
        if (outer.closest('[data-ki-motion="off"]') || editing()) return;
        var known = sliders.get(outer);
        if (known) { initSwiper(known); moved(known); return; }
        var root = outer.querySelector('[data-ki-swiper]');
        if (!root) return;
        var slides = Array.from(root.querySelectorAll('[data-ki-slide]'));
        if (!slides.length) return;
        var state = {outer: outer, root: root, slides: slides,
          prev: outer.querySelector('[data-portfolio-prev]'), next: outer.querySelector('[data-portfolio-next]'),
          bullets: Array.from(outer.querySelectorAll('[data-ki-pagination-item]')), revealed: new WeakSet(), index: 0};
        sliders.set(outer, state);
        state.bullets.forEach(function (bullet, index) {
          // The four editable DIV controls from Webflow remain the controls.
          bullet.setAttribute('role', 'button'); bullet.setAttribute('tabindex', '0');
          var title = slides[index] && slides[index].querySelector('[data-ki-slide-title]');
          if (title) bullet.setAttribute('aria-label', 'Show ' + title.textContent.trim());
          bullet.addEventListener('click', function () { select(state, index); });
          bullet.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(state, index); }
          });
        });
        initSwiper(state);
        if ('IntersectionObserver' in window) {
          state.observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) { if (entry.isIntersecting) animateSlide(state, slides.indexOf(entry.target)); });
          }, {threshold: 0.15});
          slides.forEach(function (slide) { state.observer.observe(slide); });
        }
      });
    }
    function resetProcess(state) {
      state.root.removeAttribute('data-ki-process-ready'); state.enabled = false;
      state.items.forEach(function (item) {
        ['--ki-process-scale','--ki-process-tilt','--ki-process-shade','--ki-process-index'].forEach(function (key) {
          item.style.removeProperty(key);
        });
      });
    }
    function measureProcess(state) {
      resetProcess(state);
      if (!desktop.matches || reduce.matches || editing() || state.root.closest('[data-ki-motion="off"]') || state.focused) return;
      // Tall cards are left in natural flow so their full text can always be read.
      var available = window.innerHeight - rem();
      if (state.items.length < 2 || state.items.some(function (item) { return item.offsetHeight > available; })) return;
      state.items.forEach(function (item, index) { item.style.setProperty('--ki-process-index', String(index + 1)); });
      state.root.setAttribute('data-ki-process-ready', 'true'); state.enabled = true;
    }
    function updateProcess(state) {
      if (!state.enabled) return;
      var bounds = state.root.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight) return;
      state.items.forEach(function (item, index) {
        var next = state.items[index + 1];
        var height = item.offsetHeight;
        var progress = next ? Math.max(0, Math.min(1, 1 - next.getBoundingClientRect().top / height)) : 0;
        var targetScale = number(state.root, 'data-ki-process-scale', config.processScale, 0.9, 1);
        var tilt = number(state.root, 'data-ki-process-tilt', config.processTilt, 0, 12);
        var shade = number(state.root, 'data-ki-process-shade', config.processShade, 0, 0.25);
        item.style.setProperty('--ki-process-scale', String(1 - (1 - targetScale) * progress));
        item.style.setProperty('--ki-process-tilt', (tilt * progress).toFixed(3) + 'deg');
        item.style.setProperty('--ki-process-shade', String(shade * progress));
      });
    }
    function onScroll() {
      if (pendingScroll) return;
      pendingScroll = requestAnimationFrame(function () {
        pendingScroll = 0; processes.forEach(function (state) { updateProcess(state); });
      });
    }
    function measureAll() {
      processes.forEach(function (state) { safely('process measurement', function () { measureProcess(state); updateProcess(state); }); });
      sliders.forEach(function (state) {
        if (state.instance && !state.instance.destroyed) {
          state.instance.params.speed = speed(state); state.instance.params.spaceBetween = gap(state) * rem();
          if (reduce.matches) state.instance.slideTo(state.instance.activeIndex, 0);
          state.instance.update(); moved(state);
        }
      });
    }
    function initProcesses() {
      document.querySelectorAll('[data-ki-process]').forEach(function (root) {
        if (processes.has(root)) return;
        var items = Array.from(root.querySelectorAll('[data-ki-process-item]'));
        if (!items.length) return;
        var state = {root: root, items: items, enabled: false, focused: false};
        processes.set(root, state);
        root.addEventListener('focusin', function () { state.focused = true; measureProcess(state); });
        root.addEventListener('focusout', function () {
          requestAnimationFrame(function () { state.focused = root.contains(document.activeElement); measureProcess(state); updateProcess(state); });
        });
        if ('ResizeObserver' in window) {
          state.observer = new ResizeObserver(function () { measureProcess(state); updateProcess(state); });
          items.forEach(function (item) { state.observer.observe(item); });
        }
        measureProcess(state); updateProcess(state);
      });
    }
    function refresh() {
      if (!booted) return;
      // CMS removals release observers, maps and owned Swiper instances.
      sliders.forEach(function (state, root) {
        if (root.isConnected) return;
        if (state.observer) state.observer.disconnect();
        if (state.fallbackCleanup) state.fallbackCleanup();
        if (state.instance && !state.instance.destroyed) state.instance.destroy(true, true);
        sliders.delete(root);
      });
      processes.forEach(function (state, root) {
        if (!root.isConnected) { if (state.observer) state.observer.disconnect(); processes.delete(root); }
      });
      safely('slider', initSliders); safely('process', initProcesses);
    }
    function boot() {
      if (booted) return; booted = true; refresh();
      window.addEventListener('scroll', onScroll, {passive: true});
      window.addEventListener('resize', measureAll, {passive: true});
      window.addEventListener('pageshow', function () { refresh(); measureAll(); });
      reduce.addEventListener('change', measureAll); desktop.addEventListener('change', measureAll);
      document.querySelectorAll('script[src*="swiper"]').forEach(function (script) { script.addEventListener('load', refresh, {once: true}); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureAll);
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function (mutations) {
          var changed = mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes)).some(function (node) {
              return node.nodeType === 1 && (node.matches('[data-ki-slider],[data-ki-process]') || node.querySelector('[data-ki-slider],[data-ki-process]'));
            });
          });
          if (changed && !queued) { queued = true; requestAnimationFrame(function () { queued = false; refresh(); }); }
        });
        mo.observe(document.body, {childList: true, subtree: true});
      }
    }
    document.addEventListener('kitown:motion-ready', refresh);
    document.addEventListener('kitown:refresh', function () { refresh(); measureAll(); });
    window.KitownHome = {version: VERSION, config: config, errors: errors, refresh: refresh,
      get sliderCount() { return sliders.size; }, get processCount() { return processes.size; }};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
    else boot();
  })();
  