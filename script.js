/* Kitown — common runtime, v1.5.32. Reuses the already-loaded SplitText for real masked lines. No new library is loaded.
   Standalone external file: includes navbar open/close, keyboard focus, skip link,
   Vimeo, and OH-style background parallax for images + videos. */
   (function () {
    'use strict';
    var VERSION = '1.5.32';
    if (window.KitownMotion && typeof window.KitownMotion.refresh === 'function') {
      window.KitownMotion.refresh();
      return;
    }
  
    var defaults = {
      duration: 1, delay: 0, stagger: 0.0625, distance: 1.5,
      start: 88, buttonDuration: 0.545, footerDuration: 1.05,
      navDuration: 1, navDelay: 0.1, navStagger: 0.0625,
      footerStagger: 0.12, menuDuration: 0.65, menuIconDuration: 0.5, loaderDuration: 1.6, loaderExit: 0.35, loaderScale: 0.2, loaderTimeout: 8, counterDuration: 1.6, textStart: 80, textEase: 'cubic-bezier(0.16, 1, 0.35, 1)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      /* OH Architecture process parallax: ±200px scrub, desktop ≥768px. */
      parallaxDistance: 200, parallaxSmoothness: 0, debug: false
    };
    var config = Object.assign({}, defaults, window.KitownMotionConfig || {});
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var hover = window.matchMedia('(hover: hover) and (pointer: fine)');
    var desktopParallax = window.matchMedia('(min-width: 768px)');
    var active = new Set();
    var textSplits = new Map(), counterStates = new Map(), counters = new WeakSet();
    var navIntros = new Map();
    var splitRegistered = false;
    var buttons = new WeakSet(), reveals = new WeakSet(), footers = new WeakSet();
    var navs = new WeakSet(), skips = new WeakSet(), videos = new WeakSet();
    var waitingVideos = new WeakMap();
    var parallaxes = new Map();
    var pending = new Map(), observers = new Map(), cleanups = [];
    var booted = false, queued = false, sdkPromise, pendingParallax = 0, lastParallaxFrame = 0;
    var errors = [];
    var introQueue = [], loaderState = null, loaderDone = false, loaderWatchdog = 0;
    var introPrepared = false, introStarted = false, introAborted = false;
    var LOADER_SEEN_KEY = 'kitown-loader-seen';
    function isHomePage() {
      var path = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
      return path === '/' || /\/index\.html$/i.test(path);
    }
    function hasSeenLoader() {
      try { return sessionStorage.getItem(LOADER_SEEN_KEY) === '1'; }
      catch (error) { return false; }
    }
    function markLoaderSeen() {
      try { sessionStorage.setItem(LOADER_SEEN_KEY, '1'); }
      catch (error) {}
    }
    var introAllowed = !editing() && !reduce.matches;
    // Full-screen loader only on the homepage, once per browser tab session.
    var loaderAllowed = introAllowed && !window.location.hash && isHomePage() && !hasSeenLoader();
    // This same external file can run in head; no inline bootstrap is needed.
    if (introAllowed) {
      document.documentElement.setAttribute('data-intro-state','pending');
      loaderWatchdog = setTimeout(function () { abortIntro(); finishLoader(); }, config.loaderTimeout * 1000);
    } else introAborted = true;
    if (loaderAllowed) {
      document.documentElement.setAttribute('data-loading-state','pending');
      markLoaderSeen();
    } else loaderDone = true;
    var q = function (scope, selector) {
      var list = Array.from(scope.querySelectorAll(selector));
      if (scope.nodeType === 1 && scope.matches(selector)) list.unshift(scope);
      return list;
    };
    function editing() {
      try {
        return document.documentElement.classList.contains('w-editor') ||
          document.documentElement.hasAttribute('data-wf-design-mode') ||
          !!(window.Webflow && typeof window.Webflow.env === 'function' &&
            (window.Webflow.env('design') || window.Webflow.env('editor')));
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
      var isText = el.getAttribute('data-ki-reveal') === 'text' || (/^(fade|load-split)$/.test(el.getAttribute('data-animation') || '') && /^(H[1-6]|P|SPAN|DIV)$/.test(el.tagName));
      var start = number(el, 'start', isText ? config.textStart : config.start, 10, 100);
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
        }, {rootMargin: '0% 0% -' + ((100 - start) / 100 * window.innerHeight) + 'px 0%', threshold: 0.01});
        observers.set(start, observer);
      }
      pending.set(el, play);
      observer.observe(el);
    }
    function ancestorClips(el) {
      var node = el && el.parentElement;
      while (node && node !== document.documentElement) {
        var style = getComputedStyle(node);
        var overflow = style.overflow + ' ' + style.overflowX + ' ' + style.overflowY;
        if (/\b(hidden|clip)\b/.test(overflow)) return true;
        node = node.parentElement;
      }
      return false;
    }
    function fade(el, delay, opacityOnly) {
      var distance = number(el, 'distance', config.distance, 0, 6);
      var from = {opacity: 0}, to = {opacity: 1};
      // Skip translateY when a parent clips — otherwise the rise gets cut mid-fade.
      if (!opacityOnly && !ancestorClips(el) && getComputedStyle(el).transform === 'none') {
        from.transform = 'translateY(' + distance + 'rem)';
        to.transform = 'translateY(0rem)';
      }
      return animate(el, [from, to], {
        delay: (number(el, 'delay', config.delay, 0, 3) + (delay || 0)) * 1000
      });
    }
    function afterIntro(play) {
      if (introAborted) return;
      if (introStarted) play(); else introQueue.push(play);
    }
    function startIntro() {
      if (introAborted || introStarted || !loaderDone || !introPrepared) return;
      introStarted = true;
      if (loaderWatchdog) { clearTimeout(loaderWatchdog); loaderWatchdog = 0; }
      // Remove the visibility guard and apply every initial animation state in
      // the same JavaScript task, before the browser can paint the final content.
      document.documentElement.removeAttribute('data-intro-state');
      var waiting = introQueue.splice(0);
      waiting.forEach(function (play) { safely('intro',play); });
    }
    function abortIntro() {
      introAborted = true;
      if (loaderWatchdog) { clearTimeout(loaderWatchdog); loaderWatchdog = 0; }
      document.documentElement.removeAttribute('data-intro-state');
      introQueue.length = 0;
      finishNavIntros();
      Array.from(textSplits.values()).forEach(function (state) {
        if (state.options.load) finishText(state, true);
      });
    }
    function finishNavIntros() {
      Array.from(navIntros.values()).forEach(function (state) { state.finish(); });
    }
    function navReveal(nav) {
      if (navIntros.has(nav) || !nav.isConnected || reduce.matches || disabled(nav) ||
          /^(opening|open|closing)$/.test(nav.getAttribute('data-ki-menu-state') || '') ||
          nav.getAttribute('data-menu-open') === 'true' || nav.contains(document.activeElement)) return;
      var duration = Math.max(0,Math.min(5,Number(config.navDuration) || 0));
      if (!duration) return;
      var delay = Math.max(0,Math.min(3,Number(config.navDelay) || 0));
      var stagger = Math.max(0,Math.min(0.5,Number(config.navStagger) || 0));
      var items = [], seen = new Set();
      function visible(el) {
        if (!el || !el.getClientRects().length) return false;
        for (var parent = el; parent; parent = parent.parentElement) {
          var cs = getComputedStyle(parent);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number.parseFloat(cs.opacity) === 0) return false;
          if (parent === nav) break;
        }
        return true;
      }
      function add(target,mask,offset,travel) {
        if (!target || !mask || target === mask || !nav.contains(mask) || seen.has(target) || !visible(target)) return;
        seen.add(target); items.push({target:target,mask:mask,delay:offset,travel:travel});
      }
      var brand = nav.querySelector('.nav--brand');
      if (brand) add(brand.querySelector('img,svg') || brand.firstElementChild,brand,delay,120);
      var links = Array.from(nav.querySelectorAll('.nav--menu--left [data-ki-button],.nav--menu--left [data-animation="button"]')).filter(visible);
      links.forEach(function (link,i) { add(link,link.closest('.button--wrapper'),delay + 0.1 + i * stagger,200); });
      var tail = delay + 0.1 + Math.max(0,links.length - 1) * stagger;
      Array.from(nav.querySelectorAll('.nav--menu--right [data-ki-button],.nav--menu--right [data-animation="button"]')).filter(visible).forEach(function (link,i) {
        add(link,link.closest('.button--wrapper'),tail + i * stagger,120);
      });
      var toggle = nav.querySelector('[data-ki-menu-toggle],.menu--trigger');
      if (toggle) add(toggle.querySelector('.menu--to-open'),toggle,links.length ? tail + 0.1 : delay + 0.1,120);
      if (!items.length) return;
      var state = {animations:[],masks:new Map(),targets:new Map(),remaining:0,done:false};
      var width = window.innerWidth;
      function finish() {
        if (state.done) return;
        state.done = true; navIntros.delete(nav);
        state.animations.forEach(function (animation) { animation.cancel(); });
        state.masks.forEach(function (existed,mask) { if (!existed) mask.classList.remove('nav--intro-mask'); });
        state.targets.forEach(function (existed,target) { if (!existed) target.classList.remove('nav--intro-item'); });
        nav.removeEventListener('focusin',finish); nav.removeEventListener('click',finish,true);
        window.removeEventListener('resize',resize); window.removeEventListener('pagehide',finish);
        window.removeEventListener('beforeprint',finish); document.removeEventListener('visibilitychange',visibility);
      }
      function resize() { if (window.innerWidth !== width) finish(); }
      function visibility() { if (document.hidden) finish(); }
      state.finish = finish; navIntros.set(nav,state);
      nav.addEventListener('focusin',finish); nav.addEventListener('click',finish,true);
      window.addEventListener('resize',resize,{passive:true}); window.addEventListener('pagehide',finish);
      window.addEventListener('beforeprint',finish); document.addEventListener('visibilitychange',visibility);
      items.forEach(function (item) {
        if (!state.masks.has(item.mask)) state.masks.set(item.mask,item.mask.classList.contains('nav--intro-mask'));
        state.targets.set(item.target,item.target.classList.contains('nav--intro-item'));
        item.mask.classList.add('nav--intro-mask'); item.target.classList.add('nav--intro-item');
        var cs = getComputedStyle(item.target), frames;
        if (!cs.transform || cs.transform === 'none') {
          frames = [{transform:'translateY(' + item.travel + '%) rotate(0.001deg)'},{transform:'translateY(0%) rotate(0deg)'}];
        } else {
          // Preserve any native local transform instead of replacing it.
          frames = [{opacity:0},{opacity:cs.opacity}];
        }
        var animation = animate(item.target,frames,{duration:duration * 1000,delay:item.delay * 1000,
          easing:'cubic-bezier(0.16,1,0.35,1)',fill:'backwards'});
        if (!animation) return;
        state.animations.push(animation);
        var onfinish = animation.onfinish, oncancel = animation.oncancel;
        function settled(previous) {
          if (previous) previous.call(animation);
          if (state.done) return;
          state.remaining--; if (!state.remaining) finish();
        }
        animation.onfinish = function () { settled(onfinish); };
        animation.oncancel = function () { settled(oncancel); };
      });
      state.remaining = state.animations.length;
      if (!state.remaining) finish();
    }
    // The reference's ease-secondary is cubic-bezier(.16,1,.35,1).
    // GSAP accepts an ease function, so CustomEase is not loaded again.
    function textEase(x) {
      if (x <= 0 || x >= 1) return x;
      var low = 0, high = 1, t = x;
      for (var i = 0; i < 18; i++) {
        var v = 3 * (1-t) * (1-t) * t * 0.16 + 3 * (1-t) * t * t * 0.35 + t*t*t;
        if (v < x) low = t; else high = t;
        t = (low + high) / 2;
      }
      return 1 - Math.pow(1 - t, 3);
    }
    function finishText(state, hard) {
      if (!state || state.done) return;
      state.done = true;
      if (state.trigger) state.trigger.kill();
      if (state.tween) state.tween.kill();
      if (state.observer) state.observer.disconnect();
      pending.delete(state.el);
      observers.forEach(function (observer) { observer.unobserve(state.el); });
      if (state.split) {
        if (hard) {
          state.split.revert();
        } else {
          // Keep SplitText markup so line metrics don't snap at the end.
          (state.split.masks || []).forEach(function (mask) { mask.style.overflow = 'visible'; });
          var gsapApi = window.gsap;
          if (gsapApi && state.split.lines) {
            gsapApi.set(state.split.lines, { clearProps: 'transform,rotation' });
          }
        }
      }
      textSplits.delete(state.el);
    }
    function finishAllText(hard) {
      Array.from(textSplits.values()).forEach(function (state) { finishText(state, hard); });
    }
    function reflowTexts() {
      var waiting = Array.from(textSplits.values()).filter(function (state) { return !state.played; })
        .map(function (state) { return [state.el,state.options]; });
      finishAllText(true);
      waiting.forEach(function (entry) { if (entry[0].isConnected) textReveal(entry[0],entry[1]); });
    }
    function refreshObserverGeometry() {
      var waiting = Array.from(pending.entries());
      pending.clear();
      observers.forEach(function (observer) { observer.disconnect(); }); observers.clear();
      waiting.forEach(function (entry) { if (entry[0].isConnected) observe(entry[0],entry[1]); });
      // Mobile browser chrome changes viewport height while scrolling.
      // Only an actual text width change may rebuild its split.
    }
    function textReveal(el, options) {
      options = options || {};
      if (reduce.matches || disabled(el) || textSplits.has(el)) return;
      function fallback() {
        if (options.load) afterIntro(function () { fade(el); });
        else if (options.observe) observe(el,function () { fade(el); });
        else fade(el);
      }
      if (el.matches('a,button') ||
          el.querySelector('a,button,input,select,textarea') || el.isContentEditable) { fallback(); return; }
      var Split = window.SplitText, gsap = window.gsap;
      if (!Split || typeof Split.create !== 'function' || !gsap || typeof gsap.fromTo !== 'function') { fallback(); return; }
      var state = {el:el, split:null, tween:null, trigger:null, observer:null, done:false, played:false, options:options};
      textSplits.set(el,state);
      try {
        if (!splitRegistered && typeof gsap.registerPlugin === 'function') {
          gsap.registerPlugin(Split);
          if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
          splitRegistered = true;
        }
        // Tight headings (lh ≤ 1.2) need extra mask room; looser body copy does not.
        var style = getComputedStyle(el);
        var fontSize = parseFloat(style.fontSize);
        var linePx = parseFloat(style.lineHeight);
        var lineRatio = (fontSize > 0 && Number.isFinite(linePx)) ? (linePx / fontSize) : 0;
        var roomyMask = lineRatio > 0 && lineRatio <= 1.2 ? 'text--line-mask is--roomy' : 'text--line-mask';
        state.split = Split.create(el,{type:'lines',mask:'lines',linesClass:'text--line',aria:'none',autoSplit:false});
        (state.split.masks || []).forEach(function (mask) { mask.className = roomyMask; });
        var lines = state.split.lines || [];
        if (!lines.length) { finishText(state, true); return; }
        state.tween = gsap.fromTo(lines,{yPercent:120,rotation:0.001},{
          yPercent:0,rotation:0,duration:config.duration,delay:config.delay,stagger:config.stagger,
          ease:textEase,paused:true,immediateRender:true,
          onComplete:function () { finishText(state); }
        });
        function play() {
          if (state.done || state.played) return;
          if (reduce.matches || disabled(el) || !el.isConnected) { finishText(state, true); return; }
          state.played = true;
          state.tween.play(0);
        }
        // Match OH Studio: real masked lines, 120% travel, 1s,
        // 0.0625s line stagger and top 80% scroll entry.
        if (options.load) afterIntro(play);
        else if (options.observe && window.ScrollTrigger && typeof window.ScrollTrigger.create === 'function') {
          state.trigger = window.ScrollTrigger.create({
            trigger:el,start:'top ' + config.textStart + '%',once:true,onEnter:play
          });
        } else if (options.observe) observe(el,play);
        else play();
        if ('ResizeObserver' in window) {
          var width = null;
          state.observer = new ResizeObserver(function (entries) {
            if (state.done) return;
            var next = entries[0] && entries[0].contentRect.width;
            if (!Number.isFinite(next)) return;
            if (width === null) { width = next; return; }
            if (Math.abs(next - width) <= 0.5) return;
            // contentRect ignores Process parent transforms; boundingClientRect
            // includes them and previously cancelled these entrances too early.
            var replay = !state.played;
            finishText(state, true);
            if (replay && el.isConnected) textReveal(el,options);
          });
          state.observer.observe(el);
        }
      } catch (error) {
        finishText(state, true); fallback();
        if (config.debug) console.warn('[Kitown] Text reveal fallback',error.message);
      }
    }
    function finishLoader() {
      if (loaderDone) return;
      var state = loaderState;
      loaderDone = true;
      document.documentElement.removeAttribute('data-loading-state');
      if (state && !state.done) {
        state.done = true;
        state.animations.forEach(function (animation) { animation.cancel(); });
        state.inerted.forEach(function (entry) { entry[0].inert = entry[1]; });
        document.body.style.overflow = state.overflow;
        state.root.setAttribute('aria-hidden','true');
        state.root.setAttribute('aria-valuenow','100');
        if (state.progress) state.progress.textContent = '100%';
        if (state.mediaStyle === null) state.media.removeAttribute('style');
        else state.media.setAttribute('style',state.mediaStyle);
        if (state.busy === null) document.body.removeAttribute('aria-busy');
        else document.body.setAttribute('aria-busy',state.busy);
        state.cleanups.forEach(function (cleanup) { cleanup(); });
      }
      startIntro();
      document.dispatchEvent(new CustomEvent('kitown:loading-complete'));
    }
    function initLoader() {
      if (loaderDone) return;
      var root = document.querySelector('[data-animation="loading"]');
      var media = root && root.querySelector('[data-animation="loading-media"]');
      var image = root && root.querySelector('[data-animation="loading-image"]');
      if (!loaderAllowed || !root || !media || editing() || reduce.matches ||
          typeof media.animate !== 'function' || window.scrollY > 1) { finishLoader(); return; }
      var hero = document.querySelector('.hero--parent');
      var poster = hero && (hero.querySelector('.vimeo-bg__placeholder') || hero.querySelector('img.image--absolute100') || hero.querySelector('img'));
      var parts = Array.from(root.querySelectorAll('[data-loading-part]'));
      var state = {root:root,media:media,progress:root.querySelector('[data-animation="loading-progress"]'),
        animations:[],inerted:[],cleanups:[],overflow:document.body.style.overflow,
        mediaStyle:media.getAttribute('style'),busy:document.body.getAttribute('aria-busy'),done:false};
      loaderState = state;
      document.body.style.overflow = 'hidden'; document.body.setAttribute('aria-busy','true');
      root.setAttribute('aria-hidden','false'); document.documentElement.setAttribute('data-loading-state','running');
      // All current siblings keep their previous inert state.
      Array.from(root.parentElement.children).forEach(function (sibling) {
        if (sibling !== root && !/^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName)) {
          state.inerted.push([sibling,sibling.inert]); sibling.inert = true;
        }
      });
      var width = window.innerWidth, radius = 0, centered = '', below = '';
      var scale = Math.max(0.1,Math.min(0.6,config.loaderScale));
      function alignMedia() {
        var remSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        var frame = root.getBoundingClientRect();
        var frameWidth = frame.width || window.innerWidth, frameHeight = frame.height || window.innerHeight;
        var bounds = hero ? hero.getBoundingClientRect() : {top:frame.top,left:frame.left,width:frameWidth,height:frameHeight};
        if (!bounds.width || !bounds.height) return false;
        // Small media is centred in the loading screen, independently of the
        // hero's padding or preceding text. The final rectangle stays native.
        media.style.top = (bounds.top - frame.top) / remSize + 'rem';
        media.style.left = (bounds.left - frame.left) / remSize + 'rem';
        media.style.width = bounds.width / remSize + 'rem';
        media.style.height = bounds.height / remSize + 'rem';
        media.style.right = 'auto'; media.style.bottom = 'auto';
        media.style.transformOrigin = '50% 50%';
        var x = (frame.left + frameWidth / 2 - bounds.left - bounds.width / 2) / remSize;
        var y = (frame.top + frameHeight / 2 - bounds.top - bounds.height / 2) / remSize;
        centered = 'translate(' + x + 'rem,' + y + 'rem) scale(' + scale + ')';
        below = 'translate(' + x + 'rem,calc(110vh + ' + y + 'rem)) scale(' + scale + ')';
        radius = hero ? parseFloat(getComputedStyle(hero).borderTopLeftRadius) / remSize : 0;
        if (!Number.isFinite(radius)) radius = 0;
        media.style.transform = below;
        return true;
      }
      if (!alignMedia()) { finishLoader(); return; }
      if (image && poster && (poster.currentSrc || poster.src)) {
        image.removeAttribute('srcset'); image.removeAttribute('sizes');
        image.src = poster.currentSrc || poster.src;
        image.style.objectPosition = getComputedStyle(poster).objectPosition;
      }
      function onKey(event) {
        if (event.key === 'Escape' || event.key === 'Tab') {
          if (event.key === 'Escape') event.preventDefault();
          abortIntro(); finishLoader();
        }
      }
      function onResize() { if (window.innerWidth !== width) { abortIntro(); finishLoader(); } }
      function onVisibility() { if (document.hidden) { abortIntro(); finishLoader(); } }
      function onPageHide() { abortIntro(); finishLoader(); }
      document.addEventListener('keydown',onKey,true);
      window.addEventListener('resize',onResize,{passive:true});
      document.addEventListener('visibilitychange',onVisibility);
      window.addEventListener('pagehide',onPageHide,{once:true});
      state.cleanups.push(function () {
        document.removeEventListener('keydown',onKey,true); window.removeEventListener('resize',onResize);
        document.removeEventListener('visibilitychange',onVisibility); window.removeEventListener('pagehide',onPageHide);
      });
      var loaded = 0, total = image ? 2 : 1;
      function progress() {
        loaded++;
        var value = Math.min(100,Math.round(loaded / total * 100));
        if (state.done) return;
        if (state.progress) state.progress.textContent = value + '%';
        root.setAttribute('aria-valuenow',String(value));
      }
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      var ready = [Promise.resolve(fonts).then(progress,progress)];
      if (image) {
        var imageReady = typeof image.decode === 'function' ? image.decode() :
          image.complete ? Promise.resolve() : new Promise(function (resolve) {
            image.addEventListener('load',resolve,{once:true}); image.addEventListener('error',resolve,{once:true});
          });
        ready.push(Promise.resolve(imageReady).then(progress,progress));
      }
      function stage(el,frames,options) {
        if (state.done) return Promise.resolve();
        var a = animate(el,frames,Object.assign({delay:0,fill:'both'},options));
        if (!a) return Promise.resolve();
        state.animations.push(a);
        return a.finished.catch(function () {});
      }
      var resourceTimer;
      var resources = Promise.race([Promise.all(ready),new Promise(function (resolve) {
        resourceTimer = setTimeout(resolve,2000);
      })]).then(function () { clearTimeout(resourceTimer); });
      resources.then(function () {
        if (state.done) return;
        // Font loading can move About's hero. Re-measure before the first frame.
        if (!alignMedia()) { finishLoader(); return; }
        // The rounded media rises into the screen centre, then fills the hero.
        return stage(media,[
          {transform:below,borderRadius:'4rem'},
          {transform:centered,borderRadius:'4rem'}
        ],{duration:config.loaderDuration * 1000});
      }).then(function () {
        if (state.done) return;
        parts.forEach(function (part) {
          stage(part,[{opacity:1},{opacity:0}],{duration:350});
        });
        return stage(media,[
          {transform:centered,borderRadius:'4rem'},
          {transform:'translate(0rem,0rem) scale(1)',borderRadius:radius + 'rem'}
        ],{duration:config.loaderDuration * 1000,easing:'cubic-bezier(.76,0,.24,1)'});
      }).then(function () {
        if (state.done) return;
        return stage(root,[{opacity:1},{opacity:0}],{duration:config.loaderExit * 1000});
      }).then(function () { if (!state.done) finishLoader(); }).catch(function () { abortIntro(); finishLoader(); });
    }
    function counterLineEm(el) {
      var style = getComputedStyle(el), lh = style.lineHeight;
      if (lh === 'normal') return 1.2;
      var fontSize = parseFloat(style.fontSize), linePx = parseFloat(lh);
      return (fontSize > 0 && Number.isFinite(linePx)) ? (linePx / fontSize) : 1.2;
    }
    function counterDigitWidth(el) {
      var style = getComputedStyle(el);
      var probe = document.createElement('span');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:pre;font:' +
        style.font + ';font-variant-numeric:tabular-nums';
      el.appendChild(probe);
      var max = 0, i;
      for (i = 0; i <= 9; i++) {
        probe.textContent = String(i);
        max = Math.max(max, probe.getBoundingClientRect().width);
      }
      probe.remove();
      return Math.max(max, 1);
    }
    function playOdometer(el) {
      var original = (el.textContent || '').trim();
      if (!original || !/\d/.test(original)) return;
      var duration = number(el, 'counter-duration', config.counterDuration, 0, 8);
      if (!duration) return;
      var delay = number(el, 'counter-delay', 0.08, 0, 3);
      var digitStagger = 0.04;
      var step = counterLineEm(el);
      var digitW = counterDigitWidth(el);
      var height = el.getBoundingClientRect().height;
      var gsapApi = window.gsap;
      el.setAttribute('aria-label', original);
      el.classList.add('is--odometer');
      el.textContent = '';
      if (height > 0) {
        el.style.height = height + 'px';
        el.style.overflow = 'hidden';
      }
      var rollers = [];
      var strip = [];
      var i;
      for (i = 0; i < 20; i++) strip.push(i % 10);
      Array.from(original).forEach(function (char) {
        if (/\d/.test(char)) {
          var mask = document.createElement('span');
          mask.className = 'counter--mask';
          mask.style.height = step + 'em';
          mask.style.lineHeight = String(step);
          mask.style.width = digitW + 'px';
          var roller = document.createElement('span');
          roller.className = 'counter--roller';
          roller.style.lineHeight = String(step);
          roller.textContent = strip.join('\n');
          mask.appendChild(roller);
          el.appendChild(mask);
          var digit = parseInt(char, 10);
          // One full revolution then land on the target digit (Regard-style roulette).
          var targetPos = 10 + digit;
          rollers.push({roller: roller, targetPos: targetPos, step: step});
          if (gsapApi) gsapApi.set(roller, {y: 0});
          else roller.style.transform = 'translateY(0)';
        } else {
          var staticEl = document.createElement('span');
          staticEl.className = 'counter--static';
          staticEl.style.height = step + 'em';
          staticEl.style.lineHeight = String(step);
          staticEl.textContent = char;
          el.appendChild(staticEl);
        }
      });
      var state = {el: el, done: false, tweens: [], animations: []};
      function settle() {
        // Keep fixed digit slots so spacing does not snap back to proportional text.
        el.style.removeProperty('height');
        el.style.removeProperty('overflow');
        el.innerHTML = '';
        Array.from(original).forEach(function (char) {
          var span = document.createElement('span');
          if (/\d/.test(char)) {
            span.className = 'counter--digit';
            span.style.width = digitW + 'px';
          } else {
            span.className = 'counter--static';
          }
          span.textContent = char;
          el.appendChild(span);
        });
        el.classList.add('is--odometer');
        el.setAttribute('aria-label', original);
      }
      function finish() {
        if (state.done) return;
        state.done = true;
        state.tweens.forEach(function (tween) { if (tween && tween.kill) tween.kill(); });
        state.animations.forEach(function (animation) { try { animation.cancel(); } catch (error) {} });
        settle();
        counterStates.delete(el);
      }
      state.finish = finish;
      counterStates.set(el, state);
      if (!rollers.length) { finish(); return; }
      if (gsapApi && typeof gsapApi.timeline === 'function') {
        var timeline = gsapApi.timeline({
          delay: delay,
          onComplete: finish
        });
        state.tweens.push(timeline);
        rollers.forEach(function (item, index) {
          var fromRight = rollers.length - 1 - index;
          timeline.to(item.roller, {
            y: -item.targetPos * item.step + 'em',
            duration: duration,
            ease: 'power3.out',
            force3D: true
          }, fromRight * digitStagger);
        });
        return;
      }
      var remaining = rollers.length;
      rollers.forEach(function (item, index) {
        var fromRight = rollers.length - 1 - index;
        var animation = item.roller.animate([
          {transform: 'translateY(0)'},
          {transform: 'translateY(' + (-item.targetPos * item.step) + 'em)'}
        ], {
          duration: duration * 1000,
          delay: (delay + fromRight * digitStagger) * 1000,
          easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
          fill: 'forwards'
        });
        state.animations.push(animation);
        animation.onfinish = function () {
          remaining--;
          if (!remaining) finish();
        };
      });
    }
    function initCounters(scope) {
      q(scope, '[data-animation="counter"],[data-ki-counter]').forEach(function (el) {
        if (counters.has(el) || disabled(el)) return;
        counters.add(el);
        if (reduce.matches || !/\d/.test(el.textContent || '') ||
            el.querySelector('a,button,input,textarea,select')) return;
        observe(el, function () {
          if (reduce.matches || disabled(el) || !el.isConnected) return;
          playOdometer(el);
        });
      });
    }
    function imageReveal(el) {
      if (getComputedStyle(el).transform !== 'none') { fade(el, 0, true); return; }
      animate(el, [{opacity: 0.35, transform: 'scale(1.035)'}, {opacity: 1, transform: 'scale(1)'}]);
    }
    function initReveals(scope) {
      q(scope,'[data-animation],[data-ki-reveal]').forEach(function (el) {
        if (reveals.has(el) || disabled(el)) return;
        var hook = el.getAttribute('data-animation') || '';
        if (introAborted && /^(load|load-split|load-nav)$/.test(hook)) { reveals.add(el); return; }
        if (el.matches('[data-ki-nav]') && hook === 'load-nav') {
          reveals.add(el); afterIntro(function () { navReveal(el); }); return;
        }
        if (el.closest('[data-animation="loading"],[data-ki-slider],[data-ki-footer]') ||
            el.matches('[data-ki-process-image],[data-ki-stat-image],[data-animation="counter"],[data-ki-counter],[data-animation="button-label"],[data-ki-button-label]') ||
            el.closest('[data-animation="button-label"],[data-ki-button-label]')) return;
        var known = /^(fade|fade-stagger|image|load|load-split)$/.test(hook);
        if (hook && !known) return;
        var kind = hook === 'image' ? 'image' : hook === 'fade-stagger' ? 'group' :
          hook === 'load-split' || (hook === 'fade' && /^(H[1-6]|P|SPAN|DIV)$/.test(el.tagName)) ? 'text' :
            hook ? 'fade' : el.getAttribute('data-ki-reveal') || 'fade';
        var owner = el.parentElement && el.parentElement.closest('[data-animation="fade-stagger"],[data-ki-reveal="group"]');
        if (owner) return;
        reveals.add(el);
        if (kind === 'text') { textReveal(el,{observe:hook !== 'load-split',load:hook === 'load-split'}); return; }
        function play() {
          if (kind === 'image') imageReveal(el);
          else if (kind === 'group') Array.from(el.children).forEach(function (child,i) { fade(child,i * config.stagger); });
          else fade(el);
        }
        if (hook === 'load') afterIntro(play); else observe(el,play);
      });
    }
    function parallaxAttr(el, name, fallback) {
      var raw = el.getAttribute(name);
      if (raw === null || raw === '') return fallback;
      var value = Number(raw);
      return Number.isFinite(value) ? value : fallback;
    }
    function parallaxMedia(root) {
      var marked = Array.from(root.querySelectorAll('[data-ki-parallax-media]'));
      if (marked.length) return marked;
      var vimeo = Array.from(root.querySelectorAll('.vimeo-bg__iframe-wrapper, .vimeo-bg__placeholder'));
      if (vimeo.length) return vimeo;
      // Direct child images only — skips nested insets like .editorial--detail.
      var direct = Array.from(root.children).filter(function (child) { return child.tagName === 'IMG'; });
      if (direct.length) return direct;
      return Array.from(root.querySelectorAll('img.image--absolute100, img[data-animation="image"]'))
        .filter(function (img) { return !img.closest('.editorial--detail'); })
        .slice(0, 4);
    }
    function paintParallax(state, value) {
      var px = value.toFixed(2) + 'px';
      if (px === state.lastValue) return;
      state.lastValue = px;
      state.media.forEach(function (el) { el.style.setProperty('--ki-parallax-y', px); });
    }
    function resetParallax(state) {
      state.enabled = false; state.current = 0; state.lastValue = null; state.range = 0;
      state.root.removeAttribute('data-ki-parallax-ready');
      state.media.forEach(function (el) { el.style.removeProperty('--ki-parallax-y'); });
    }
    function updateParallax(state, elapsed, instant) {
      if (!state.enabled || !state.root.isConnected || document.hidden) return false;
      if (loaderState && !loaderState.done) return false;
      var bounds = state.root.getBoundingClientRect();
      // OH ScrollTrigger start "top bottom" → end "bottom top"
      var progress = Math.max(0, Math.min(1, (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height)));
      var target = -state.range + progress * 2 * state.range;
      var visible = bounds.bottom >= 0 && bounds.top <= window.innerHeight;
      var smoothness = parallaxAttr(state.root, 'data-parallax-smoothness', config.parallaxSmoothness);
      smoothness = Math.max(0, Math.min(0.6, smoothness));
      var alpha = instant || !visible || !smoothness ? 1 : 1 - Math.exp(-elapsed / (smoothness * 1000));
      state.current += (target - state.current) * alpha;
      var busy = visible && Math.abs(target - state.current) >= 0.05;
      if (!busy) state.current = target;
      paintParallax(state, state.current);
      return busy;
    }
    function measureParallax(state) {
      if (document.hidden) return;
      var previous = state.current, wasEnabled = state.enabled;
      resetParallax(state);
      if (reduce.matches || editing() || state.root.closest('[data-ki-motion="off"]')) return;
      if (!desktopParallax.matches) return;
      var bounds = state.root.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      state.media = parallaxMedia(state.root).filter(function (el) { return el.isConnected; });
      if (!state.media.length) return;
      var distance = parallaxAttr(state.root, 'data-parallax-distance', config.parallaxDistance);
      // Cap travel to half the 120% overscan (top:-10%) so frames never tear.
      // Optional data-parallax-overscan (0–0.25) raises the fraction for stronger panels.
      var overscanFrac = parallaxAttr(state.root, 'data-parallax-overscan', 0.1);
      overscanFrac = Math.max(0.04, Math.min(0.25, overscanFrac));
      var overscan = Math.max(8, bounds.height * overscanFrac);
      state.range = Math.max(0, Math.min(600, distance, overscan));
      if (!state.range) return;
      state.root.setAttribute('data-ki-parallax-ready', 'true');
      state.enabled = true;
      if (wasEnabled) state.current = Math.max(-state.range, Math.min(state.range, previous));
      if (updateParallax(state, 16, !wasEnabled)) onParallaxScroll();
    }
    function initParallaxes(scope) {
      q(scope, '[data-animation="parallax"]').forEach(function (root) {
        if (parallaxes.has(root) || disabled(root)) return;
        var media = parallaxMedia(root);
        if (!media.length) return;
        var state = {root: root, media: media, enabled: false, current: 0, range: 0, lastValue: null};
        parallaxes.set(root, state);
        measureParallax(state);
        if ('ResizeObserver' in window) {
          state.observer = new ResizeObserver(function () { measureParallax(state); });
          state.observer.observe(root);
          cleanups.push(function () { if (state.observer) state.observer.disconnect(); });
        }
      });
    }
    function parallaxFrame(time) {
      pendingParallax = 0;
      var elapsed = lastParallaxFrame ? Math.min(64, time - lastParallaxFrame) : 16;
      lastParallaxFrame = time;
      var busy = false;
      parallaxes.forEach(function (state) { if (updateParallax(state, elapsed, false)) busy = true; });
      if (busy) pendingParallax = requestAnimationFrame(parallaxFrame);
      else lastParallaxFrame = 0;
    }
    function onParallaxScroll() {
      if (!pendingParallax) pendingParallax = requestAnimationFrame(parallaxFrame);
    }
    function measureAllParallaxes() {
      parallaxes.forEach(function (state) { safely('parallax measurement', function () { measureParallax(state); }); });
    }
    function initButtons(scope) {
      q(scope, '[data-ki-button]').forEach(function (button) {
        if (buttons.has(button) || disabled(button)) return;
        var label = button.querySelector('[data-animation="button-label"],[data-ki-button-label]');
        if (!label || label.querySelector('a,button,input')) return;
        buttons.add(button);
        var footerLink = !!button.closest('[data-ki-footer]');
        button.setAttribute('data-ki-button-mode', footerLink ? 'footer' : 'roll');
        // OH Architecture button model (CSS-only hover):
        // contain overflow + [data-ki-link] text-shadow roll, .g_circle scale/fill.
        if (!footerLink && !label.querySelector('[data-ki-link]')) {
          var link = document.createElement('span');
          link.setAttribute('data-ki-link', '');
          while (label.firstChild) link.appendChild(label.firstChild);
          label.classList.add('button--label-mask');
          label.appendChild(link);
        }
        var arrow = button.querySelector('[data-ki-cta-arrow]');
        if (arrow && !arrow.querySelector('.cta--arrow-mark')) {
          var mark = document.createElement('span'); mark.className = 'cta--arrow-mark';
          while (arrow.firstChild) mark.appendChild(arrow.firstChild);
          var arrowCopy = document.createElement('span'); arrowCopy.className = 'cta--arrow-copy';
          arrowCopy.textContent = mark.textContent; arrowCopy.setAttribute('aria-hidden','true');
          arrow.append(mark,arrowCopy);
        }
        var duration = number(button, 'duration', config.buttonDuration, 0, 3);
        button.style.setProperty('--ki-button-duration', duration + 's');
        // Pin the dot ink once (OH uses an explicit border color, not a live currentColor hop).
        var icon = button.querySelector('[data-ki-button-icon]');
        if (icon && !footerLink) {
          var ink = window.getComputedStyle(button).color || 'currentColor';
          icon.style.setProperty('--ki-indicator-ink', ink);
          icon.style.borderColor = ink;
        }
        var needsAttrHover = footerLink || button.hasAttribute('data-ki-cta-link');
        function paint() {
          var keyboardFocus = false;
          try { keyboardFocus = button.matches(':focus-visible'); } catch (_) { /* older browser */ }
          if (keyboardFocus) button.setAttribute('data-ki-hover', 'true');
          else if (!button.matches(':hover') || !needsAttrHover) button.removeAttribute('data-ki-hover');
        }
        if (needsAttrHover) {
          button.addEventListener('pointerenter', function (event) {
            if (event.pointerType === 'touch' || !hover.matches) return;
            button.setAttribute('data-ki-hover', 'true');
          });
          button.addEventListener('pointerleave', function () {
            var keyboardFocus = false;
            try { keyboardFocus = button.matches(':focus-visible'); } catch (_) {}
            if (keyboardFocus) button.setAttribute('data-ki-hover', 'true');
            else button.removeAttribute('data-ki-hover');
          });
        }
        ['focus','blur','keyup','keydown'].forEach(function (event) { button.addEventListener(event, paint); });
        reduce.addEventListener('change', paint);
        paint();
      });
    }
    function initFooters(scope) {
      q(scope, '[data-ki-footer]').forEach(function (footer) {
        if (footers.has(footer) || disabled(footer)) return;
        footers.add(footer);
        var card = footer.querySelector('[data-ki-footer-card]') || footer;
        var parts = Array.from(footer.querySelectorAll('[data-ki-footer-part]')).filter(function (part) {
          return !part.parentElement.closest('[data-ki-footer-part]');
        });
        observe(card, function () {
          parts.forEach(function (part, index) {
            animate(part, [{opacity: 0, transform: 'translateY(1.5rem)'},
              {opacity: 1, transform: 'translateY(0rem)'}], {
              duration: number(footer, 'duration', config.footerDuration, 0, 5) * 1000,
              delay: (number(footer, 'delay', 0, 0, 3) + index * number(footer, 'stagger', config.footerStagger, 0, 0.5)) * 1000
            });
          });
          if (background && !(wide && wide.matches && hover.matches)) {
            animate(background, [{transform:'scale(1.065)'},{transform:'scale(1)'}], {duration:1300,delay:0});
          }
        });
        // Prefer OH scrub parallax when the media root is marked. Otherwise keep
        // the fixed CSS background paint for the decorative wrapper.
        var background = footer.querySelector('[data-ki-footer-background]');
        var media = footer.querySelector('[data-ki-footer-media]');
        if (!background || !media) return;
        var scrubParallax = media.getAttribute('data-animation') === 'parallax';
        var wide = window.matchMedia('(min-width: 62rem)');
        function paintBackground() {
          if (scrubParallax) {
            footer.removeAttribute('data-ki-footer-ready');
            media.style.removeProperty('background-image');
            return;
          }
          var src = background.currentSrc || background.getAttribute('src');
          var enabled = !reduce.matches && hover.matches && wide.matches &&
            background.complete && background.naturalWidth > 0 && !!src;
          if (enabled) {
            media.style.backgroundImage = 'url(' + JSON.stringify(src) + ')';
            footer.setAttribute('data-ki-footer-ready', 'true');
          } else {
            footer.removeAttribute('data-ki-footer-ready');
            media.style.removeProperty('background-image');
          }
        }
        background.addEventListener('load', paintBackground);
        window.addEventListener('resize', paintBackground, {passive: true});
        reduce.addEventListener('change', paintBackground);
        hover.addEventListener('change', paintBackground);
        wide.addEventListener('change', paintBackground);
        paintBackground();
      });
    }
    function normalizePath(path) {
      var clean = String(path || '/').replace(/\/+$/, '');
      return clean || '/';
    }
    function markNavCurrent(scope) {
      var pagePath = normalizePath(window.location.pathname);
      q(scope, '[data-ki-nav] .nav--menu--left a[href]').forEach(function (link) {
        try {
          var url = new URL(link.getAttribute('href'), window.location.href);
          if (url.origin !== window.location.origin || url.hash) {
            link.removeAttribute('aria-current');
            return;
          }
          var linkPath = normalizePath(url.pathname);
          if (linkPath === pagePath) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        } catch (_) {
          link.removeAttribute('aria-current');
        }
      });
    }
    function initNavigation(scope) {
      markNavCurrent(scope);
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
        if (navs.has(nav) || editing()) return;
        var trigger = nav.querySelector('[data-ki-menu-toggle],.menu--trigger');
        var menu = nav.querySelector('[data-ki-menu],.nav--menu');
        if (!trigger || !menu) return;
        navs.add(nav);
        var mobile = window.matchMedia('(max-width: 61.9375rem)');
        var open = false, visible = false, locked = false, oldOverflow = '', inerted = [];
        var generation = 0, menuAnimations = [], scrollFrame = 0;
        var oldRole = nav.getAttribute('role');
        var brand = nav.querySelector('.nav--brand'), pinned = [];
        var panel = nav.querySelector('.navbar--bg');
        var groups = Array.from(nav.querySelectorAll('.nav--menu--left,.nav--menu--right'));
        var menuItems = Array.from(nav.querySelectorAll('.nav--menu--left .button--wrapper,.nav--menu--right .btn,.nav--menu--right .button--wrapper'));
        var lineTop = trigger.querySelector('[data-menu-line="top"]');
        var lineBottom = trigger.querySelector('[data-menu-line="bottom"]');
        var menuLabel = trigger.querySelector('[data-ki-menu-label]');
        if (!menuLabel) {
          menuLabel = document.createElement('span');
          menuLabel.className = 'menu--label';
          menuLabel.setAttribute('data-ki-menu-label', '');
          menuLabel.setAttribute('aria-hidden', 'true');
          menuLabel.textContent = 'Menu';
          trigger.appendChild(menuLabel);
        }
        function ensureMenuMeta() {
          // Prefer Webflow's .nav--menu-links host (new navbar structure).
          var host = menu.querySelector('.nav--menu-links') || menu;
          var existing = host.querySelector('[data-ki-menu-meta]') || menu.querySelector('[data-ki-menu-meta]');
          if (existing) return existing;
          if (host.getAttribute('data-ki-menu-meta') === 'ready') return host;
          var footer = document.querySelector('[data-ki-footer],.footer');
          if (!footer) return null;
          var legal = document.createElement('div');
          legal.className = 'nav--menu-legal';
          Array.from(footer.querySelectorAll('.footer--legal a[href]')).forEach(function (source) {
            var href = source.getAttribute('href') || '';
            var label = (source.textContent || '').replace(/\s+/g, ' ').trim();
            if (!/legal-notices|privacy-policy/i.test(href) && !/legal notices|privacy/i.test(label)) return;
            var link = document.createElement('a');
            link.className = 'nav--menu-legal-link';
            link.href = href;
            link.textContent = label;
            legal.appendChild(link);
          });
          if (legal.childNodes.length) host.appendChild(legal);
          var socialSource = footer.querySelector('.footer--social');
          if (socialSource) {
            var social = socialSource.cloneNode(true);
            social.className = 'nav--menu-social';
            social.removeAttribute('data-animation');
            social.removeAttribute('data-ki-footer-part');
            Array.from(social.querySelectorAll('[data-animation],[data-ki-button],[data-ki-hover]')).forEach(function (el) {
              el.removeAttribute('data-animation');
              el.removeAttribute('data-ki-button');
              el.removeAttribute('data-ki-hover');
            });
            host.appendChild(social);
          }
          if (!host.childNodes.length) return null;
          host.setAttribute('data-ki-menu-meta', 'ready');
          return host;
        }
        ensureMenuMeta();
        var heightClosed = '0px';
        var heightOpen = '100dvh';
        var iconProgress = 0, iconFrame = 0;
        function drawIcon(progress) {
          iconProgress = progress;
          function draw(line,from,to) {
            if (!line) return;
            ['x1','y1','x2','y2'].forEach(function (key,i) {
              line.setAttribute(key,String(Math.round((from[i] + (to[i]-from[i]) * progress) * 10000) / 10000));
            });
          }
          // SVG coordinates are unitless, not CSS pixel dimensions.
          draw(lineTop,[1.5,9.5,22.5,9.5],[5,5,19,19]);
          draw(lineBottom,[1.5,14.5,11.5,14.5],[5,19,19,5]);
        }
        function setIcon(value,instant) {
          if (menuLabel) menuLabel.textContent = value ? 'Close' : 'Menu';
          if (iconFrame) { cancelAnimationFrame(iconFrame); iconFrame = 0; }
          if (!lineTop || !lineBottom) return;
          var target = value ? 1 : 0, from = iconProgress;
          var duration = config.menuIconDuration * 1000 * Math.abs(target-from);
          if (instant || reduce.matches || !duration || mobile.matches) { drawIcon(target); return; }
          var start = performance.now();
          function step(now) {
            var t = Math.min(1,Math.max(0,(now-start)/duration));
            var eased = t < 0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
            drawIcon(from+(target-from)*eased);
            if (t < 1) iconFrame = requestAnimationFrame(step); else iconFrame = 0;
          }
          iconFrame = requestAnimationFrame(step);
        }
  
        function links() {
          return Array.from(nav.querySelectorAll('a[href],button,[tabindex="0"]')).filter(function (el) {
            return !el.disabled && !el.closest('[inert]') && el.getClientRects().length > 0;
          });
        }
        function paint() {
          nav.classList.toggle('is--menu-visible', visible);
          document.documentElement.classList.toggle('ki-menu-open', visible);
          nav.querySelectorAll('.navbar--bg,.nav--menu,.nav--menu--left,.nav--menu--right,.nav--brand,.menu--trigger').forEach(function (el) {
            el.classList.toggle('is--open', visible);
          });
          var iconOpen = nav.querySelector('.menu--to-open'), iconClose = nav.querySelector('.menu--to-close');
          if (lineTop && lineBottom) {
            // The same two strokes morph continuously; there is no icon swap.
            if (iconOpen) iconOpen.classList.remove('is--hidden');
            if (iconClose) iconClose.classList.remove('is--visible');
          } else {
            if (iconOpen) iconOpen.classList.toggle('is--hidden',open);
            if (iconClose) iconClose.classList.toggle('is--visible',open);
          }
        }
        function pinHeader() {
          // Horizontal inset is CSS (--ki-menu-inset) so logo + links share one edge.
          // Only remember previous inline styles so unpin can restore them.
          if (pinned.length) return;
          [brand, trigger].filter(Boolean).forEach(function (el) {
            var previous = {};
            ['top','left','right'].forEach(function (key) { previous[key] = el.style[key]; });
            pinned.push([el, previous]);
          });
        }
        function unpinHeader() {
          pinned.forEach(function (entry) {
            Object.keys(entry[1]).forEach(function (key) { entry[0].style[key] = entry[1][key]; });
          });
          pinned = [];
        }
        function lock() {
          if (locked) return;
          locked = true; oldOverflow = document.body.style.overflow;
          document.body.style.overflow = 'hidden';
          nav.setAttribute('role', 'dialog'); nav.setAttribute('aria-modal', 'true');
          for (var branch = nav; branch.parentElement; branch = branch.parentElement) {
            Array.from(branch.parentElement.children).forEach(function (sibling) {
              if (sibling !== branch && !/^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName)) {
                inerted.push([sibling, sibling.inert]); sibling.inert = true;
              }
            });
          }
        }
        function unlock() {
          if (!locked) return;
          locked = false; document.body.style.overflow = oldOverflow;
          if (oldRole === null) nav.removeAttribute('role'); else nav.setAttribute('role', oldRole);
          nav.removeAttribute('aria-modal');
          inerted.forEach(function (entry) { entry[0].inert = entry[1]; }); inerted = [];
        }
        function paintLogo(scrolled) {
          var logo = nav.querySelector('.logo--image');
          if (!logo) return;
          // Dark variant already uses the teal mark; only swap the white hero logo.
          if (/\bw-variant-c1d23e2d-aaa6-3270-f49f-440cbad5110c\b/.test(nav.className)) return;
          if (!logo.getAttribute('data-ki-logo-white')) {
            var whiteSrc = logo.getAttribute('src') || '';
            var whiteSrcset = logo.getAttribute('srcset') || '';
            if (whiteSrc.indexOf('logo-white') === -1) return;
            logo.setAttribute('data-ki-logo-white', whiteSrc);
            logo.setAttribute('data-ki-logo-white-srcset', whiteSrcset);
            logo.setAttribute('data-ki-logo-teal', whiteSrc
              .replace(/kitown-logo-white/g, 'kitown-logo-teal')
              .replace(/6b2242ebe7b618dfe46f16c4/g, '6b2242eb84e663045b4e061e'));
            logo.setAttribute('data-ki-logo-teal-srcset', whiteSrcset
              .replace(/kitown-logo-white/g, 'kitown-logo-teal')
              .replace(/6b2242ebe7b618dfe46f16c4/g, '6b2242eb84e663045b4e061e'));
          }
          var useTeal = scrolled;
          var src = logo.getAttribute(useTeal ? 'data-ki-logo-teal' : 'data-ki-logo-white');
          var srcset = logo.getAttribute(useTeal ? 'data-ki-logo-teal-srcset' : 'data-ki-logo-white-srcset');
          if (src) logo.setAttribute('src', src);
          if (srcset) logo.setAttribute('srcset', srcset);
        }
        function paintNavInk(scrolled) {
          // Only retint menu-link dots — never the CTA .btn circle.
          var ink = scrolled ? '#083a42' : (window.getComputedStyle(nav).color || 'currentColor');
          nav.querySelectorAll('.nav--menu--left [data-ki-button-icon]').forEach(function (icon) {
            icon.style.setProperty('--ki-indicator-ink', ink);
            icon.style.borderColor = ink;
          });
        }
        function scrollState() {
          scrollFrame = 0;
          // Lightship-style chrome after 200px on every breakpoint.
          var scrolled = window.scrollY > number(nav, 'data-nav-threshold', 200, 0, 4000);
          nav.classList.toggle('is--scrolled', scrolled);
          nav.setAttribute('data-ki-scrolled', String(scrolled));
          paintLogo(scrolled);
          paintNavInk(scrolled);
        }
        function requestScroll() { if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollState); }
        function setOpen(value, restoreFocus, instant) {
          value = Boolean(value && mobile.matches);
          if (value === open && !(instant && visible)) { if (instant) setIcon(value,true); return; }
          var wasVisible = visible, myGeneration = ++generation;
          var metaHost = menu.querySelector('.nav--menu-links,[data-ki-menu-meta="ready"]');
          var staggerTargets = (menuItems.length ? menuItems.slice() : groups.slice());
          if (metaHost) {
            Array.from(metaHost.children).forEach(function (child) { staggerTargets.push(child); });
          }
          var starts = staggerTargets.map(function (item) {
            var cs = getComputedStyle(item);
            return wasVisible ? {opacity: cs.opacity, transform: cs.transform === 'none' ? 'translateY(0rem)' : cs.transform} : {opacity: 0, transform: 'translateY(1.25rem)'};
          });
          menuAnimations.forEach(function (animation) { animation.cancel(); }); menuAnimations = [];
          if (value && !wasVisible) pinHeader();
          open = value; visible = open || wasVisible;
          setIcon(open,instant || !mobile.matches);
          nav.setAttribute('data-menu-open', String(open));
          nav.setAttribute('data-ki-menu-state', open ? 'opening' : 'closing');
          trigger.setAttribute('aria-expanded', String(open));
          trigger.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
          if (open) lock(); else {
            unlock();
            if (restoreFocus) trigger.focus({preventScroll: true});
          }
          groups.forEach(function (group) { group.inert = !open; });
          paint();
          var duration = number(nav, 'menu-duration', config.menuDuration, 0, 2) * 1000;
          function clearMenuInline() {
            menu.style.height = '';
            menu.style.overflow = '';
            menu.style.minHeight = '';
          }
          function finish() {
            if (generation !== myGeneration) return;
            visible = open; paint();
            nav.setAttribute('data-ki-menu-state', open ? 'open' : 'closed');
            menuAnimations.forEach(function (animation) { animation.cancel(); }); menuAnimations = [];
            clearMenuInline();
            staggerTargets.forEach(function (item) {
              item.style.opacity = '';
              item.style.transform = '';
            });
            if (!open) {
              groups.forEach(function (group) { group.inert = false; });
              unpinHeader();
            }
          }
          if (instant || reduce.matches || !mobile.matches || !duration) {
            finish();
          }
          else {
            // Tablet/mobile: .nav--menu grows height 0 → 100dvh, then children stagger in.
            var liveHeight = wasVisible ? getComputedStyle(menu).height : heightClosed;
            var fromHeight = (!liveHeight || liveHeight === '0px' || liveHeight === 'auto')
              ? (wasVisible ? heightOpen : heightClosed)
              : liveHeight;
            if (open && !wasVisible) {
              menu.style.minHeight = '0px';
              menu.style.height = heightClosed;
              menu.style.overflow = 'hidden';
              staggerTargets.forEach(function (item) {
                item.style.opacity = '0';
                item.style.transform = 'translateY(1.25rem)';
              });
              void menu.offsetHeight;
            } else {
              menu.style.minHeight = '0px';
              menu.style.overflow = 'hidden';
              if (!menu.style.height) menu.style.height = fromHeight;
            }
            var heightDuration = open ? duration : duration * 0.75;
            var heightDelay = open ? 0 : Math.min(180, staggerTargets.length * 30 + 40);
            var menuAnimation = animate(menu, [
              {height: fromHeight},
              {height: open ? heightOpen : heightClosed}
            ], {
              duration: heightDuration,
              delay: heightDelay,
              fill: 'both',
              easing: 'cubic-bezier(0.76, 0, 0.24, 1)'
            });
            staggerTargets.forEach(function (item, i) {
              var animation = animate(item, [starts[i], {
                opacity: open ? 1 : 0,
                transform: open ? 'translateY(0rem)' : 'translateY(-0.4rem)'
              }], {
                duration: duration * (open ? 0.55 : 0.35),
                delay: open ? duration * 0.42 + i * 60 : i * 28,
                fill: 'both',
                easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
              });
              if (animation) menuAnimations.push(animation);
            });
            if (menuAnimation) {
              menuAnimations.push(menuAnimation);
              var oldFinish = menuAnimation.onfinish;
              menuAnimation.onfinish = function () { if (oldFinish) oldFinish(); finish(); };
            } else finish();
          }
          if (open) {
            var first = links().find(function (el) { return el !== trigger; });
            if (first) first.focus({preventScroll: true});
          }
        }
        nav.setAttribute('data-menu-open', 'false'); nav.setAttribute('data-ki-menu-state', 'closed');
        trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-label', 'Open navigation');
        drawIcon(0); paint(); scrollState();
        window.addEventListener('scroll', requestScroll, {passive: true});
        trigger.addEventListener('click', function () { setOpen(!open, true); });
        menu.addEventListener('click', function (event) {
          var link = event.target.closest('a[href]');
          if (!link) return;
          if (open) setOpen(false, true);
          // Native scroll-margin on sections keeps anchors below the fixed header.
          // Handle same-page menu links before Webflow's document-level handler.
          var url;
          try { url = new URL(link.href, window.location.href); } catch (_) { return; }
          if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash || url.hash === '#') return;
          var target;
          try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch (_) { return; }
          if (!target) return;
          event.preventDefault(); event.stopPropagation();
          if (window.location.hash !== url.hash) window.history.pushState(null, '', url.hash);
          target.scrollIntoView({block:'start', behavior:reduce.matches ? 'auto' : 'smooth'});
        });
        nav.addEventListener('keydown', function (event) {
          if (!open) return;
          if (event.key === 'Escape') { event.preventDefault(); setOpen(false, true); return; }
          if (event.key !== 'Tab') return;
          var items = links(), first = items[0], last = items[items.length - 1];
          if (!first) return;
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        });
        mobile.addEventListener('change', function () {
          if (!mobile.matches) setOpen(false, false, true);
          scrollState();
        });
        reduce.addEventListener('change', function () { if (reduce.matches) { setIcon(open,true); if (visible) setOpen(open,false,true); } });
        window.addEventListener('pagehide', function () { setOpen(false, false, true); });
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
        var waitSetting = root.getAttribute('data-vimeo-wait-for-loader');
        var waitForLoader = waitSetting === 'true' ||
          (waitSetting !== 'false' && !!root.closest('.hero--parent'));
        // Keep about:blank until the loader has really finished. A fresh Vimeo
        // iframe starts at zero naturally; no initial pause or seek can deadlock it.
        if (waitForLoader && (!loaderDone || document.hidden)) {
          root.setAttribute('data-vimeo-waiting-for-loader', 'true');
          if (!waitingVideos.has(root)) {
            function cancelWait() {
              document.removeEventListener('kitown:loading-complete', mountAfterLoader);
              document.removeEventListener('visibilitychange', mountAfterLoader);
              waitingVideos.delete(root);
            }
            function mountAfterLoader() {
              if (!root.isConnected) { cancelWait(); return; }
              if (!loaderDone || document.hidden) return;
              cancelWait(); initVideos(root);
            }
            waitingVideos.set(root, cancelWait);
            document.addEventListener('kitown:loading-complete', mountAfterLoader);
            document.addEventListener('visibilitychange', mountAfterLoader);
          }
          return;
        }
        if (waitingVideos.has(root)) waitingVideos.get(root)();
        videos.add(root);
        root.setAttribute('data-vimeo-waiting-for-loader', 'false');
        var autoplay = root.getAttribute('data-vimeo-autoplay') !== 'false';
        var player = null, manual = false;
        function autoAllowed() {
          return autoplay && !reduce.matches && !document.hidden && root.isConnected &&
            root.getAttribute('data-vimeo-paused-by-user') !== 'true';
        }
        var nativeAutoplay = autoAllowed() ? '1' : '0';
        var url = new URL('https://player.vimeo.com/video/' + info.id);
        // Restore Vimeo's native background playback, now safely after the gate.
        Object.entries({background: nativeAutoplay, autoplay: nativeAutoplay, muted: '1', loop: '1',
          controls: '0', playsinline: '1', preload: 'auto', title: '0', byline: '0',
          portrait: '0', dnt: '1'}).forEach(function (pair) {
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
        function controls(value) {
          var focused = document.activeElement === (value ? play : pause);
          play.classList.toggle('is--visible', !value); pause.classList.toggle('is--visible', value);
          root.setAttribute('data-vimeo-playing', String(value));
          if (focused) (value ? pause : play).focus();
        }
        function failed() { poster.classList.remove('is--hidden'); controls(false); }
        function command(method) {
          if (!player) return;
          try { Promise.resolve(player[method]()).catch(failed); } catch (_) { failed(); }
        }
        function resume() { if (autoAllowed() || (manual && !document.hidden)) command('play'); }
        function suspend() { command('pause'); }
        play.addEventListener('click', function () {
          manual = true;
          root.setAttribute('data-vimeo-paused-by-user','false');
          // Do not gate a user gesture behind ready(), pause() or seek promises.
          resume();
        });
        pause.addEventListener('click', function () {
          manual = false;
          root.setAttribute('data-vimeo-paused-by-user','true');
          suspend();
        });
        function visibility() { if (document.hidden) suspend(); else resume(); }
        document.addEventListener('visibilitychange',visibility);
        reduce.addEventListener('change', function () {
          if (reduce.matches) { manual = false; suspend(); } else resume();
        });
        window.addEventListener('pagehide',suspend);
        window.addEventListener('pageshow',function (event) { if (event.persisted) resume(); });
        cleanups.push(function () {
          document.removeEventListener('visibilitychange',visibility);
          window.removeEventListener('pagehide',suspend);
        });
        controls(false);
        vimeoSDK().then(function (Vimeo) {
          if (!root.isConnected) return;
          player = new Vimeo.Player(iframe);
          function allowed() { return autoAllowed() || (manual && !document.hidden); }
          function showVideo() {
            if (!allowed()) { suspend(); controls(false); return; }
            poster.classList.add('is--hidden'); controls(true);
          }
          player.on('play', function () {
            if (!allowed()) { suspend(); poster.classList.remove('is--hidden'); controls(false); return; }
            root.setAttribute('data-vimeo-activated', 'true'); root.setAttribute('data-vimeo-loaded', 'true');
            controls(true);
          });
          player.on('playing', showVideo);
          // The SDK can arrive after native autoplay has begun. timeupdate also
          // exposes the video without depending on an already-missed play event.
          player.on('timeupdate', function (event) { if (event && event.seconds > 0) showVideo(); });
          player.on('pause', function () { controls(false); }); player.on('error', failed);
          player.ready().then(function () {
            root.setAttribute('data-vimeo-loaded', 'true');
            return player.getPaused();
          }).then(function (paused) {
            if (!root.isConnected) return;
            if (paused) { controls(false); resume(); }
            else if (allowed()) controls(true);
            else suspend();
          }).catch(failed);
        }).catch(failed);
      });
    }
    function refresh(scope) {
      if (!booted) return;
      scope = scope && scope.querySelectorAll ? scope : document;
      parallaxes.forEach(function (state, root) {
        if (!root.isConnected || root.getAttribute('data-animation') !== 'parallax') {
          resetParallax(state);
          if (state.observer) state.observer.disconnect();
          parallaxes.delete(root);
        }
      });
      safely('navigation', function () { initNavigation(scope); });
      safely('Vimeo', function () { initVideos(scope); });
      safely('buttons', function () { initButtons(scope); });
      safely('counters', function () { initCounters(scope); });
      safely('footer', function () { initFooters(scope); });
      safely('texts and images', function () { initReveals(scope); });
      safely('parallax', function () { initParallaxes(scope); });
    }
    function boot() {
      if (booted) return;
      booted = true;
      safely('loader',initLoader);
      safely('navigation', function () { initNavigation(document); });
      safely('Vimeo', function () { initVideos(document); });
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      Promise.race([fonts, new Promise(function (resolve) { setTimeout(resolve, 1000); })]).then(function () {
        refresh(); introPrepared = true; startIntro();
        document.dispatchEvent(new CustomEvent('kitown:motion-ready'));
      });
      window.addEventListener('scroll', onParallaxScroll, {passive: true});
      window.addEventListener('resize', function () {
        refreshObserverGeometry();
        measureAllParallaxes();
      }, {passive:true});
      desktopParallax.addEventListener('change', measureAllParallaxes);
      document.addEventListener('kitown:loading-complete', measureAllParallaxes);
      if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', reflowTexts);
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function (mutations) {
          var relevant = mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).some(function (node) {
              return node.nodeType === 1 && (node.matches('[data-ki-reveal],[data-animation],[data-ki-button],[data-ki-counter],[data-ki-footer],[data-vimeo-bg-init],[data-ki-nav]') ||
                node.querySelector('[data-ki-reveal],[data-animation],[data-ki-button],[data-ki-counter],[data-ki-footer],[data-vimeo-bg-init],[data-ki-nav]'));
            });
          });
          if (relevant && !queued) { queued = true; requestAnimationFrame(function () { queued = false; refresh(); }); }
        });
        mo.observe(document.body, {subtree: true, childList: true}); cleanups.push(function () { mo.disconnect(); });
      }
    }
    reduce.addEventListener('change', function () {
      if (reduce.matches) {
        abortIntro();
        finishLoader();
        finishNavIntros();
        active.forEach(function (animation) { animation.cancel(); });
        finishAllText(true);
        Array.from(counterStates.values()).forEach(function (state) { state.finish(); }); active.clear();
        pending.forEach(function (play) { safely('reduced motion', play); });
        pending.clear(); observers.forEach(function (observer) { observer.disconnect(); });
        parallaxes.forEach(function (state) { resetParallax(state); });
      } else measureAllParallaxes();
      document.dispatchEvent(new CustomEvent('kitown:motion-change', {detail: {reduced: reduce.matches}}));
    });
    document.addEventListener('kitown:refresh', function () { refresh(); });
    // bfcache restores do not register listeners or players a second time.
    window.addEventListener('pageshow', function (event) { if (event.persisted) refresh(); });
    window.KitownMotion = {
      version: VERSION, config: config, errors: errors, refresh: refresh,
      animate: animate, revealText: textReveal, observe: observe, number: number,
      get reduced() { return reduce.matches; },
      get loading() { return !!(loaderState && !loaderState.done); },
      finishLoading: finishLoader,
      get activeAnimations() { return active.size; },
      get activeCounters() { return counterStates.size; },
      get parallaxCount() { return parallaxes.size; }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
    else boot();
  })();
  