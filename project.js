/* Kitown — Portfolio template, v1.3.0.
   Depends on the already-used Swiper bundle; never loads GSAP or another runtime.
   Native CMS fields and shared data-animation hooks remain editable in Webflow. */
   (function () {
    'use strict';
    if (window.KitownProject && typeof window.KitownProject.refresh === 'function') {
      window.KitownProject.refresh(); return;
    }
    var config = Object.assign({ sliderDuration: 650, mapZoom: 15, mapLanguage: 'en' }, window.KitownProjectConfig || {});
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var roots = new Map(), cleanups = [], errors = [], booted = false;
    function safe(name, fn) {
      try { return fn(); } catch (error) {
        errors.push({ feature: name, message: String(error && error.message || error) });
        if (config.debug && window.console) console.warn('Kitown project — ' + name, error);
      }
    }
    function on(target, type, fn, options, bucket) {
      target.addEventListener(type, fn, options);
      (bucket || cleanups).push(function () { target.removeEventListener(type, fn, options); });
    }
    function text(el) { return el && !el.classList.contains('w-dyn-bind-empty') ? el.textContent.trim() : ''; }
    function image(el) {
      if (!el || el.classList.contains('w-dyn-bind-empty') || el.closest('.w-condition-invisible')) return false;
      var src = el.getAttribute('src') || el.currentSrc || '';
      return !!src && !/placeholder|image-placeholder|data:image\/svg/i.test(src);
    }
    function show(el, value) { if (el) el.hidden = !value; }
    function disabled(el, value) {
      if (!el) return;
      el.setAttribute('aria-disabled', String(value));
      el.classList.toggle('is--disabled', value);
      if (el.tagName === 'BUTTON') el.disabled = value;
    }
    function button(el, fn, bucket) {
      if (!el) return;
      if (el.tagName !== 'BUTTON') { el.setAttribute('role', 'button'); el.tabIndex = 0; }
      on(el, 'click', function (event) {
        event.preventDefault();
        if (el.getAttribute('aria-disabled') !== 'true') fn(event);
      }, false, bucket);
      if (el.tagName !== 'BUTTON') on(el, 'keydown', function (event) {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          if (el.getAttribute('aria-disabled') !== 'true') fn(event);
        }
      }, false, bucket);
    }
    // Shared Home control classes; keep CMS-specific hooks isolated.
    function enhanceArrow(el) {
      if (!el || el.querySelector('.portfolio--arrow-mark')) return;
      var mark = document.createElement('span'), copy = document.createElement('span');
      mark.className = 'portfolio--arrow-mark'; copy.className = 'portfolio--arrow-copy';
      while (el.firstChild) mark.appendChild(el.firstChild);
      copy.textContent = mark.textContent; copy.setAttribute('aria-hidden', 'true');
      el.append(mark, copy);
    }
    function paintDot(dot, selected, label) {
      dot.classList.toggle('is--active', selected);
      dot.setAttribute('aria-current', String(selected));
      dot.setAttribute('aria-label', label);
      var mark = dot.querySelector('.pagination--dot, .project--pagination-dot');
      if (mark) mark.classList.toggle('is--active', selected);
    }
    function optionalContent(root) {
      var address = text(root.querySelector('#project-map-address'));
      root.querySelectorAll('.project--hero-copy > .text-style-large,.project--hero-copy > .body--15,#project-location').forEach(function (label) {
        if (!text(label) && address) { label.classList.remove('w-dyn-bind-empty'); label.textContent = address; }
      });
      root.querySelectorAll('.project--secondary-metric').forEach(function (card) { show(card, !!text(card.querySelector('.text-style-large, .body--15, .project--field-value'))); });
      var intro = root.querySelector('.section.is--project-intro');
      if (intro) {
        show(intro.querySelector('#project-intro'), !!text(intro.querySelector('#project-intro')));
        show(intro, !!text(intro.querySelector('#project-intro')) || !!intro.querySelector('.project--secondary-metric:not([hidden])'));
      }
      var feature = root.querySelector('.section.is--project-feature');
      if (feature) show(feature, image(feature.querySelector('img')));
      var metrics = root.querySelector('.section.is--project-metrics');
      if (metrics) {
        var cards = Array.from(metrics.querySelectorAll('.project--metric'));
        cards.forEach(function (card) { show(card, !!text(card.querySelector('[id^="metric-"], .project--metric-value'))); });
        var count = cards.filter(function (card) { return !card.hidden; }).length;
        show(metrics, count > 0);
        var row = metrics.querySelector('.project--metrics-row');
        if (row) row.classList.toggle('is--single', count === 1);
      }
      var galleryIntro = root.querySelector('.section.is--project-gallery-intro');
      if (galleryIntro) show(galleryIntro, !!text(galleryIntro.querySelector('#gallery-intro')));
      var timeline = root.querySelector('.section.is--project-timeline');
      if (timeline) {
        timeline.querySelectorAll('.project--timeline-item').forEach(function (row) {
          show(row, !!text(row.querySelector('[id^="timeline-copy-"]')) || !!text(row.querySelector('[id^="timeline-year-"]')));
        });
        show(timeline, !!timeline.querySelector('.project--timeline-item:not([hidden])'));
      }
      var hero = root.querySelector('[data-project-hero]');
      if (hero) show(hero, image(hero));
    }
    function initSlider(root, state) {
      var region = root.querySelector('[data-project-slider]');
      if (!region) return;
      var container = region.querySelector('[data-project-swiper]');
      if (!container) return;
      var all = Array.from(container.querySelectorAll('[data-project-slide]'));
      var originalDots = Array.from(region.querySelectorAll('[data-project-page]'));
      var removed = [], generatedDots = [];
      var pagination = region.querySelector('.pagination--wrapper, .project--pagination');
      if (pagination && originalDots.length) {
        while (originalDots.length < all.length) {
          var dot = originalDots[0].cloneNode(true);
          dot.removeAttribute('id');
          dot.setAttribute('data-project-page', String(originalDots.length));
          pagination.appendChild(dot); originalDots.push(dot); generatedDots.push(dot);
        }
      }
      originalDots.slice(all.length).forEach(function (dot) { show(dot, false); });
      state.destroyers.push(function () { generatedDots.forEach(function (dot) { dot.remove(); }); });
      var slides = all.filter(function (slide, i) {
        var valid = image(slide.querySelector('img'));
        show(slide, valid); show(originalDots[i], valid);
        if (!valid) {
          var marker = document.createComment('CMS photo not set');
          slide.parentNode.insertBefore(marker, slide); slide.remove();
          removed.push({ slide: slide, marker: marker });
        }
        return valid;
      });
      state.destroyers.push(function () { removed.forEach(function (entry) { if (entry.marker.parentNode) entry.marker.replaceWith(entry.slide); }); });
      var dots = originalDots.filter(function (dot) { return !dot.hidden; });
      var prev = region.querySelector('[data-project-prev]'), next = region.querySelector('[data-project-next]');
      var status = region.querySelector('[data-project-slider-status]'), slider = null, active = 0;
      var before = region.closest('.section.is--project-before');
      var copy = before && before.querySelector('.project--before-copy');
      var hasCopy = copy && (!!text(copy.querySelector('#project-before-title')) || !!text(copy.querySelector('#before-copy')));
      show(region, slides.length > 0); show(copy, !!hasCopy);
      if (before) {
        show(before, slides.length > 0 || !!hasCopy);
        var split = before.querySelector('.project--split');
        if (split) { split.classList.toggle('is--copy-only', !slides.length); split.classList.toggle('is--image-only', !hasCopy); }
      }
      function index() { return slider && !slider.destroyed ? slider.activeIndex : active; }
      function paint() {
        active = Math.max(0, Math.min(index(), Math.max(0, slides.length - 1)));
        disabled(prev, active === 0); disabled(next, active >= slides.length - 1);
        dots.forEach(function (dot, i) {
          paintDot(dot, i === active, 'Show photo ' + (i + 1) + ' of ' + slides.length);
        });
        slides.forEach(function (slide, i) { slide.setAttribute('role', 'group'); slide.setAttribute('aria-roledescription', 'slide'); slide.setAttribute('aria-label', (i + 1) + ' of ' + slides.length); });
        if (status) status.textContent = slides.length ? 'Photo ' + (active + 1) + ' of ' + slides.length : '';
      }
      function go(i) {
        if (!slides.length) return;
        i = Math.max(0, Math.min(i, slides.length - 1));
        if (slider && !slider.destroyed) slider.slideTo(i, reduced.matches ? 0 : config.sliderDuration);
        else { active = i; slides.forEach(function (slide, j) { show(slide, i === j); }); }
        paint();
      }
      if (slides.length > 1) {
        if (container.swiper && !container.swiper.destroyed) slider = container.swiper;
        else if (typeof window.Swiper === 'function') {
          slider = new window.Swiper(container, {
            slidesPerView: 1, slidesPerGroup: 1, spaceBetween: 0, loop: false, rewind: false,
            speed: reduced.matches ? 0 : config.sliderDuration, watchOverflow: true,
            allowTouchMove: true, grabCursor: true, resizeObserver: true,
            a11y: { enabled: true }, keyboard: { enabled: false },
            on: { slideChange: paint, resize: paint }
          });
          state.destroyers.push(function () { if (slider && !slider.destroyed) slider.destroy(true, true); });
        }
      }
      // No Swiper: the controls still navigate through every valid CMS photo.
      if (!slider && slides.length > 1) slides.forEach(function (slide, i) { show(slide, i === 0); });
      if (slider) { slider.on('slideChange', paint); state.destroyers.push(function () { if (!slider.destroyed) slider.off('slideChange', paint); }); }
      enhanceArrow(prev); enhanceArrow(next);
      button(prev, function () { go(index() - 1); }, state.cleanups);
      button(next, function () { go(index() + 1); }, state.cleanups);
      dots.forEach(function (dot, i) {
        button(dot, function () { go(i); }, state.cleanups);
        on(dot, 'keydown', function (event) {
          var target = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? dots.length - 1 : null;
          if (target === null) return;
          event.preventDefault(); target = Math.max(0, Math.min(target, dots.length - 1));
          go(target); dots[target].focus();
        }, false, state.cleanups);
      });
      state.slider = slider;
      paint();
    }
    function initGallery(root, state) {
      var section = root.querySelector('.section.is--project-gallery');
      if (!section) return;
      // CMS photographs follow a repeating tall / short / wide rhythm.
      var pattern = ['is--tall', 'is--short', 'is--wide', 'is--short', 'is--tall'];
      section.querySelectorAll('[data-project-gallery-list]').forEach(function (list) {
        list.querySelectorAll('[data-project-open]').forEach(function (card, i) {
          card.classList.remove('is--tall', 'is--short', 'is--wide');
          card.classList.add(pattern[i % pattern.length]);
          card.setAttribute('data-project-open', String(i + 1));
          card.setAttribute('aria-label', 'Enlarge residence photograph ' + (i + 1));
        });
      });
      var cards = Array.from(section.querySelectorAll('[data-project-open]')).filter(function (card) {
        var valid = image(card.querySelector('img')); show(card.closest('.w-dyn-item') || card, valid); return valid;
      });
      show(section, cards.length > 0);
      var grid = section.querySelector('.project--gallery-grid');
      if (grid) grid.classList.toggle('is--single', cards.length === 1);
      var dialog = root.querySelector('[data-project-lightbox]');
      if (!dialog || !cards.length || typeof dialog.showModal !== 'function') return;
      var target = dialog.querySelector('[data-project-lightbox-image]');
      var close = dialog.querySelector('[data-project-close]');
      var prev = dialog.querySelector('[data-project-lightbox-prev]'), next = dialog.querySelector('[data-project-lightbox-next]');
      var status = dialog.querySelector('[data-project-lightbox-status]');
      if (!target || !close) return;
      var active = 0, trigger = null, oldOverflow = null, backdropPointer = false;
      enhanceArrow(prev); enhanceArrow(next);
      var pagination = dialog.querySelector('[data-project-lightbox-pagination]');
      var template = pagination && pagination.querySelector('.pagination--item');
      var dots = !template ? [] : cards.map(function (_, i) {
        var dot = i ? template.cloneNode(true) : template;
        if (i) { dot.removeAttribute('id'); pagination.appendChild(dot); }
        button(dot, function () { paint(i); }, state.cleanups);
        return dot;
      });
      dots.forEach(function (dot, index) { paintDot(dot, index === 0, 'Show gallery photo ' + (index + 1) + ' of ' + cards.length); });
      state.destroyers.push(function () { dots.slice(1).forEach(function (dot) { dot.remove(); }); });
      function paint(i) {
        active = Math.max(0, Math.min(i, cards.length - 1));
        var source = cards[active].querySelector('img');
        target.src = source.currentSrc || source.getAttribute('src'); target.alt = source.alt || 'Residence photograph ' + (active + 1);
        target.removeAttribute('srcset'); target.loading = 'eager';
        disabled(prev, active === 0); disabled(next, active === cards.length - 1);
        dots.forEach(function (dot, index) { paintDot(dot, index === active, 'Show gallery photo ' + (index + 1) + ' of ' + cards.length); });
        if (status) status.textContent = (active + 1) + ' / ' + cards.length;
      }
      function restore() {
        if (oldOverflow !== null) { document.body.style.overflow = oldOverflow; oldOverflow = null; }
        if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
        target.removeAttribute('src'); trigger = null;
      }
      function hide() { if (dialog.open) dialog.close(); }
      cards.forEach(function (card, i) {
        button(card, function () {
          trigger = card; paint(i);
          if (!dialog.open) { oldOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; dialog.showModal(); }
          close.focus({ preventScroll: true });
        }, state.cleanups);
      });
      button(close, hide, state.cleanups);
      button(prev, function () { paint(active - 1); }, state.cleanups);
      button(next, function () { paint(active + 1); }, state.cleanups);
      on(dialog, 'close', restore, false, state.cleanups);
      on(dialog, 'keydown', function (event) {
        if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) { event.preventDefault(); paint(event.key === 'Home' ? 0 : event.key === 'End' ? cards.length - 1 : active + (event.key === 'ArrowRight' ? 1 : -1)); if (pagination && pagination.contains(document.activeElement)) dots[active].focus(); }
      }, false, state.cleanups);
      on(dialog, 'pointerdown', function (event) { backdropPointer = event.target === dialog || event.target.classList.contains('project--lightbox-inner'); }, false, state.cleanups);
      on(dialog, 'click', function (event) {
        if (backdropPointer && (event.target === dialog || event.target.classList.contains('project--lightbox-inner'))) hide();
        backdropPointer = false;
      }, false, state.cleanups);
      state.destroyers.push(function () { hide(); restore(); });
    }
    function initMap(root) {
      var section = root.querySelector('.section.is--project-map');
      if (!section) return;
      var address = text(section.querySelector('#project-map-address')) || text(root.querySelector('#project-location'));
      var embed = section.querySelector('.project--map-embed'), link = section.querySelector('.project--map-link');
      show(section, !!address && !!embed);
      if (!address || !embed) return;
      var caption = section.querySelector('#project-map-address');
      if (caption && !text(caption)) { caption.classList.remove('w-dyn-bind-empty'); caption.textContent = address; }
      var url = new URL('https://www.google.com/maps');
      url.searchParams.set('q', address); url.searchParams.set('z', String(config.mapZoom));
      url.searchParams.set('hl', config.mapLanguage); url.searchParams.set('output', 'embed');
      var frame = embed.querySelector('iframe');
      if (!frame) { frame = document.createElement('iframe'); frame.loading = 'lazy'; frame.referrerPolicy = 'strict-origin-when-cross-origin'; embed.appendChild(frame); }
      frame.title = 'Map — ' + address;
      if (frame.getAttribute('src') !== url.href) frame.src = url.href;
      frame.setAttribute('allowfullscreen', '');
      if (link) { var directions = new URL('https://www.google.com/maps/search/'); directions.searchParams.set('api', '1'); directions.searchParams.set('query', address); link.href = directions.href; }
    }
    function attach(root) {
      var state = { cleanups: [], destroyers: [], slider: null };
      roots.set(root, state);
      safe('optional CMS content', function () { optionalContent(root); });
      safe('before slider', function () { initSlider(root, state); });
      safe('gallery', function () { initGallery(root, state); });
      safe('map', function () { initMap(root); });
      root.setAttribute('data-project-ready', 'true');
    }
    function detach(root, state) {
      state.destroyers.slice().reverse().forEach(function (fn) { safe('cleanup', fn); });
      state.cleanups.forEach(function (fn) { fn(); });
      root.removeAttribute('data-project-ready'); roots.delete(root);
    }
    function refresh() {
      roots.forEach(function (state, root) { if (!root.isConnected) detach(root, state); });
      document.querySelectorAll('[data-project-template]').forEach(function (root) {
        if (!roots.has(root)) attach(root);
        else { var state = roots.get(root); if (state.slider && !state.slider.destroyed) state.slider.update(); safe('map', function () { initMap(root); }); }
      });
    }
    function boot() { if (booted) return; booted = true; refresh(); }
    on(reduced, 'change', function () {
      roots.forEach(function (state) { if (state.slider && !state.slider.destroyed) { state.slider.params.speed = reduced.matches ? 0 : config.sliderDuration; if (reduced.matches) state.slider.slideTo(state.slider.activeIndex, 0); } });
    });
    on(document, 'kitown:refresh', refresh);
    on(window, 'pageshow', refresh);
    on(window, 'load', refresh, { once: true });
    window.KitownProject = {
      version: '1.3.0', config: config, errors: errors, refresh: refresh,
      rebuild: function () { roots.forEach(function (state, root) { detach(root, state); }); refresh(); },
      destroy: function () { roots.forEach(function (state, root) { detach(root, state); }); cleanups.forEach(function (fn) { fn(); }); delete window.KitownProject; },
      get sliderCount() { return Array.from(roots.values()).filter(function (state) { return !!state.slider; }).length; }
    };
    if (document.readyState === 'loading') on(document, 'DOMContentLoaded', boot, { once: true }); else boot();
  })();
