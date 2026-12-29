/* Kitown — Transactions template, v1.3.0.
   Content and layout live in Webflow. This file removes empty CMS fields,
   picks the nearby icons, and runs the gallery, lightbox and map.

   Native conditional visibility can be added on any [data-ki-optional] item:
   items it hides are dropped too, so empty groups and blocks still collapse.

   Gallery: put a Collection List bound to "Gallery" anywhere inside the hero section,
   for example in [data-ki-gallery], with an Image in its item. Its photos join the slider.
   data-ki-gallery="pair" follows the native slide width (two photos on desktop).
   The slide marked "preview" only fills the second slot in the Designer. */
(function () {
  'use strict';

  var SPEED = 650;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Lucide icons, picked from the name of each nearby place.
  // Other places keep the pin drawn in the Webflow component.
  var ICONS = {
    'trees': '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
    'train-front': '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
    'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    'shopping-bag': '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>',
    'landmark': '<path d="M10 18v-7"/><path d="M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>',
    'utensils': '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>'
  };
  var NEARBY = [
    ['train-front', /metro|\brer\b|station|\bgare\b|train|tram|subway/],
    ['graduation-cap', /school|ecole|lycee|college|universit|sorbonne|academy|academie|institut/],
    ['shopping-bag', /shop|market|marche|store|boutique|galeries|printemps|samaritaine|department/],
    ['trees', /garden|jardin|\bparc\b|\bpark|square|\bbois\b|forest|tuileries/],
    ['landmark', /museum|musee|louvre|monument|palace|palais|theat|opera|church|eglise|cathedr/],
    ['utensils', /restaurant|cafe|brasserie|bistro/]
  ];

  function all(scope, selector) { return Array.from(scope.querySelectorAll(selector)); }
  function one(scope, selector) { return scope.querySelector(selector); }
  function text(el) {
    return el && !el.classList.contains('w-dyn-bind-empty') ? el.textContent.replace(/\u200d/g, '').trim() : '';
  }
  function drop(el) { if (el) el.remove(); }
  function make(tag, className, content) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (content) el.textContent = content;
    return el;
  }
  function safe(name, fn) {
    try { fn(); } catch (error) { console.warn('[Kitown transaction] ' + name, error); }
  }

  /* ---------- Content ---------- */

  function initContent(root) {
    all(root, ':is([data-ki-optional],[data-ki-value],[data-ki-distance],[data-ki-group],[data-ki-block]).w-condition-invisible').forEach(drop);
    all(root, '[data-ki-eyebrow],[data-ki-price]').forEach(function (el) { if (!text(el)) drop(el); });

    all(root, '[data-ki-optional]').forEach(function (item) {
      var value = text(one(item, '[data-ki-value]'));
      if (!value) { drop(item); return; }
      var unit = one(item, '[data-ki-unit]');
      if (unit && value === '1') unit.textContent = text(unit).replace(/s$/, '');
    });

    all(root, '[data-ki-group]').forEach(function (group) {
      var separator = one(group, '[data-ki-separator]');
      if (separator) {
        var values = all(group, '[data-ki-value]');
        if (values.filter(text).length < 2) drop(separator);
        values.forEach(function (value) { if (!text(value)) drop(value); });
      }
      if (!one(group, '[data-ki-value]')) drop(group);
    });

    var description = one(root, '[data-ki-block="description"]');
    if (description) {
      var rich = one(description, '[data-ki-richtext]');
      if (rich) all(rich, 'p').forEach(function (p) { if (!text(p) && !one(p, 'img')) drop(p); });
      if (!text(rich)) drop(description);
    }

    all(root, '[data-ki-block="details"],[data-ki-block="nearby"]').forEach(function (block) {
      if (!one(block, '[data-ki-group]')) drop(block);
    });
  }

  /* ---------- Amenities and nearby ---------- */

  function iconFor(label) {
    var plain = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var hit = NEARBY.find(function (row) { return row[1].test(plain); });
    return hit ? ICONS[hit[0]] : '';
  }

  function initLists(root) {
    all(root, '[data-ki-list]').forEach(function (list) {
      if (!one(list, '.w-dyn-item')) drop(list.closest('[data-ki-block]') || list);
    });
    all(root, '[data-ki-amenity-icon]').forEach(function (chip) {
      if (!source(one(chip, 'img'))) drop(chip);
    });

    all(root, '[data-ki-distance]').forEach(function (el) { if (!text(el)) drop(el); });
    all(root, '[data-ki-nearby-icon]').forEach(function (chip) {
      var item = chip.closest('[data-ki-optional]'), svg = one(chip, 'svg');
      var icon = item && iconFor(text(one(item, '[data-ki-value]')));
      if (svg && icon) svg.innerHTML = icon;
    });
  }

  /* ---------- Map ---------- */

  function initMap(root) {
    var block = one(root, '[data-ki-block="location"]');
    if (!block) return;
    var caption = one(block, '[data-ki-address]'), map = one(block, '[data-ki-map]');
    var address = text(caption);
    if (!address) {
      address = all(root, '.transaction--place [data-ki-value]').map(text).filter(Boolean).join(', ');
      if (caption && address) { caption.classList.remove('w-dyn-bind-empty'); caption.textContent = address; }
      else drop(caption);
    }
    if (!address || !map) {
      if (map) drop(map.parentElement);
      if (!one(block, '[data-ki-block="nearby"]')) drop(block);
      return;
    }
    var url = new URL('https://www.google.com/maps');
    url.searchParams.set('q', address); url.searchParams.set('z', '15');
    url.searchParams.set('hl', 'en'); url.searchParams.set('output', 'embed');
    var frame = make('iframe');
    frame.loading = 'lazy'; frame.title = 'Map — ' + address;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.setAttribute('allowfullscreen', '');
    frame.src = url.href;
    map.replaceChildren(frame);
  }

  /* ---------- Gallery ---------- */

  function button(el, fn) {
    if (!el) return;
    if (el.tagName !== 'BUTTON') {
      el.setAttribute('role', 'button');
      el.addEventListener('keydown', function (event) { if (event.key === ' ') { event.preventDefault(); fn(); } });
    }
    el.addEventListener('click', function (event) { event.preventDefault(); fn(); });
  }
  function enhanceArrow(el) {
    if (!el) return;
    var mark = make('span', 'portfolio--arrow-mark');
    mark.append.apply(mark, Array.from(el.childNodes));
    var copy = mark.cloneNode(true);
    copy.className = 'portfolio--arrow-copy';
    copy.setAttribute('aria-hidden', 'true');
    el.append(mark, copy);
  }
  function source(img) {
    var src = img && !img.classList.contains('w-dyn-bind-empty') ? img.getAttribute('src') || '' : '';
    return /placeholder/i.test(src) ? '' : src;
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function initGallery(root) {
    var region = one(root, '[data-ki-gallery]');
    if (!region) return;
    var container = one(region, '[data-ki-gallery-swiper]'), track = one(region, '[data-ki-gallery-track]');
    var cover = one(region, '[data-ki-gallery-slide]');
    var nav = all(region, '[data-ki-gallery-nav]'), opener = one(region, '[data-ki-gallery-open]');
    if (!container || !track || !cover) return;
    var pair = region.getAttribute('data-ki-gallery') === 'pair';
    all(track, '[data-ki-gallery-slide="preview"]').forEach(drop);

    var shell = cover.cloneNode(true);
    var slides = source(one(cover, 'img')) ? [cover] : [];
    var seen = slides.map(function () { return source(one(cover, 'img')); });
    if (!slides.length) drop(cover);

    var scope = region.closest('section') || region;
    all(scope, '.w-dyn-list').forEach(function (list) {
      all(list, 'img').forEach(function (img) {
        var src = source(img);
        if (!src || seen.indexOf(src) > -1) return;
        seen.push(src);
        var slide = shell.cloneNode(true), target = one(slide, 'img');
        slide.setAttribute('data-ki-gallery-slide', '');
        target.classList.remove('w-dyn-bind-empty');
        target.removeAttribute('srcset'); target.removeAttribute('sizes');
        target.setAttribute('src', src);
        target.alt = img.alt || '';
        target.loading = 'lazy';
        track.appendChild(slide); slides.push(slide);
      });
      drop(list);
    });

    var total = slides.length;
    if (total < 2) {
      nav.forEach(drop); drop(opener);
      if (pair) region.setAttribute('data-ki-gallery-single', '');
      return;
    }

    var prev = one(region, '[data-ki-gallery-prev]'), next = one(region, '[data-ki-gallery-next]');
    var count = one(region, '[data-ki-gallery-count]'), fill = one(region, '[data-ki-gallery-fill]');
    var slider = null, active = 0;
    function wrap(i) { return (i + total) % total; }
    function speed() { return reduced.matches ? 0 : SPEED; }
    function paint(i) {
      active = wrap(i);
      if (count) count.textContent = pad(active + 1) + ' / ' + pad(total);
      if (fill) fill.style.width = ((active + 1) / total * 100) + '%';
      if (!slider && pair) track.prepend.apply(track, slides.slice(active).concat(slides.slice(0, active)));
      else if (!slider) slides.forEach(function (slide, j) { slide.hidden = j !== active; });
      // Load the neighbours so the next photo is ready.
      [active - 1, active, active + 1, active + 2, active + 3].forEach(function (j) { one(slides[wrap(j)], 'img').loading = 'eager'; });
    }

    if (typeof window.Swiper === 'function') {
      var loop = pair || total > 2;
      // An endless loop with several photos in view needs enough slides: repeat short galleries.
      if (pair) {
        while (track.children.length < 10) {
          slides.forEach(function (slide) {
            var copy = slide.cloneNode(true);
            one(copy, 'img').loading = 'eager';
            track.appendChild(copy);
          });
        }
      }
      // Swiper fires these while it is still being constructed.
      var sync = function (s) { if (slider) paint(s.realIndex); };
      slider = new window.Swiper(container, {
        slidesPerView: pair ? 'auto' : 1, spaceBetween: 0, speed: speed(), loop: loop, rewind: !loop,
        loopAdditionalSlides: pair ? 3 : 0, loopPreventsSliding: !pair,
        a11y: { enabled: !pair },
        grabCursor: true, keyboard: { enabled: false },
        on: { slideChange: sync, realIndexChange: sync }
      });
      reduced.addEventListener('change', function () { slider.params.speed = speed(); });
    }
    function step(dir) {
      if (!slider) paint(active + dir);
      else if (dir > 0) slider.slideNext(speed());
      else slider.slidePrev(speed());
    }
    function jump(i) {
      if (!slider) paint(i);
      else if (slider.params.loop) slider.slideToLoop(i, 0);
      else slider.slideTo(i, 0);
    }

    nav.forEach(function (el) { el.setAttribute('data-ki-ready', ''); });
    enhanceArrow(prev); enhanceArrow(next);
    button(prev, function () { step(-1); });
    button(next, function () { step(1); });
    paint(0);

    var dialog = one(root, '[data-ki-lightbox]');
    var trigger = opener && one(opener, 'a,button');
    if (!trigger) return;
    if (!dialog || typeof dialog.showModal !== 'function') { drop(opener); return; }
    opener.setAttribute('data-ki-ready', '');
    trigger.setAttribute('aria-haspopup', 'dialog');

    var image = one(dialog, '[data-ki-lightbox-image]'), close = one(dialog, '[data-ki-lightbox-close]');
    var back = one(dialog, '[data-ki-lightbox-prev]'), forward = one(dialog, '[data-ki-lightbox-next]');
    var status = one(dialog, '[data-ki-lightbox-status]'), shown = 0, outside = false;

    function show(i, animate) {
      shown = wrap(i);
      var img = one(slides[shown], 'img');
      image.src = source(img);
      image.alt = img.alt || 'Residence photograph ' + (shown + 1);
      if (status) status.textContent = (shown + 1) + ' / ' + total;
      if (animate && !reduced.matches && image.animate) image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'cubic-bezier(.38,0,.215,1)' });
    }
    function isOutside(event) { return event.target === dialog || event.target === dialog.firstElementChild; }

    enhanceArrow(back); enhanceArrow(forward);
    button(trigger, function () {
      show(active);
      dialog.showModal();
      if (close) close.focus({ preventScroll: true });
    });
    button(close, function () { dialog.close(); });
    button(back, function () { show(shown - 1, true); });
    button(forward, function () { show(shown + 1, true); });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') { event.preventDefault(); show(shown - 1, true); }
      if (event.key === 'ArrowRight') { event.preventDefault(); show(shown + 1, true); }
    });
    dialog.addEventListener('pointerdown', function (event) { outside = isOutside(event); });
    dialog.addEventListener('click', function (event) { if (outside && isOutside(event)) dialog.close(); outside = false; });
    dialog.addEventListener('close', function () {
      if (shown !== active) jump(shown);
      trigger.focus({ preventScroll: true });
    });
  }

  /* ---------- Inquiry card ---------- */

  function initForm(root) {
    var form = one(root, 'form[data-form="transaction"]');
    var name = text(one(root, 'h1'));
    if (!form || !name || form.elements.namedItem('residence')) return;
    var field = make('input');
    field.type = 'hidden'; field.name = 'residence'; field.value = name;
    field.setAttribute('data-name', 'residence');
    form.appendChild(field);
  }

  // On short screens, let the sticky card travel until its bottom is visible.
  function initSticky(root) {
    var card = one(root, '[data-ki-sticky]');
    if (!card) return;
    function fit() {
      card.style.top = '';
      var style = getComputedStyle(card);
      if (style.position !== 'sticky') return;
      var gap = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5;
      var limit = window.innerHeight - card.offsetHeight - gap;
      if (limit < parseFloat(style.top)) card.style.top = limit + 'px';
    }
    fit();
    window.addEventListener('resize', fit, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(card);
  }

  function boot() {
    var root = one(document, '[data-ki-page="transaction"]');
    if (!root || root.hasAttribute('data-ki-transaction-ready')) return;
    root.setAttribute('data-ki-transaction-ready', '');
    safe('form', function () { initForm(root); });
    safe('content', function () { initContent(root); });
    safe('lists', function () { initLists(root); });
    safe('map', function () { initMap(root); });
    safe('gallery', function () { initGallery(root); });
    safe('sticky', function () { initSticky(root); });
    document.dispatchEvent(new CustomEvent('kitown:refresh'));
  }

  // Run at once when the markup is already parsed, before the shared reveals start.
  if (document.readyState === 'loading' && !one(document, '[data-ki-page="transaction"]')) document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
