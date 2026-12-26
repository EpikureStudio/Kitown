/* Kitown — Home runtime, v1.5.9.
   Reuses the single Swiper bundle already loaded on Home. No autoplay or loop.
   Background parallax lives in script.js (OH Architecture scrub model).
   Editorial big/small images crossfade on click (BBF projects-style opacity).
   Portfolio arrows get a BBF-style exit-right / enter-left mark+copy wrap.
   Process photos stay static; their gallery is available only in the native enlarged viewer.
   Can load before or after script.js; all modules tolerate absent elements. */
   (function () {
    'use strict';
    var VERSION = '1.5.9';
    if (window.KitownHome && typeof window.KitownHome.refresh === 'function') {
      window.KitownHome.refresh(); return;
    }
    var config = Object.assign({sliderDuration: 650, sliderGap: 0.5,
      processScale: 0.94, processTilt: 5, processShade: 0.16, processSmoothness: 0.14,
      imageSwapDuration: 0.5}, window.KitownHomeConfig || {});
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var desktop = window.matchMedia('(min-width: 62rem)');
    var sliders = new Map(), processes = new Map(), figures = new WeakSet(), swaps = new WeakSet(), errors = [];
    var processGalleries = new Map(), processLightbox = null;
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
    // Webflow renders Collection List inside a .w-dyn-list wrapper. Swiper
    // requires the track as a direct child of its viewport, not a nested list.
    // Keep all CMS-rendered cards, their links and the editable source intact.
    function prepareTrack(root, track) {
      if (track.parentElement === root) return null;
      var shell = track.parentElement;
      if (!shell || shell.parentElement !== root) return null;
      var marker = document.createComment('Kitown CMS track');
      shell.insertBefore(marker, track);
      root.insertBefore(track, shell);
      shell.setAttribute('data-ki-slider-collection-shell', '');
      return function () {
        if (marker.parentNode) marker.replaceWith(track);
        shell.removeAttribute('data-ki-slider-collection-shell');
      };
    }
    // Webflow Slots can emit a wrapper. Keep editable sources in place in the
    // Designer and expose direct slides only while the published gallery runs.
    function prepareGallerySlots(track, slides) {
      var moves = [], shells = new Set();
      slides.forEach(function (slide) {
        if (slide.parentElement === track) return;
        var shell = slide.parentElement;
        while (shell && shell.parentElement !== track) shell = shell.parentElement;
        if (!shell) return;
        var marker = document.createComment('Kitown gallery slot photo');
        slide.parentNode.insertBefore(marker, slide);
        moves.push({slide: slide, marker: marker});
        shells.add(shell);
        track.appendChild(slide);
      });
      shells.forEach(function (shell) { shell.setAttribute('data-ki-gallery-slot-shell', ''); });
      return function () {
        moves.forEach(function (move) {
          if (!move.marker.parentNode) return;
          if (track.contains(move.slide)) move.marker.replaceWith(move.slide);
          else move.marker.remove();
        });
        shells.forEach(function (shell) { shell.removeAttribute('data-ki-gallery-slot-shell'); });
      };
    }
    function ensureBullets(state, count) {
      var pagination = state.pagination;
      if (!pagination) return;
      while (state.bullets.length < count) {
        var bullet = state.bullets[0] ?
          state.bullets[0].cloneNode(true) : document.createElement('div');
        if (!state.bullets.length) {
          bullet.className = 'pagination--item';
          bullet.setAttribute('data-ki-pagination-item', '');
          var dot = document.createElement('div');
          dot.className = 'pagination--dot';
          dot.setAttribute('data-ki-pagination-dot', '');
          dot.setAttribute('aria-hidden', 'true');
          bullet.appendChild(dot);
        }
        bullet.removeAttribute('id');
        bullet.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
        bullet.setAttribute('data-ki-pagination-generated', '');
        pagination.appendChild(bullet);
        state.bullets.push(bullet);
      }
      state.bullets.forEach(function (bullet, i) {
        bullet.setAttribute('role', 'button');
        bullet.setAttribute('data-ki-pagination-index', String(i));
      });
      pagination.hidden = count <= 1;
    }
    function paint(state, index, beginning, end, locked, currentSlide) {
      var count = state.positions.length;
      ensureBullets(state, count);
      index = Math.max(0, Math.min(count - 1, index || 0));
      state.index = index;
      state.currentSlide = Math.max(0,Math.min(state.slides.length - 1,currentSlide || 0));
      state.slides.forEach(function (slide, i) {
        var active = i === state.currentSlide;
        slide.setAttribute('data-ki-current', String(active));
        if (state.gallery) {
          slide.setAttribute('role', 'group');
          slide.setAttribute('aria-roledescription', 'slide');
          slide.setAttribute('aria-label', 'Photo ' + (i + 1) + ' of ' + state.slides.length);
          slide.setAttribute('aria-hidden', String(!active));
        }
      });
      if (state.controls) state.controls.hidden = count <= 1;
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
          bullet.setAttribute('aria-label', (state.gallery ? 'Show photo ' : 'Show residence position ') +
            (i + 1) + ' of ' + count + (title ? ' — ' + title.textContent.trim() : ''));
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
      if (state.gallery) return; // The existing Process media reveal owns the gallery entry.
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
    function enhanceArrow(button) {
      if (!button || button.querySelector('.portfolio--arrow-mark')) return;
      var mark = document.createElement('span');
      mark.className = 'portfolio--arrow-mark';
      while (button.firstChild) mark.appendChild(button.firstChild);
      var copy = document.createElement('span');
      copy.className = 'portfolio--arrow-copy';
      copy.setAttribute('aria-hidden', 'true');
      copy.textContent = mark.textContent;
      button.append(mark, copy);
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
    function destroyBrokenSwiper(root) {
      var existing = root && root.swiper;
      if (!existing) return null;
      if (existing.wrapperEl && existing.slides && existing.slides.length && !existing.destroyed) return existing;
      try { existing.destroy(true, true); } catch (_) {}
      try { delete root.swiper; } catch (_) { root.swiper = undefined; }
      return null;
    }
    function initSwiper(state) {
      if (state.instance && !state.instance.destroyed && state.instance.wrapperEl) return;
      if (typeof window.Swiper !== 'function' || state.track.parentElement !== state.root) { initFallback(state); return; }
      var selected = state.index;
      if (state.fallbackCleanup) { state.fallbackCleanup(); state.fallbackCleanup = null; }
      state.outer.removeAttribute('data-ki-slider-fallback');
      var existing = destroyBrokenSwiper(state.root);
      try {
        state.instance = existing || new window.Swiper(state.root, {
          slidesPerView: state.gallery ? 1 : 'auto', slidesPerGroup: 1, spaceBetween: gap(state) * rem(), speed: speed(state),
          loop: false, rewind: false, watchOverflow: true, centeredSlides: false, centeredSlidesBounds: false,
          // Move by one card and its gap, shortening only the final bounded move.
          keyboard: {enabled: false}, navigation: {enabled: false, addIcons: false},
          a11y: {enabled: true, containerMessage: state.gallery ? 'Photo gallery' : 'Property slides',
            prevSlideMessage: state.gallery ? 'Previous photo' : 'Previous residence',
            nextSlideMessage: state.gallery ? 'Next photo' : 'Next residence',
            slideLabelMessage: state.gallery ? 'Photo {{index}} of {{slidesLength}}' : 'Residence {{index}} of {{slidesLength}}'}
        });
      } catch (error) {
        destroyBrokenSwiper(state.root); state.instance = null;
        initFallback(state);
        return;
      }
      if (!state.instance || !state.instance.wrapperEl) {
        destroyBrokenSwiper(state.root); state.instance = null; initFallback(state); return;
      }
      if (state.instance.navigation && state.instance.navigation.destroy) state.instance.navigation.destroy();
      if (state.instance.keyboard && state.instance.keyboard.disable) state.instance.keyboard.disable();
      if (state.instance.params.loop && state.instance.loopDestroy) state.instance.loopDestroy();
      var layout = {slidesPerView:state.gallery ? 1 : 'auto',slidesPerGroup:1,slidesPerGroupSkip:0,slidesPerGroupAuto:false,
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
      select(state, Math.min(selected,state.positions.length - 1), true);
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
        // Swiper's final bounded snap can be between slide starts. Explicitly
        // select the last slide there so the final dot always reaches the end.
        var target = index === state.positions.length - 1 && index > 0 ?
          state.slides.length - 1 : nearest(state.slidePositions, state.positions[index]);
        state.instance.slideTo(target, instant ? 0 : speed(state)); moved(state); return;
      }
      state.root.scrollTo({left:state.positions[index],behavior:reduce.matches || instant ? 'auto' : 'smooth'});
      if (state.fallbackUpdate) state.fallbackUpdate();
    }
    function destroySlider(state) {
      if (state.observer) state.observer.disconnect();
      if (state.fallbackCleanup) state.fallbackCleanup();
      if (state.controlsCleanup) state.controlsCleanup();
      if (state.instance && !state.instance.destroyed) state.instance.destroy(true, true);
      state.bullets.filter(function (bullet) { return bullet.hasAttribute('data-ki-pagination-generated'); })
        .forEach(function (bullet) { bullet.remove(); });
      if (state.restoreSlots) state.restoreSlots();
      if (state.restoreTrack && state.track.isConnected && state.outer.contains(state.track)) state.restoreTrack();
      state.outer.removeAttribute('data-ki-slider-fallback');
      state.outer.style.removeProperty('--ki-slider-gap');
    }
    function initSliders() {
      document.querySelectorAll('[data-ki-slider]').forEach(function (outer) {
        if (outer.closest('[data-ki-motion="off"]') || editing()) return;
        var root = outer.querySelector('[data-ki-swiper]');
        var track = root && root.querySelector('[data-ki-slider-track]');
        var gallery = outer.getAttribute('data-ki-slider-kind') === 'gallery';
        var slides = track ? Array.from(gallery ? track.querySelectorAll('[data-ki-slide]') : track.children)
          .filter(function (item) { return item.matches('[data-ki-slide]') && item.closest('[data-ki-slider-track]') === track; }) : [];
        var known = sliders.get(outer);
        if (known && (root !== known.root || track !== known.track ||
            slides.length !== known.slides.length || slides.some(function (slide, i) { return slide !== known.slides[i]; }))) {
          destroySlider(known); sliders.delete(outer); known = null;
        }
        outer.toggleAttribute('data-ki-slider-empty', !slides.length);
        if (!root || !track || !slides.length) return;
        if (known) { initSwiper(known); if (known.fallbackUpdate) known.fallbackUpdate(); else moved(known); return; }
        var restoreTrack = prepareTrack(root, track);
        var restoreSlots = gallery ? prepareGallerySlots(track, slides) : null;
        // If a future layout nests the CMS list more deeply, do not initialize
        // Swiper against an invalid structure: native overflow remains usable.
        var state = {outer: outer, root: root, track: track, slides: slides, restoreTrack: restoreTrack,
          gallery: gallery, restoreSlots: restoreSlots, controls: outer.querySelector('[data-ki-slider-controls]'),
          prev: outer.querySelector('[data-portfolio-prev]'), next: outer.querySelector('[data-portfolio-next]'),
          pagination: outer.querySelector('[data-ki-pagination]'),
          bullets: Array.from(outer.querySelectorAll('[data-ki-pagination-item]')), revealed: new WeakSet(), index: 0,
          currentSlide:0,positions:[0],slidePositions:[0]};
        sliders.set(outer, state);
        function prev() { select(state, state.index - 1); }
        function next() { select(state, state.index + 1); }
        function paginationItem(event) {
          var target = event.target;
          var bullet = target && target.closest ? target.closest('[data-ki-pagination-item]') : null;
          return bullet && state.pagination && state.pagination.contains(bullet) && !bullet.hidden ? bullet : null;
        }
        function activate(event) {
          var bullet = paginationItem(event);
          if (!bullet) return;
          event.preventDefault(); select(state, Number(bullet.getAttribute('data-ki-pagination-index')));
        }
        function keydown(event) {
          var bullet = paginationItem(event);
          if (bullet && (event.key === 'Enter' || event.key === ' ')) { activate(event); return; }
          // Do not hijack a project link, its keyboard activation or a form.
          if (event.target.closest('a,input,textarea,select,[contenteditable="true"]')) return;
          var index = event.key === 'ArrowRight' ? state.index + 1 : event.key === 'ArrowLeft' ? state.index - 1 :
            event.key === 'Home' ? 0 : event.key === 'End' ? state.positions.length - 1 : null;
          if (index === null) return;
          event.preventDefault(); select(state, index);
          if (bullet && state.bullets[state.index] && !state.bullets[state.index].hidden)
            state.bullets[state.index].focus();
        }
        if (state.prev) state.prev.addEventListener('click', prev);
        if (state.next) state.next.addEventListener('click', next);
        enhanceArrow(state.prev);
        enhanceArrow(state.next);
        if (state.pagination) state.pagination.addEventListener('click', activate);
        outer.addEventListener('keydown', keydown);
        state.controlsCleanup = function () {
          if (state.prev) state.prev.removeEventListener('click', prev);
          if (state.next) state.next.removeEventListener('click', next);
          if (state.pagination) state.pagination.removeEventListener('click', activate);
          outer.removeEventListener('keydown', keydown);
        };
        initSwiper(state);
        if ('IntersectionObserver' in window) {
          state.observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) { if (entry.isIntersecting) animateSlide(state, slides.indexOf(entry.target)); });
          }, {threshold: 0.15});
          slides.forEach(function (slide) { state.observer.observe(slide); });
        }
      });
    }
    function createProcessPhotoViewer(dialog) {
      var image = dialog.querySelector('[data-ki-process-lightbox-image]');
      var prev = dialog.querySelector('[data-ki-process-lightbox-prev]');
      var next = dialog.querySelector('[data-ki-process-lightbox-next]');
      var close = dialog.querySelector('[data-ki-process-lightbox-close]');
      var status = dialog.querySelector('[data-ki-process-lightbox-status]');
      var controls = dialog.querySelector('[data-ki-process-lightbox-controls]');
      if (!image || !prev || !next || !close || !status) return null;
      if (!dialog.id) dialog.id = 'process-gallery-viewer';
      var viewer = {dialog: dialog, opened: false, source: null, photos: [], index: 0, trigger: null};
      var request = 0, savedScroll = [], pointer = null, scrollPosition = null;
      function setDisabled(button, disabled) {
        button.disabled = disabled;
        button.setAttribute('aria-disabled', String(disabled));
        button.classList.toggle('is--disabled', disabled);
      }
      function paint() {
        var active = document.activeElement;
        setDisabled(prev, viewer.index <= 0);
        setDisabled(next, viewer.index >= viewer.photos.length - 1);
        if (controls) controls.hidden = viewer.photos.length <= 1;
        status.textContent = (viewer.index + 1) + ' / ' + viewer.photos.length;
        if (viewer.opened && active === prev && prev.disabled) (next.disabled ? close : next).focus({preventScroll: true});
        else if (viewer.opened && active === next && next.disabled) (prev.disabled ? close : prev).focus({preventScroll: true});
      }
      function copyPhoto(source, target) {
        ['src', 'srcset', 'alt'].forEach(function (name) {
          var value = source.getAttribute(name);
          if (value === null) target.removeAttribute(name); else target.setAttribute(name, value);
        });
        target.setAttribute('sizes', '100vw');
        target.setAttribute('loading', 'eager');
        target.setAttribute('decoding', 'async');
        target.setAttribute('draggable', 'false');
      }
      function show(index, immediate) {
        if (!viewer.opened || !viewer.photos.length) return;
        viewer.index = Math.max(0, Math.min(viewer.photos.length - 1, index));
        var photo = viewer.photos[viewer.index], token = ++request;
        paint();
        if (immediate) {
          image.removeAttribute('srcset');
          image.src = photo.currentSrc || photo.src;
          image.alt = photo.alt || '';
        }
        dialog.setAttribute('aria-busy', 'true');
        var preload = new Image();
        function commit() {
          if (!viewer.opened || token !== request) return;
          copyPhoto(photo, image);
          dialog.removeAttribute('aria-busy');
          paint();
        }
        preload.onload = function () {
          if (preload.decode) preload.decode().catch(function () {}).then(commit);
          else commit();
        };
        preload.onerror = function () {
          if (!viewer.opened || token !== request) return;
          dialog.removeAttribute('aria-busy');
          status.textContent = 'This photograph is unavailable.';
        };
        copyPhoto(photo, preload);
      }
      function lockScroll() {
        scrollPosition = {x: window.scrollX, y: window.scrollY};
        savedScroll = [
          [document.documentElement.style, 'overflow'],
          [document.documentElement.style, 'scrollbar-gutter'],
          [document.body.style, 'overflow']
        ].map(function (pair) {
          return {style: pair[0], key: pair[1], value: pair[0].getPropertyValue(pair[1]), priority: pair[0].getPropertyPriority(pair[1])};
        });
        if (window.innerWidth > document.documentElement.clientWidth) document.documentElement.style.setProperty('scrollbar-gutter', 'stable');
        document.documentElement.style.setProperty('overflow', 'hidden');
        document.body.style.setProperty('overflow', 'hidden');
      }
      function unlockScroll() {
        savedScroll.forEach(function (saved) {
          if (saved.value) saved.style.setProperty(saved.key, saved.value, saved.priority);
          else saved.style.removeProperty(saved.key);
        });
        savedScroll = [];
        if (scrollPosition) {
          var position = scrollPosition, token = request;
          window.scrollTo({left: position.x, top: position.y, behavior: 'instant'});
          requestAnimationFrame(function () {
            if (!viewer.opened && token === request) window.scrollTo({left: position.x, top: position.y, behavior: 'instant'});
          });
          scrollPosition = null;
        }
      }
      viewer.open = function (source, trigger) {
        if (viewer.opened) return;
        var photos = Array.from(source.querySelectorAll('img')).filter(function (photo) {
          return !!(photo.getAttribute('src') || photo.getAttribute('srcset'));
        });
        if (!photos.length) return;
        viewer.photos = photos; viewer.source = source; viewer.trigger = trigger;
        viewer.opened = true;
        trigger.setAttribute('aria-expanded', 'true');
        dialog.setAttribute('aria-label', (source.getAttribute('aria-label') || 'Process') + ' — Photo gallery');
        show(0, true);
        lockScroll();
        try {
          if (typeof dialog.showModal === 'function') dialog.showModal();
          else { dialog.setAttribute('open', ''); dialog.setAttribute('aria-modal', 'true'); }
        } catch (error) { viewer.close(); throw error; }
        close.focus({preventScroll: true});
      };
      viewer.close = function () {
        if (!viewer.opened) return;
        viewer.opened = false; ++request; pointer = null;
        var trigger = viewer.trigger;
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else dialog.removeAttribute('open');
        dialog.removeAttribute('aria-busy');
        unlockScroll();
        viewer.source = null; viewer.photos = []; viewer.trigger = null;
        if (trigger) {
          trigger.setAttribute('aria-expanded', 'false');
          if (trigger.isConnected) trigger.focus({preventScroll: true});
        }
      };
      function previous() { show(viewer.index - 1, false); }
      function following() { show(viewer.index + 1, false); }
      function cancel(event) { event.preventDefault(); viewer.close(); }
      function outside(event) {
        if (event.target === dialog || event.target.matches('[data-ki-process-lightbox-inner]')) viewer.close();
      }
      function onClose() { if (!dialog.open) viewer.close(); }
      function keydown(event) {
        if (!viewer.opened || event.defaultPrevented) return;
        if (event.key === 'Escape') { event.preventDefault(); viewer.close(); return; }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          show(event.key === 'Home' ? 0 : event.key === 'End' ? viewer.photos.length - 1 :
            viewer.index + (event.key === 'ArrowRight' ? 1 : -1), false);
          return;
        }
        if (event.key !== 'Tab') return;
        var focusable = Array.from(dialog.querySelectorAll('button:not(:disabled),a[href],[tabindex="0"]'))
          .filter(function (el) { return el.getClientRects().length > 0; });
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      function pointerdown(event) {
        if (!viewer.opened || (event.pointerType === 'mouse' && event.button !== 0)) return;
        pointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
        try { image.setPointerCapture(event.pointerId); } catch (_) {}
      }
      function pointerup(event) {
        if (!pointer || pointer.id !== event.pointerId) return;
        var dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
        pointer = null;
        if (Math.abs(dx) >= rem() * 3 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          event.preventDefault(); show(viewer.index + (dx < 0 ? 1 : -1), false);
        }
      }
      function pointercancel() { pointer = null; }
      prev.addEventListener('click', previous); next.addEventListener('click', following);
      close.addEventListener('click', viewer.close);
      dialog.addEventListener('cancel', cancel); dialog.addEventListener('close', onClose);
      dialog.addEventListener('click', outside); dialog.addEventListener('keydown', keydown);
      image.addEventListener('pointerdown', pointerdown); image.addEventListener('pointerup', pointerup);
      image.addEventListener('pointercancel', pointercancel);
      enhanceArrow(prev); enhanceArrow(next);
      image.setAttribute('draggable', 'false');
      viewer.destroy = function () {
        viewer.close();
        prev.removeEventListener('click', previous); next.removeEventListener('click', following);
        close.removeEventListener('click', viewer.close);
        dialog.removeEventListener('cancel', cancel); dialog.removeEventListener('close', onClose);
        dialog.removeEventListener('click', outside); dialog.removeEventListener('keydown', keydown);
        image.removeEventListener('pointerdown', pointerdown); image.removeEventListener('pointerup', pointerup);
        image.removeEventListener('pointercancel', pointercancel);
      };
      return viewer;
    }
    function initProcessGalleries() {
      if (editing()) return;
      var dialog = document.querySelector('[data-ki-process-lightbox]');
      if (processLightbox && processLightbox.dialog !== dialog) { processLightbox.destroy(); processLightbox = null; }
      if (!processLightbox && dialog) processLightbox = createProcessPhotoViewer(dialog);
      processGalleries.forEach(function (state, source) {
        if (source.isConnected) return;
        if (processLightbox && processLightbox.source === source) processLightbox.close();
        state.trigger.removeEventListener('click', state.open);
        processGalleries.delete(source);
      });
      document.querySelectorAll('[data-ki-process-gallery]').forEach(function (source) {
        var trigger = source.querySelector('[data-ki-gallery-open]');
        if (!trigger || processGalleries.has(source)) return;
        if (processLightbox) trigger.setAttribute('aria-controls', processLightbox.dialog.id);
        var open = function () { safely('Process photo viewer', function () { if (processLightbox) processLightbox.open(source, trigger); }); };
        trigger.addEventListener('click', open);
        processGalleries.set(source, {trigger: trigger, open: open});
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
    function copyImageAttrs(from, to) {
      ['src', 'srcset', 'sizes', 'alt'].forEach(function (name) {
        if (from.hasAttribute(name)) to.setAttribute(name, from.getAttribute(name));
        else to.removeAttribute(name);
      });
    }
    function fadeLayer(host, source) {
      var layer = source.cloneNode(true);
      layer.removeAttribute('data-animation');
      layer.removeAttribute('id');
      layer.setAttribute('aria-hidden', 'true');
      layer.classList.add('editorial--fade-layer');
      Object.assign(layer.style, {
        position: 'absolute', inset: '0', width: '100%', height: '100%',
        margin: '0', objectFit: 'cover', opacity: '0', pointerEvents: 'none',
        borderRadius: 'inherit', zIndex: '1'
      });
      host.appendChild(layer);
      return layer;
    }
    function initImageSwaps() {
      document.querySelectorAll('[data-ki-image-swap], .image-wrapper.is--editorial').forEach(function (root) {
        if (swaps.has(root) || editing() || root.closest('[data-ki-motion="off"]')) return;
        var main = Array.from(root.children).find(function (child) { return child.tagName === 'IMG'; });
        var detail = root.querySelector('.editorial--detail');
        var thumb = detail && detail.querySelector('img');
        if (!main || !detail || !thumb) return;
        swaps.add(root);
        root.setAttribute('data-ki-image-swap', '');
        detail.setAttribute('role', 'button');
        detail.setAttribute('tabindex', '0');
        if (!detail.getAttribute('aria-label')) detail.setAttribute('aria-label', 'Swap featured image');
        var busy = false;
        function swapSources() {
          var buffer = document.createElement('img');
          copyImageAttrs(main, buffer);
          copyImageAttrs(thumb, main);
          copyImageAttrs(buffer, thumb);
        }
        function finishSwap() {
          busy = false;
          root.removeAttribute('data-ki-image-swap-busy');
          if (motion() && typeof motion().refresh === 'function') motion().refresh(root);
        }
        function runSwap() {
          if (busy) return;
          busy = true;
          root.setAttribute('data-ki-image-swap-busy', 'true');
          if (reduce.matches) {
            swapSources();
            finishSwap();
            return;
          }
          var duration = Math.max(0.25, Math.min(1.2, Number(config.imageSwapDuration) || 0.5)) * 1000;
          var ease = 'cubic-bezier(0.16, 1, 0.3, 1)';
          var nextMain = fadeLayer(root, thumb);
          var nextThumb = fadeLayer(detail, main);
          var pending = 2;
          function done() {
            pending -= 1;
            if (pending > 0) return;
            swapSources();
            nextMain.remove();
            nextThumb.remove();
            finishSwap();
          }
          var animMain = nextMain.animate(
            [{opacity: 0}, {opacity: 1}],
            {duration: duration, easing: ease, fill: 'forwards'}
          );
          var animThumb = nextThumb.animate(
            [{opacity: 0}, {opacity: 1}],
            {duration: duration, easing: ease, fill: 'forwards'}
          );
          animMain.onfinish = done;
          animThumb.onfinish = done;
          animMain.oncancel = done;
          animThumb.oncancel = done;
        }
        detail.addEventListener('click', function (event) {
          event.preventDefault();
          runSwap();
        });
        detail.addEventListener('keydown', function (event) {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          runSwap();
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
    var lastFrame = 0;
    function scrollFrame(time) {
      pendingScroll = 0;
      var elapsed = lastFrame ? Math.min(64, time - lastFrame) : 16;
      lastFrame = time;
      var busy = false;
      processes.forEach(function (state) { if (updateProcess(state, elapsed, false)) busy = true; });
      if (busy) pendingScroll = requestAnimationFrame(scrollFrame); else lastFrame = 0;
    }
    function onScroll() { if (!pendingScroll) pendingScroll = requestAnimationFrame(scrollFrame); }
    function measureAll() {
      processes.forEach(function (state) { safely('process measurement', function () { measureProcess(state); updateProcess(state, 16, true); }); });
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
        function isReadingOutsideGallery() {
          var active = document.activeElement;
          return !!(active && root.contains(active) && !active.closest('[data-ki-slider-kind="gallery"],[data-ki-process-gallery]'));
        }
        function updateFocus() {
          var focused = isReadingOutsideGallery();
          if (focused === state.focused) return;
          state.focused = focused;
          measureProcess(state); updateProcess(state, 16, true);
        }
        root.addEventListener('focusin', updateFocus);
        root.addEventListener('focusout', function () {
          requestAnimationFrame(updateFocus);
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
        destroySlider(state);
        sliders.delete(root);
      });
      processes.forEach(function (state, root) {
        if (!root.isConnected) { if (state.observer) state.observer.disconnect(); processes.delete(root); }
      });
      safely('Process photo galleries', initProcessGalleries);
      safely('slider', initSliders); safely('process', initProcesses); safely('Key Figures',initFigures);
      safely('image swap', initImageSwaps);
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
              return node.nodeType === 1 && (node.matches('[data-ki-slider],[data-ki-slide],[data-ki-slider-track],[data-ki-process],[data-ki-stat],[data-ki-image-swap],[data-ki-process-gallery],[data-ki-process-lightbox],.image-wrapper.is--editorial') || node.querySelector('[data-ki-slider],[data-ki-slide],[data-ki-slider-track],[data-ki-process],[data-ki-stat],[data-ki-image-swap],[data-ki-process-gallery],[data-ki-process-lightbox],.image-wrapper.is--editorial'));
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
      get sliderCount() { return sliders.size; },
      get galleryCount() { return processGalleries.size; },
      get lightboxOpen() { return !!(processLightbox && processLightbox.opened); },
      get processCount() { return processes.size; }};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
    else boot();
  })();
  
  
