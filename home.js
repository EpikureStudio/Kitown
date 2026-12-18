/* Kitown — Home runtime, v1.5.0.
   Reuses the single Swiper bundle already loaded on Home. No autoplay or loop.
   Can load before or after script.js; all modules tolerate absent elements. */
   (function () {
    'use strict';
    var VERSION = '1.5.0';
    if (window.KitownHome && typeof window.KitownHome.refresh === 'function') {
      window.KitownHome.refresh(); return;
    }
    var config = Object.assign({sliderDuration: 650, sliderGap: 0.5,
      parallaxDistance: 1.25, parallaxMobileDistance: 0.5, parallaxSmoothness: 0.18,
      processScale: 0.94, processTilt: 5, processShade: 0.16, processSmoothness: 0.14}, window.KitownHomeConfig || {});
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var desktop = window.matchMedia('(min-width: 62rem)');
    var sliders = new Map(), processes = new Map(), parallaxes = new Map(), figures = new WeakSet(), errors = [];
    var booted = false, queued = false, pendingScroll = 0;
    function motion() { return window.KitownMotion; }
    function editing() {
      try { return !!(window.Webflow && window.Webflow.env && (window.Webflow.env('design') || window.Webflow.env('editor'))); }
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
    function nearest(values, value) {
      return values.reduce(function (best, current, i) {
        return Math.abs(current - value) < Math.abs(values[best] - value) ? i : best;
      }, 0);
    }
    function syncPositions(state) {
      if (state.instance && !state.instance.destroyed) {
        state.positions = Array.from(state.instance.snapGrid || [0]);
        state.slidePositions = Array.from(state.instance.slidesGrid || [0]);
      } else {
        var first = state.slides[0].getBoundingClientRect().left;
        var max = Math.max(0,state.root.scrollWidth - state.root.clientWidth);
        state.slidePositions = state.slides.map(function (slide) { return slide.getBoundingClientRect().left - first; });
        state.positions = state.slidePositions.filter(function (position) { return position <= max; });
        if (!state.positions.length) state.positions = [0];
        if (max - state.positions[state.positions.length - 1] > 0.5) state.positions.push(max);
      }
      if (!state.positions.length) state.positions = [0];
    }
    function paint(state, index, beginning, end, locked, currentSlide) {
      var count = state.positions.length;
      index = Math.max(0, Math.min(count - 1, index || 0));
      state.index = index;
      state.currentSlide = Math.max(0,Math.min(state.slides.length - 1,currentSlide || 0));
      state.slides.forEach(function (slide, i) { slide.setAttribute('data-ki-current', String(i === state.currentSlide)); });
      var restoreFocus = false;
      state.bullets.forEach(function (bullet, i) {
        var available = i < count, selected = available && i === index;
        if (!available && document.activeElement === bullet) restoreFocus = true;
        bullet.hidden = !available; bullet.setAttribute('aria-hidden',String(!available));
        bullet.setAttribute('tabindex',available ? '0' : '-1');
        bullet.classList.toggle('is--active', selected); bullet.setAttribute('aria-current', String(selected));
        var dot = bullet.querySelector('[data-ki-pagination-dot],.pagination--dot');
        if (dot) dot.classList.toggle('is--active', selected);
        if (available) {
          var slide = state.slides[nearest(state.slidePositions,state.positions[i])];
          var title = slide && slide.querySelector('h3[data-animation="fade"],[data-ki-slide-title]');
          bullet.setAttribute('aria-label','Show residence position ' + (i + 1) + ' of ' + count + (title ? ' — ' + title.textContent.trim() : ''));
        }
      });
      if (restoreFocus && state.bullets[index]) state.bullets[index].focus();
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
      slide.querySelectorAll('[data-animation="fade"],[data-ki-slide-text]').forEach(function (el, i) {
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
      // The real snap grid owns navigation and pagination. A final bounded stop
      // may show several cards and must not be presented as four fake positions.
      syncPositions(state);
      var index = Number.isFinite(instance.snapIndex) ? instance.snapIndex : nearest(state.positions,-instance.translate);
      paint(state, index, instance.isBeginning, instance.isEnd, instance.isLocked, instance.activeIndex);
      animateSlide(state, state.currentSlide);
    }
    function initSwiper(state) {
      if (state.instance && !state.instance.destroyed) return;
      if (typeof window.Swiper !== 'function') { initFallback(state); return; }
      var selected = state.index;
      if (state.fallbackCleanup) { state.fallbackCleanup(); state.fallbackCleanup = null; }
      state.outer.removeAttribute('data-ki-slider-fallback');
      var existing = state.root.swiper;
      state.instance = existing && !existing.destroyed ? existing : new window.Swiper(state.root, {
        slidesPerView: 'auto', slidesPerGroup: 1, spaceBetween: gap(state) * rem(), speed: speed(state),
        loop: false, rewind: false, watchOverflow: true, centeredSlides: false, centeredSlidesBounds: false,
        // Move by one card and its gap, shortening only the final bounded move.
        keyboard: {enabled: false}, navigation: {enabled: false, addIcons: false},
        a11y: {enabled: true, containerMessage: 'Property slides',
          prevSlideMessage: 'Previous residence', nextSlideMessage: 'Next residence',
          slideLabelMessage: 'Residence {{index}} of {{slidesLength}}'}
      });
      if (state.instance.navigation && state.instance.navigation.destroy) state.instance.navigation.destroy();
      if (state.instance.keyboard && state.instance.keyboard.disable) state.instance.keyboard.disable();
      if (state.instance.params.loop && state.instance.loopDestroy) state.instance.loopDestroy();
      var layout = {slidesPerView:'auto',slidesPerGroup:1,slidesPerGroupSkip:0,slidesPerGroupAuto:false,
        centeredSlides:false,centeredSlidesBounds:false,loop:false,rewind:false};
      Object.assign(state.instance.params,layout);
      if (state.instance.originalParams) Object.assign(state.instance.originalParams,layout);
      state.instance.params.speed = speed(state);
      state.instance.params.spaceBetween = gap(state) * rem();
      state.sync = function () { moved(state); };
      ['slideChange','snapIndexChange','fromEdge','reachEnd','resize','lock','unlock','update','transitionEnd'].forEach(function (name) {
        state.instance.on(name, state.sync);
      });
      state.beforeResize = function () { state.instance.params.spaceBetween = gap(state) * rem(); };
      state.instance.on('beforeResize', state.beforeResize);
      state.instance.update();
      syncPositions(state);
      state.instance.slideTo(Math.min(selected,state.positions.length - 1),0,false); moved(state);
    }
    function initFallback(state) {
      if (state.fallbackCleanup) return;
      state.outer.setAttribute('data-ki-slider-fallback', 'true');
      state.outer.style.setProperty('--ki-slider-gap', gap(state) + 'rem');
      var pending = 0;
      function update() {
        pending = 0;
        syncPositions(state);
        var index = nearest(state.positions,state.root.scrollLeft);
        var slideIndex = nearest(state.slidePositions,state.root.scrollLeft);
        var max = state.positions[state.positions.length - 1];
        paint(state,index,state.root.scrollLeft <= 1,max - state.root.scrollLeft <= 1,max <= 0,slideIndex);
      }
      function request() { if (!pending) pending = requestAnimationFrame(update); }
      state.root.addEventListener('scroll', request, {passive: true});
      state.fallbackUpdate = update;
      state.fallbackCleanup = function () {
        state.root.removeEventListener('scroll', request);
        if (pending) cancelAnimationFrame(pending);
        state.root.scrollLeft = 0;
        state.fallbackUpdate = null;
      };
      update();
    }
    function select(state, index, instant) {
      syncPositions(state);
      index = Math.max(0, Math.min(state.positions.length - 1, index));
      if (state.instance && !state.instance.destroyed) {
        state.instance.slideTo(index, instant ? 0 : speed(state)); moved(state); return;
      }
      state.root.scrollTo({left:state.positions[index],behavior:reduce.matches || instant ? 'auto' : 'smooth'});
      if (state.fallbackUpdate) state.fallbackUpdate();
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
          bullets: Array.from(outer.querySelectorAll('[data-ki-pagination-item]')), revealed: new WeakSet(), index: 0,
          currentSlide:0,positions:[0],slidePositions:[0]};
        sliders.set(outer, state);
        function prev() { select(state, state.index - 1); }
        function next() { select(state, state.index + 1); }
        if (state.prev) state.prev.addEventListener('click', prev);
        if (state.next) state.next.addEventListener('click', next);
        state.controlsCleanup = function () {
          if (state.prev) state.prev.removeEventListener('click', prev);
          if (state.next) state.next.removeEventListener('click', next);
        };
        outer.addEventListener('keydown', function (event) {
          if (event.target.closest('a,input,textarea,select')) return;
          var index = event.key === 'ArrowRight' ? state.index + 1 : event.key === 'ArrowLeft' ? state.index - 1 :
            event.key === 'Home' ? 0 : event.key === 'End' ? state.positions.length - 1 : null;
          if (index === null) return;
          event.preventDefault(); select(state, index);
          if (event.target.matches('[data-ki-pagination-item]') && state.bullets[state.index]) state.bullets[state.index].focus();
        });
        state.bullets.forEach(function (bullet, index) {
          // The four editable DIV controls from Webflow remain the controls.
          bullet.setAttribute('role', 'button'); bullet.setAttribute('tabindex', '0');
          bullet.addEventListener('click', function () { if (!bullet.hidden) select(state, index); });
          bullet.addEventListener('keydown', function (event) {
            if (!bullet.hidden && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); select(state, index); }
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
    function initFigures() {
      var api = motion();
      if (!api || editing()) return;
      document.querySelectorAll('[data-ki-stat]').forEach(function (card) {
        if (figures.has(card) || card.closest('[data-ki-motion="off"]')) return;
        figures.add(card);
        var media = card.querySelector('[data-ki-stat-media]');
        var image = card.querySelector('[data-ki-stat-image]');
        if (!media || !image) return;
        api.observe(media, function () {
          if (reduce.matches) return;
          api.animate(media,[{clipPath:'inset(0rem 0rem 15% 0rem)'},{clipPath:'inset(0rem)'}],{duration:1000,delay:0});
          api.animate(image,[{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:1200,delay:0});
        });
      });
    }
    function resetProcess(state) {
      state.root.removeAttribute('data-ki-process-ready'); state.enabled = false;
      state.root.style.removeProperty('--ki-process-top');
      state.progress = state.items.map(function () { return 0; });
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
      var nav = document.querySelector('[data-ki-nav]');
      state.top = nav ? nav.getBoundingClientRect().height + rem() : rem();
      var available = window.innerHeight - state.top - rem();
      if (state.items.length < 2 || state.items.some(function (item) { return item.offsetHeight > available; })) return;
      state.items.forEach(function (item, index) { item.style.setProperty('--ki-process-index', String(index + 1)); });
      state.root.style.setProperty('--ki-process-top', (state.top / rem()).toFixed(4) + 'rem');
      state.root.setAttribute('data-ki-process-ready', 'true'); state.enabled = true;
    }
    function updateProcess(state, elapsed, instant) {
      if (!state.enabled) return false;
      var bounds = state.root.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight) return false;
      var busy = false;
      var smoothness = number(state.root, 'data-ki-process-smoothness', config.processSmoothness, 0, 0.6);
      var alpha = instant || !smoothness ? 1 : 1 - Math.exp(-elapsed / (smoothness * 1000));
      state.items.forEach(function (item, index) {
        var next = state.items[index + 1], height = item.offsetHeight;
        var target = next ? Math.max(0, Math.min(1, 1 - (next.getBoundingClientRect().top - state.top) / height)) : 0;
        var current = state.progress[index] || 0;
        current += (target - current) * alpha;
        if (Math.abs(target - current) < 0.0005) current = target; else busy = true;
        state.progress[index] = current;
        var eased = current * current * (3 - 2 * current);
        var targetScale = number(state.root, 'data-ki-process-scale', config.processScale, 0.88, 1);
        var tilt = number(state.root, 'data-ki-process-tilt', config.processTilt, 0, 12);
        var shade = number(state.root, 'data-ki-process-shade', config.processShade, 0, 0.3);
        item.style.setProperty('--ki-process-scale', (1 - (1 - targetScale) * eased).toFixed(5));
        item.style.setProperty('--ki-process-tilt', (tilt * eased).toFixed(3) + 'deg');
        item.style.setProperty('--ki-process-shade', (shade * eased).toFixed(4));
      });
      return busy;
    }
    function resetParallax(state) {
      state.enabled = false; state.current = 0; state.lastValue = null;
      state.root.removeAttribute('data-ki-parallax-ready');
      state.root.style.removeProperty('--ki-parallax-bleed');
      state.image.style.removeProperty('--ki-parallax-y');
    }
    function updateParallax(state, elapsed, instant) {
      if (!state.enabled || !state.root.isConnected || document.hidden ||
          (motion() && motion().loading)) return false;
      var bounds = state.root.getBoundingClientRect();
      var progress = Math.max(0, Math.min(1, (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height)));
      var target = (progress * 2 - 1) * state.range;
      var visible = bounds.bottom >= 0 && bounds.top <= window.innerHeight;
      var smoothness = number(state.root, 'data-parallax-smoothness', config.parallaxSmoothness, 0, 0.6);
      var alpha = instant || !visible || !smoothness ? 1 : 1 - Math.exp(-elapsed / (smoothness * 1000));
      state.current += (target - state.current) * alpha;
      var busy = visible && Math.abs(target - state.current) >= 0.01;
      if (!busy) state.current = target;
      var value = (state.current / rem()).toFixed(5) + 'rem';
      if (value !== state.lastValue) {
        state.image.style.setProperty('--ki-parallax-y', value); state.lastValue = value;
      }
      return busy;
    }
    function measureParallax(state) {
      if (document.hidden) return;
      var previous = state.current, wasEnabled = state.enabled;
      resetParallax(state);
      if (reduce.matches || editing() || state.root.closest('[data-ki-motion="off"]')) return;
      var bounds = state.root.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      var amplitude = desktop.matches ? config.parallaxDistance : config.parallaxMobileDistance;
      var distance = number(state.root, 'data-parallax-distance', amplitude, 0, 4);
      // The frame stays native. Overscan covers the whole motion range and a
      // small rem-based safety margin, so the crop never exposes an empty edge.
      state.range = Math.min(distance * rem(), bounds.height * (desktop.matches ? 0.1 : 0.06));
      if (!state.range) return;
      state.root.style.setProperty('--ki-parallax-bleed', (2 * (state.range / rem() + 0.0625)).toFixed(5) + 'rem');
      state.root.setAttribute('data-ki-parallax-ready', 'true'); state.enabled = true;
      if (wasEnabled) state.current = Math.max(-state.range, Math.min(state.range, previous));
      if (updateParallax(state, 16, !wasEnabled)) onScroll();
    }
    function initParallaxes() {
      document.querySelectorAll('[data-animation="parallax"]').forEach(function (root) {
        if (parallaxes.has(root)) return;
        var image = Array.from(root.children).find(function (child) { return child.tagName === 'IMG'; });
        if (!image) return;
        var state = {root: root, image: image, enabled: false, current: 0};
        parallaxes.set(root, state); measureParallax(state);
        if ('ResizeObserver' in window) {
          state.observer = new ResizeObserver(function () { measureParallax(state); });
          state.observer.observe(root);
        }
      });
    }
    var lastFrame = 0;
    function scrollFrame(time) {
      pendingScroll = 0;
      var elapsed = lastFrame ? Math.min(64, time - lastFrame) : 16;
      lastFrame = time;
      var busy = false;
      processes.forEach(function (state) { if (updateProcess(state, elapsed, false)) busy = true; });
      parallaxes.forEach(function (state) { if (updateParallax(state, elapsed, false)) busy = true; });
      if (busy) pendingScroll = requestAnimationFrame(scrollFrame); else lastFrame = 0;
    }
    function onScroll() { if (!pendingScroll) pendingScroll = requestAnimationFrame(scrollFrame); }
    function measureAll() {
      processes.forEach(function (state) { safely('process measurement', function () { measureProcess(state); updateProcess(state, 16, true); }); });
      parallaxes.forEach(function (state) { safely('parallax measurement', function () { measureParallax(state); }); });
      sliders.forEach(function (state) {
        if (state.instance && !state.instance.destroyed) {
          state.instance.params.speed = speed(state); state.instance.params.spaceBetween = gap(state) * rem();
          if (reduce.matches) state.instance.slideTo(state.instance.activeIndex, 0);
          var selected = state.index; state.instance.update(); select(state, selected, true);
        } else if (state.fallbackUpdate) state.fallbackUpdate();
      });
    }
    function initProcesses() {
      document.querySelectorAll('[data-ki-process]').forEach(function (root) {
        if (processes.has(root)) { processes.get(root).revealMedia(); return; }
        var items = Array.from(root.querySelectorAll('[data-ki-process-item]'));
        if (!items.length) return;
        var state = {root: root, items: items, enabled: false, focused: false};
        processes.set(root, state);
        state.media = new WeakSet();
        state.revealMedia = function () {
          var api = motion();
          if (!api || editing()) return;
          root.querySelectorAll('[data-ki-process-media]').forEach(function (media) {
            if (state.media.has(media)) return;
            state.media.add(media);
            api.observe(media, function () {
              if (reduce.matches) return;
              api.animate(media, [{clipPath:'inset(0rem 0rem 12% 0rem round .5rem)'},
                {clipPath:'inset(0rem round .5rem)'}], {duration:1100, delay:60});
              var image = media.querySelector('[data-ki-process-image]');
              if (image) api.animate(image, [{transform:'scale(1.1)'},{transform:'scale(1)'}], {duration:1350,delay:0});
            });
          });
        };
        state.revealMedia();
        root.addEventListener('focusin', function () { state.focused = true; measureProcess(state); });
        root.addEventListener('focusout', function () {
          requestAnimationFrame(function () { state.focused = root.contains(document.activeElement); measureProcess(state); updateProcess(state, 16, true); });
        });
        if ('ResizeObserver' in window) {
          state.observer = new ResizeObserver(function () { measureProcess(state); updateProcess(state, 16, true); });
          items.forEach(function (item) { state.observer.observe(item); });
        }
        measureProcess(state); updateProcess(state, 16, true);
      });
    }
    function refresh() {
      if (!booted) return;
      // CMS removals release observers, maps and owned Swiper instances.
      sliders.forEach(function (state, root) {
        if (root.isConnected) return;
        if (state.observer) state.observer.disconnect();
        if (state.fallbackCleanup) state.fallbackCleanup();
        if (state.controlsCleanup) state.controlsCleanup();
        if (state.instance && !state.instance.destroyed) state.instance.destroy(true, true);
        sliders.delete(root);
      });
      processes.forEach(function (state, root) {
        if (!root.isConnected) { if (state.observer) state.observer.disconnect(); processes.delete(root); }
      });
      parallaxes.forEach(function (state, root) {
        if (!root.isConnected || state.image.parentElement !== root || root.getAttribute('data-animation') !== 'parallax') {
          resetParallax(state); if (state.observer) state.observer.disconnect(); parallaxes.delete(root);
        }
      });
      safely('slider', initSliders); safely('process', initProcesses); safely('Key Figures',initFigures);
      safely('image parallax', initParallaxes);
    }
    function boot() {
      if (booted) return; booted = true; refresh();
      window.addEventListener('scroll', onScroll, {passive: true});
      window.addEventListener('resize', measureAll, {passive: true});
      window.addEventListener('pageshow', function () { refresh(); measureAll(); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) measureAll(); });
      reduce.addEventListener('change', measureAll); desktop.addEventListener('change', measureAll);
      document.querySelectorAll('script[src*="swiper"]').forEach(function (script) { script.addEventListener('load', refresh, {once: true}); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureAll);
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function (mutations) {
          var changed = mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes)).some(function (node) {
              return node.nodeType === 1 && (node.matches('[data-ki-slider],[data-ki-process],[data-ki-stat],[data-animation="parallax"]') || node.querySelector('[data-ki-slider],[data-ki-process],[data-ki-stat],[data-animation="parallax"]'));
            });
          });
          if (changed && !queued) { queued = true; requestAnimationFrame(function () { queued = false; refresh(); }); }
        });
        mo.observe(document.body, {childList: true, subtree: true});
      }
    }
    document.addEventListener('kitown:motion-ready', refresh);
    document.addEventListener('kitown:loading-complete', measureAll);
    document.addEventListener('kitown:refresh', function () { refresh(); measureAll(); });
    window.KitownHome = {version: VERSION, config: config, errors: errors, refresh: refresh,
      get sliderCount() { return sliders.size; }, get processCount() { return processes.size; },
      get parallaxCount() { return parallaxes.size; }};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
    else boot();
  })();
  