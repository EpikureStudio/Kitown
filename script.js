/* Kitown — common runtime, v1.0.0. No GSAP, SplitText or smooth-scroll dependency.
   Includes the existing accessible navbar/skip link/Vimeo behaviour, migrated
   from Home's former inline script. Remove that legacy block when installing. */
   (function () {
    'use strict';
    var VERSION = '1.0.0';
    if (window.KitownMotion && window.KitownMotion.version === VERSION) {
      window.KitownMotion.refresh();
      return;
    }
  
    var defaults = {
      duration: 0.8, delay: 0, stagger: 0.085, distance: 1.25,
      start: 88, buttonDuration: 0.545, footerDuration: 1.05,
      footerStagger: 0.12, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', debug: false
    };
    var config = Object.assign({}, defaults, window.KitownMotionConfig || {});
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var hover = window.matchMedia('(hover: hover) and (pointer: fine)');
    var active = new Set();
    var buttons = new WeakSet(), reveals = new WeakSet(), footers = new WeakSet();
    var navs = new WeakSet(), skips = new WeakSet(), videos = new WeakSet();
    var pending = new Map(), observers = new Map(), cleanups = [];
    var booted = false, queued = false, sdkPromise;
    var errors = [];
    var q = function (scope, selector) {
      var list = Array.from(scope.querySelectorAll(selector));
      if (scope.nodeType === 1 && scope.matches(selector)) list.unshift(scope);
      return list;
    };
    function editing() {
      try {
        return document.documentElement.classList.contains('w-editor') ||
          document.documentElement.hasAttribute('data-wf-design-mode') ||
          !!(window.Webflow && typeof window.Webflow.env === 'function' && window.Webflow.env());
      } catch (_) { return false; }
    }
    function disabled(el) {
      return editing() || !!el.closest('[data-ki-motion="off"]');
    }
    function number(el, name, fallback, min, max) {
      var owner = el.closest('[data-ki-' + name + ']');
      var raw = owner && owner.getAttribute('data-ki-' + name);
      var value = raw === null || raw === '' ? fallback : Number(raw);
      return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }
    function safely(name, fn) {
      try { return fn(); }
      catch (error) {
        errors.push({feature: name, message: error.message});
        if (config.debug) console.warn('[Kitown] ' + name, error);
        return null;
      }
    }
    function animate(el, frames, options) {
      if (!el || reduce.matches || disabled(el) || typeof el.animate !== 'function') return null;
      var animation = safely('animation', function () {
        return el.animate(frames, Object.assign({
          duration: number(el, 'duration', config.duration, 0, 5) * 1000,
          delay: number(el, 'delay', config.delay, 0, 3) * 1000,
          easing: config.easing, fill: 'backwards'
        }, options || {}));
      });
      if (animation) {
        active.add(animation);
        animation.onfinish = animation.oncancel = function () { active.delete(animation); };
      }
      return animation;
    }
    function observe(el, play) {
      if (reduce.matches || disabled(el) || !('IntersectionObserver' in window)) { play(); return; }
      var start = number(el, 'start', config.start, 10, 100);
      var observer = observers.get(start);
      if (!observer) {
        observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var fn = pending.get(entry.target);
            pending.delete(entry.target);
            observer.unobserve(entry.target);
            if (fn) safely('reveal', fn);
          });
        }, {rootMargin: '0% 0% -' + (100 - start) + '% 0%', threshold: 0.01});
        observers.set(start, observer);
      }
      pending.set(el, play);
      observer.observe(el);
    }
    function fade(el, delay, opacityOnly) {
      var distance = number(el, 'distance', config.distance, 0, 6);
      var from = {opacity: 0}, to = {opacity: 1};
      // Existing native transforms are never replaced by a generic reveal.
      if (!opacityOnly && getComputedStyle(el).transform === 'none') {
        from.transform = 'translateY(' + distance + 'rem)';
        to.transform = 'translateY(0rem)';
      }
      return animate(el, [from, to], {
        delay: (number(el, 'delay', config.delay, 0, 3) + (delay || 0)) * 1000
      });
    }
    function splitWords(el) {
      if (el.querySelector('.text--word')) return Array.from(el.querySelectorAll('.text--word'));
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var texts = [], node;
      while ((node = walker.nextNode())) {
        if (node.parentElement.closest('script,style,textarea,svg,[aria-hidden="true"],[data-ki-no-split]')) continue;
        if (/\S/.test(node.nodeValue)) texts.push(node);
      }
      texts.forEach(function (text) {
        var fragment = document.createDocumentFragment();
        text.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) fragment.appendChild(document.createTextNode(part));
          else {
            var span = document.createElement('span');
            span.className = 'text--word';
            span.textContent = part;
            fragment.appendChild(span);
          }
        });
        text.replaceWith(fragment);
      });
      return Array.from(el.querySelectorAll('.text--word'));
    }
    function textReveal(el) {
      if (reduce.matches || disabled(el) || typeof el.animate !== 'function') return;
      // Never split a control's accessible label or a paragraph containing
      // interactive descendants. Those fade as a single unit.
      if (el.matches('a,button') || el.querySelector('a,button,input,select,textarea') || el.isContentEditable) {
        fade(el); return;
      }
      var words = splitWords(el);
      if (!words.length) return;
      var mode = el.getAttribute('data-ki-split') || 'lines';
      var tops = [], groups = new Map();
      words.forEach(function (word, index) {
        var top = word.getBoundingClientRect().top;
        var line = tops.findIndex(function (value) { return Math.abs(value - top) < 2; });
        if (line < 0) { line = tops.length; tops.push(top); }
        groups.set(word, mode === 'words' ? index : line);
      });
      var count = mode === 'words' ? words.length : tops.length;
      var stagger = Math.min(number(el, 'stagger', config.stagger, 0, 0.5), 1.2 / Math.max(1, count - 1));
      var duration = number(el, 'duration', config.duration, 0, 5) * 1000;
      var delay = number(el, 'delay', config.delay, 0, 3);
      var distance = number(el, 'distance', config.distance, 0, 6);
      words.forEach(function (word) {
        animate(word, [
          {opacity: 0, transform: 'translateY(' + distance + 'rem)'},
          {opacity: 1, transform: 'translateY(0rem)'}
        ], {duration: duration, delay: (delay + groups.get(word) * stagger) * 1000});
      });
    }
    function imageReveal(el) {
      if (getComputedStyle(el).transform !== 'none') { fade(el, 0, true); return; }
      animate(el, [{opacity: 0.35, transform: 'scale(1.035)'}, {opacity: 1, transform: 'scale(1)'}]);
    }
    function initReveals(scope) {
      q(scope, '[data-ki-reveal],[data-animation]').forEach(function (el) {
        if (reveals.has(el) || disabled(el)) return;
        // These two modules own their descendants; no nested duplicate fades.
        if (el.closest('[data-ki-slider],[data-ki-footer]')) return;
        var owner = el.parentElement && el.parentElement.closest('[data-ki-reveal="group"],[data-animation="fade-stagger"]');
        if (owner) return;
        reveals.add(el);
        var legacy = el.getAttribute('data-animation') || '';
        var kind = el.getAttribute('data-ki-reveal') ||
          (legacy === 'image' ? 'image' : legacy === 'fade-stagger' ? 'group' :
            /^(H[1-6]|P)$/.test(el.tagName) ? 'text' : 'fade');
        observe(el, function () {
          if (kind === 'text') textReveal(el);
          else if (kind === 'image') imageReveal(el);
          else if (kind === 'group') {
            Array.from(el.children).forEach(function (child, i) {
              fade(child, i * number(el, 'stagger', config.stagger, 0, 0.5));
            });
          } else fade(el, 0, legacy === 'load-nav');
        });
      });
    }
    function initButtons(scope) {
      q(scope, '[data-ki-button]').forEach(function (button) {
        if (buttons.has(button) || disabled(button)) return;
        var label = button.querySelector('[data-ki-button-label]');
        if (!label || label.querySelector('a,button,input')) return;
        buttons.add(button);
        var inner = document.createElement('span'); inner.className = 'button--label-inner';
        while (label.firstChild) inner.appendChild(label.firstChild);
        var copy = document.createElement('span'); copy.className = 'button--label-copy';
        copy.textContent = inner.textContent; copy.setAttribute('aria-hidden', 'true');
        label.classList.add('button--label-mask'); label.append(inner, copy);
        button.style.setProperty('--ki-button-duration', number(button, 'duration', config.buttonDuration, 0, 3) + 's');
        function paint() {
          var keyboardFocus = false;
          try { keyboardFocus = button.matches(':focus-visible'); } catch (_) { /* older browser */ }
          button.setAttribute('data-ki-hover', String(!reduce.matches &&
            ((hover.matches && button.matches(':hover')) || keyboardFocus)));
        }
        ['pointerenter','pointerleave','focus','blur'].forEach(function (event) { button.addEventListener(event, paint); });
        reduce.addEventListener('change', paint);
      });
    }
    function initFooters(scope) {
      q(scope, '[data-ki-footer]').forEach(function (footer) {
        if (footers.has(footer) || disabled(footer)) return;
        footers.add(footer);
        var card = footer.querySelector('[data-ki-footer-card]') || footer;
        var parts = Array.from(footer.querySelectorAll('[data-ki-footer-part]'));
        observe(card, function () {
          parts.forEach(function (part, index) {
            var distance = number(footer, 'distance', 1.5, 0, 6);
            animate(part, [{opacity: 0, transform: 'translateY(' + distance + 'rem)'},
              {opacity: 1, transform: 'translateY(0rem)'}], {
              duration: number(footer, 'duration', config.footerDuration, 0, 5) * 1000,
              delay: (number(footer, 'delay', 0, 0, 3) + index * number(footer, 'stagger', config.footerStagger, 0, 0.5)) * 1000
            });
          });
        });
        var background = footer.querySelector('[data-ki-footer-background]');
        if (!background) return;
        var frame = 0, watching = false;
        function update() {
          frame = 0;
          if (reduce.matches || !hover.matches || disabled(footer)) {
            background.style.removeProperty('translate'); background.style.removeProperty('scale');
            footer.removeAttribute('data-ki-footer-ready'); return;
          }
          var rect = card.getBoundingClientRect();
          var progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / Math.max(1, rect.height)));
          // Scale and translate cancel at the final position; final crop is native.
          var remaining = 1 - progress;
          footer.setAttribute('data-ki-footer-ready', 'true');
          background.style.translate = '0 ' + (-3 * remaining).toFixed(3) + '%';
          background.style.scale = String(1 + 0.06 * remaining);
        }
        function request() { if (!frame) frame = requestAnimationFrame(update); }
        function watch(value) {
          if (watching === value) return;
          watching = value;
          if (value) window.addEventListener('scroll', request, {passive: true});
          else window.removeEventListener('scroll', request);
          request();
        }
        if ('IntersectionObserver' in window) {
          var observer = new IntersectionObserver(function (entries) { watch(entries[0].isIntersecting); });
          observer.observe(footer); cleanups.push(function () { observer.disconnect(); });
        } else watch(true);
        window.addEventListener('resize', request, {passive: true});
        reduce.addEventListener('change', request); hover.addEventListener('change', request);
        cleanups.push(function () { watch(false); if (frame) cancelAnimationFrame(frame); });
      });
    }
    function initNavigation(scope) {
      q(scope, '[data-ki-skip],.skip--link').forEach(function (link) {
        if (skips.has(link)) return;
        var target = document.getElementById((link.hash || '').slice(1));
        if (!target) return;
        skips.add(link);
        link.addEventListener('click', function (event) {
          event.preventDefault(); event.stopPropagation();
          target.focus({preventScroll: true}); target.scrollIntoView({behavior: 'auto', block: 'start'});
        });
      });
      q(scope, '[data-ki-nav],.navbar').forEach(function (nav) {
        if (navs.has(nav)) return;
        var trigger = nav.querySelector('[data-ki-menu-toggle],.menu--trigger');
        var menu = nav.querySelector('[data-ki-menu],.nav--menu');
        if (!trigger || !menu) return;
        navs.add(nav);
        var mobile = window.matchMedia('(max-width: 61.9375rem)');
        var open = false, oldOverflow = '', inerted = [];
        var oldRole = nav.getAttribute('role');
        function links() {
          return Array.from(nav.querySelectorAll('a[href],button,[tabindex="0"]')).filter(function (el) {
            return !el.disabled && el.getClientRects().length > 0;
          });
        }
        function paint() {
          nav.querySelectorAll('.navbar--bg,.nav--menu,.nav--menu--left,.nav--menu--right,.nav--brand,.menu--trigger').forEach(function (el) {
            el.classList.toggle('is--open', open);
          });
          var iconOpen = nav.querySelector('.menu--to-open'), iconClose = nav.querySelector('.menu--to-close');
          if (iconOpen) iconOpen.classList.toggle('is--hidden', open);
          if (iconClose) iconClose.classList.toggle('is--visible', open);
        }
        function setOpen(value, restoreFocus) {
          value = Boolean(value && mobile.matches);
          if (value === open) return;
          open = value; nav.setAttribute('data-menu-open', String(open)); paint();
          trigger.setAttribute('aria-expanded', String(open));
          trigger.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
          if (open) {
            oldOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
            nav.setAttribute('role', 'dialog'); nav.setAttribute('aria-modal', 'true');
            for (var branch = nav; branch.parentElement; branch = branch.parentElement) {
              Array.from(branch.parentElement.children).forEach(function (sibling) {
                if (sibling !== branch) { inerted.push([sibling, sibling.inert]); sibling.inert = true; }
              });
            }
            var first = links().find(function (el) { return el !== trigger; });
            if (first) first.focus();
          } else {
            document.body.style.overflow = oldOverflow;
            if (oldRole === null) nav.removeAttribute('role'); else nav.setAttribute('role', oldRole);
            nav.removeAttribute('aria-modal');
            inerted.forEach(function (entry) { entry[0].inert = entry[1]; }); inerted = [];
            if (restoreFocus) trigger.focus();
          }
        }
        nav.setAttribute('data-menu-open', 'false'); paint();
        trigger.addEventListener('click', function () { setOpen(!open, true); });
        menu.addEventListener('click', function (event) { if (event.target.closest('a[href]')) setOpen(false, false); });
        nav.addEventListener('keydown', function (event) {
          if (!open) return;
          if (event.key === 'Escape') { event.preventDefault(); setOpen(false, true); return; }
          if (event.key !== 'Tab') return;
          var items = links(), first = items[0], last = items[items.length - 1];
          if (!first) return;
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        });
        mobile.addEventListener('change', function () { if (!mobile.matches) setOpen(false, false); });
        window.addEventListener('pagehide', function () { setOpen(false, false); });
      });
    }
    function vimeoSDK() {
      if (window.Vimeo && window.Vimeo.Player) return Promise.resolve(window.Vimeo);
      if (sdkPromise) return sdkPromise;
      sdkPromise = new Promise(function (resolve, reject) {
        var existing = document.querySelector('script[src="https://player.vimeo.com/api/player.js"]');
        var script = existing || document.createElement('script');
        var timeout = setTimeout(function () { reject(new Error('Vimeo SDK timeout')); }, 12000);
        script.addEventListener('load', function () {
          clearTimeout(timeout);
          if (window.Vimeo && window.Vimeo.Player) resolve(window.Vimeo);
          else reject(new Error('Vimeo SDK unavailable'));
        }, {once: true});
        script.addEventListener('error', function () { clearTimeout(timeout); reject(new Error('Vimeo SDK unavailable')); }, {once: true});
        if (!existing) { script.src = 'https://player.vimeo.com/api/player.js'; document.head.appendChild(script); }
      });
      return sdkPromise;
    }
    function videoInfo(value) {
      value = (value || '').trim();
      if (/^\d+$/.test(value)) return {id: value};
      try {
        var url = new URL(value);
        if (!/^(www\.)?(player\.)?vimeo\.com$/.test(url.hostname)) return null;
        var parts = url.pathname.split('/').filter(Boolean);
        var index = parts.findIndex(function (part) { return /^\d+$/.test(part); });
        return index < 0 ? null : {id: parts[index], hash: url.searchParams.get('h') || parts[index + 1]};
      } catch (_) { return null; }
    }
    function initVideos(scope) {
      q(scope, '[data-vimeo-bg-init]').forEach(function (root) {
        if (videos.has(root) || editing()) return;
        var info = videoInfo(root.getAttribute('data-vimeo-video-id'));
        if (!info) return; // Empty video IDs intentionally preserve the AVIF poster.
        var iframe = root.querySelector('.vimeo-bg__iframe'), poster = root.querySelector('.vimeo-bg__placeholder');
        var play = root.querySelector('[data-vimeo-control="play"]'), pause = root.querySelector('[data-vimeo-control="pause"]');
        if (!iframe || !poster || !play || !pause) return;
        videos.add(root);
        var url = new URL('https://player.vimeo.com/video/' + info.id);
        Object.entries({background: '1', autoplay: reduce.matches ? '0' : '1', muted: '1', loop: '1', controls: '0', dnt: '1'}).forEach(function (pair) {
          url.searchParams.set(pair[0], pair[1]);
        });
        if (info.hash) url.searchParams.set('h', info.hash);
        iframe.src = url.href;
        function fit() {
          var bounds = root.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          iframe.style.width = Math.max(100, bounds.height * (16 / 9) / bounds.width * 100).toFixed(3) + '%';
          iframe.style.height = Math.max(100, bounds.width / (16 / 9) / bounds.height * 100).toFixed(3) + '%';
        }
        fit();
        if ('ResizeObserver' in window) { var ro = new ResizeObserver(fit); ro.observe(root); cleanups.push(function () { ro.disconnect(); }); }
        else window.addEventListener('resize', fit, {passive: true});
        vimeoSDK().then(function (Vimeo) {
          var player = new Vimeo.Player(iframe);
          function controls(playing) {
            var focused = document.activeElement === (playing ? play : pause);
            play.classList.toggle('is--visible', !playing); pause.classList.toggle('is--visible', playing);
            root.setAttribute('data-vimeo-playing', String(playing));
            if (focused) (playing ? pause : play).focus();
          }
          function failed() { poster.classList.remove('is--hidden'); controls(false); }
          player.on('play', function () {
            root.setAttribute('data-vimeo-activated', 'true'); root.setAttribute('data-vimeo-loaded', 'true');
            poster.classList.add('is--hidden'); controls(true);
          });
          player.on('pause', function () { controls(false); }); player.on('error', failed);
          play.addEventListener('click', function () {
            root.setAttribute('data-vimeo-paused-by-user', 'false'); player.play().catch(failed);
          });
          pause.addEventListener('click', function () {
            root.setAttribute('data-vimeo-paused-by-user', 'true'); player.pause().catch(failed);
          });
          reduce.addEventListener('change', function () { if (reduce.matches) player.pause().catch(failed); });
          player.ready().then(function () {
            root.setAttribute('data-vimeo-loaded', 'true'); return player.getPaused();
          }).then(function (paused) { if (paused) controls(false); else { poster.classList.add('is--hidden'); controls(true); } }).catch(failed);
        }).catch(function () { poster.classList.remove('is--hidden'); });
      });
    }
    function refresh(scope) {
      if (!booted) return;
      scope = scope && scope.querySelectorAll ? scope : document;
      safely('navigation', function () { initNavigation(scope); });
      safely('Vimeo', function () { initVideos(scope); });
      safely('buttons', function () { initButtons(scope); });
      safely('footer', function () { initFooters(scope); });
      safely('texts and images', function () { initReveals(scope); });
    }
    function boot() {
      if (booted) return;
      booted = true;
      safely('navigation', function () { initNavigation(document); });
      safely('Vimeo', function () { initVideos(document); });
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      Promise.race([fonts, new Promise(function (resolve) { setTimeout(resolve, 1000); })]).then(function () {
        refresh(); document.dispatchEvent(new CustomEvent('kitown:motion-ready'));
      });
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function (mutations) {
          var relevant = mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).some(function (node) {
              return node.nodeType === 1 && (node.matches('[data-ki-reveal],[data-animation],[data-ki-button],[data-ki-footer],[data-vimeo-bg-init],[data-ki-nav]') ||
                node.querySelector('[data-ki-reveal],[data-animation],[data-ki-button],[data-ki-footer],[data-vimeo-bg-init],[data-ki-nav]'));
            });
          });
          if (relevant && !queued) { queued = true; requestAnimationFrame(function () { queued = false; refresh(); }); }
        });
        mo.observe(document.body, {subtree: true, childList: true}); cleanups.push(function () { mo.disconnect(); });
      }
    }
    reduce.addEventListener('change', function () {
      if (reduce.matches) {
        active.forEach(function (animation) { animation.cancel(); }); active.clear();
        pending.forEach(function (play) { safely('reduced motion', play); });
        pending.clear(); observers.forEach(function (observer) { observer.disconnect(); });
      }
      document.dispatchEvent(new CustomEvent('kitown:motion-change', {detail: {reduced: reduce.matches}}));
    });
    document.addEventListener('kitown:refresh', function () { refresh(); });
    // bfcache restores do not register listeners or players a second time.
    window.addEventListener('pageshow', function (event) { if (event.persisted) refresh(); });
    window.KitownMotion = {
      version: VERSION, config: config, errors: errors, refresh: refresh,
      animate: animate, revealText: textReveal, observe: observe, number: number,
      get reduced() { return reduce.matches; },
      get activeAnimations() { return active.size; }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
    else boot();
  })();
  