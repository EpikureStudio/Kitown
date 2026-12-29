/* Kitown — Transactions template, v1.0.1.
   Content and layout live in Webflow. This file removes empty CMS fields,
   decorates the rich text lists, and runs the gallery, lightbox and map.

   Gallery: put a Collection List bound to "Gallery" anywhere inside the hero section,
   for example in [data-ki-gallery], with an Image in its item. Its photos join the slider. */
(function () {
  'use strict';

  var SPEED = 650;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Lucide icons, picked from the wording of each list item.
  var ICONS = {
    'arrow-up-down': '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
    'flame': '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    'chef-hat': '<path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/>',
    'air-vent': '<path d="M18 17.5a2.5 2.5 0 1 1-4 2.03V12"/><path d="M6 12H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 8h12"/><path d="M6.6 15.572A2 2 0 1 0 10 17v-5"/>',
    'shirt': '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
    'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    'washing-machine': '<path d="M3 6h3"/><path d="M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
    'wine': '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
    'concierge-bell': '<path d="M3 20a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1Z"/><path d="M20 16a8 8 0 1 0-16 0"/><path d="M12 4v4"/><path d="M10 4h4"/>',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    'car': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    'house': '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    'trees': '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    'waves': '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    'dumbbell': '<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>',
    'train-front': '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
    'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    'shopping-bag': '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>',
    'trees': '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
    'landmark': '<path d="M10 18v-7"/><path d="M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>',
    'utensils': '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'
  };
  var AMENITIES = [
    ['arrow-up-down', /elevator|\blift|ascenseur/],
    ['flame', /fire|cheminee|hearth/],
    ['chef-hat', /kitchen|cuisine|chef|cooking/],
    ['air-vent', /air.?con|climatis|\ba\/c\b|heating|chauffage|ventilation/],
    ['shirt', /dressing|wardrobe|closet|walk.?in/],
    ['book-open', /librar|study|office|bureau|biblio|bibliotheque/],
    ['washing-machine', /laundry|buanderie|washing|utility/],
    ['wine', /wine|cellar|\bcave\b|\bvin\b/],
    ['concierge-bell', /caretaker|concierge|doorman|gardien|porter|housekeep/],
    ['shield-check', /alarm|secur|cctv|intercom|digicode|safe/],
    ['car', /parking|garage|\bcar\b|\bbox\b/],
    ['house', /staff|apartment|appartement|studio|guest|annex|dependance|maid|chambre/],
    ['trees', /garden|jardin|courtyard|\bcour\b|patio/],
    ['sun', /terrace|terrasse|balcon|loggia|roof|veranda/],
    ['waves', /pool|piscine|spa|sauna|hammam|jacuzzi/],
    ['dumbbell', /gym|fitness/]
  ];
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
      var rich = one(description, '[data-ki-richtext]'), excerpt = one(description, '[data-ki-excerpt]');
      if (rich) all(rich, 'p').forEach(function (p) { if (!text(p) && !one(p, 'img')) drop(p); });
      if (text(rich)) drop(excerpt);
      else {
        drop(rich);
        if (text(excerpt)) excerpt.setAttribute('data-animation', 'fade');
        else drop(description);
      }
    }

    var details = one(root, '[data-ki-block="details"]');
    if (details && !one(details, '[data-ki-group]')) drop(details);
  }

  /* ---------- Amenities and nearby ---------- */

  function iconFor(label, table, fallback) {
    var plain = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var hit = table.find(function (row) { return row[1].test(plain); });
    return ICONS[hit ? hit[0] : fallback];
  }

  function listItems(rich) {
    if (!text(rich)) return [];
    var items = all(rich, 'li');
    if (items.length) return items;
    // Editors sometimes type one line per paragraph instead of a list.
    var lines = all(rich, 'p').map(text).filter(Boolean);
    if (!lines.length) lines = [text(rich)];
    var list = make('ul');
    lines.forEach(function (line) { list.appendChild(make('li', '', line)); });
    rich.replaceChildren(list);
    return all(list, 'li');
  }

  function initLists(root) {
    var holder = one(root, '[data-ki-chip]');
    var template = holder && holder.firstElementChild;
    drop(holder);

    function chip(label, table, fallback) {
      if (!template) return document.createTextNode('');
      var el = template.cloneNode(true), svg = one(el, 'svg');
      el.setAttribute('aria-hidden', 'true');
      if (svg) svg.innerHTML = iconFor(label, table, fallback);
      return el;
    }

    [['amenities', function (li, label) {
      var body = make('span');
      body.append.apply(body, Array.from(li.childNodes));
      li.append(chip(label, AMENITIES, 'check'), body);
    }], ['nearby', function (li, label) {
      var parts = label.split('|'), place = parts[0].trim(), distance = parts.slice(1).join(' ').trim();
      var body = make('div');
      body.appendChild(make('div', 'heading-style-h6', place));
      if (distance) body.appendChild(make('div', 'text-style-caption is--gray', distance));
      li.replaceChildren(chip(place, NEARBY, 'map-pin'), body);
    }]].forEach(function (entry) {
      var block = one(root, '[data-ki-block="' + entry[0] + '"]');
      if (!block) return;
      var items = listItems(one(block, '[data-ki-richtext]')).filter(function (li) {
        if (text(li)) return true;
        drop(li); return false;
      });
      if (!items.length) { drop(block); return; }
      items.forEach(function (li) { entry[1](li, text(li)); });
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
    if (total < 2) { nav.forEach(drop); drop(opener); return; }

    var prev = one(region, '[data-ki-gallery-prev]'), next = one(region, '[data-ki-gallery-next]');
    var count = one(region, '[data-ki-gallery-count]'), fill = one(region, '[data-ki-gallery-fill]');
    var slider = null, active = 0;
    function wrap(i) { return (i + total) % total; }
    function speed() { return reduced.matches ? 0 : SPEED; }
    function paint(i) {
      active = wrap(i);
      if (count) count.textContent = pad(active + 1) + ' / ' + pad(total);
      if (fill) fill.style.width = ((active + 1) / total * 100) + '%';
      if (!slider) slides.forEach(function (slide, j) { slide.hidden = j !== active; });
      // Load the neighbours so the next photo is ready.
      [active - 1, active, active + 1].forEach(function (j) { one(slides[wrap(j)], 'img').loading = 'eager'; });
    }

    if (typeof window.Swiper === 'function') {
      var loop = total > 2;
      // Swiper fires these while it is still being constructed.
      var sync = function (s) { if (slider) paint(s.realIndex); };
      slider = new window.Swiper(container, {
        slidesPerView: 1, spaceBetween: 0, speed: speed(), loop: loop, rewind: !loop,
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
