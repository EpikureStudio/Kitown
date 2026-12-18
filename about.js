/* Kitown — About runtime, v1.1.1.
   Uses native Web Animations, as does script.js; no new library or Swiper instance.
   Editable CMS items stay in place. Only decorative, inaccessible loop copies are added.
   Team marquee: infinite RTL autoplay, free drag, pause on hover. */
   (function () {
    'use strict';
    if (window.KitownAbout && typeof window.KitownAbout.refresh === 'function') {
      window.KitownAbout.refresh(); return;
    }
    // Simple settings: seconds per complete cycle; CSS controls the .65s portrait reveal.
    var config = Object.assign({marqueeDuration:36, imageTimeout:4000},window.KitownAboutConfig || {});
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    var states = new Map(), errors = [], started = false;
    function editing() {
      try { return !!(window.Webflow && window.Webflow.env && (window.Webflow.env('design') || window.Webflow.env('editor'))); }
      catch (_) { return false; }
    }
    function safe(name, fn) { try { return fn(); } catch (error) { errors.push({feature:name,message:error.message}); return null; } }
    function rem() { return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }
    function duration() { var n=Number(config.marqueeDuration); return Number.isFinite(n) ? Math.max(8,Math.min(240,n))*1000 : 36000; }
    function originals(state) { return Array.from(state.track.children).filter(function (el) { return !el.hasAttribute('data-ki-marquee-clone'); }); }
    function listen(state, target, name, fn, options) {
      target.addEventListener(name,fn,options);
      state.cleanups.push(function () { target.removeEventListener(name,fn,options); });
    }
    function label(state) {
      if (!state.control) return;
      var text=state.userPaused ? 'Resume' : 'Pause';
      state.control.setAttribute('aria-pressed',String(state.userPaused));
      state.control.setAttribute('aria-label',state.userPaused ? 'Resume team portraits' : 'Pause team portraits');
      var link=state.control.querySelector('[data-ki-link]');
      if (link) link.textContent=text;
      else { var el=state.control.querySelector('.button--text'); if(el) el.textContent=text; }
    }
    function sync(state) {
      if (!state.animation) return;
      if (state.userPaused || state.hovered || state.dragging || !state.visible || document.hidden) state.animation.pause();
      else state.animation.play();
    }
    function wrapOffset(offset, loop) {
      if (!(loop > 0)) return 0;
      var wrapped = offset % loop;
      if (wrapped > 0) wrapped -= loop;
      if (wrapped <= -loop) wrapped += loop;
      return wrapped;
    }
    function currentOffsetPx(state) {
      if (state.dragging || !state.animation) return state.dragOffset || 0;
      if (!state.duration || !state.loopPx) return 0;
      var time = state.animation.currentTime || 0;
      var phase = (time % state.duration) / state.duration;
      return -phase * state.loopPx;
    }
    function applyOffset(state, offsetPx) {
      var wrapped = wrapOffset(offsetPx, state.loopPx);
      state.dragOffset = wrapped;
      state.track.style.transform = 'translateX(' + (wrapped / rem()).toFixed(6) + 'rem)';
    }
    function phaseFromOffset(state) {
      if (!(state.loopPx > 0)) return 0;
      var phase = (-state.dragOffset) / state.loopPx;
      return ((phase % 1) + 1) % 1;
    }
    function resumeFromPhase(state) {
      if (!state.root.isConnected || state.destroyed || !(state.loopPx > 0) || !state.duration) {
        schedule(state); return;
      }
      state.track.style.removeProperty('transform');
      state.animation = state.track.animate([
        {transform:'translateX(0rem)'},
        {transform:'translateX(-'+(state.loopPx/rem()).toFixed(6)+'rem)'}
      ],{duration:state.duration,easing:'linear',iterations:Infinity});
      state.animation.currentTime = state.phase * state.duration;
      sync(state);
    }
    function clearLoop(state) {
      if (state.animation) {
        if (Number.isFinite(state.animation.currentTime) && state.duration) state.phase=(state.animation.currentTime%state.duration)/state.duration;
        state.animation.cancel(); state.animation=null;
      }
      state.track.style.removeProperty('transform');
      state.loopPx = 0;
      state.dragOffset = 0;
      Array.from(state.track.children).forEach(function (el) { if(el.hasAttribute('data-ki-marquee-clone')) el.remove(); });
      state.root.removeAttribute('data-ki-marquee-ready');
      state.root.removeAttribute('data-ki-marquee-dragging');
    }
    function copy(item) {
      var clone=item.cloneNode(true);
      clone.setAttribute('data-ki-marquee-clone',''); clone.setAttribute('aria-hidden','true'); clone.setAttribute('role','presentation');
      [clone].concat(Array.from(clone.querySelectorAll('*'))).forEach(function (el) {
        el.removeAttribute('id'); el.removeAttribute('data-animation');
        el.removeAttribute('aria-labelledby'); el.removeAttribute('aria-describedby'); el.removeAttribute('aria-controls');
        if (el.matches('a,button,input,select,textarea,[tabindex]')) el.removeAttribute('tabindex');
        if (el.tagName==='A') el.removeAttribute('href');
        if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.disabled=true;
        if (el.tagName==='IMG') { el.setAttribute('alt',''); el.loading='eager'; }
      });
      // Keep the same portrait hover treatment while excluding duplicate animation hooks.
      var card=clone.querySelector('.team--card');
      if(card) card.setAttribute('data-animation','team-card');
      return clone;
    }
    function build(state) {
      if (!state.root.isConnected || state.destroyed) return;
      clearLoop(state);
      var items=originals(state),focused=state.root.contains(document.activeElement);
      var canAnimate=state.imagesReady && !editing() && !reduced.matches && fine.matches && !state.printing && !focused && items.length>1 && typeof state.track.animate==='function';
      if(state.toggle) state.toggle.hidden=!canAnimate && !focused;
      state.root.setAttribute('data-ki-marquee-mode',canAnimate ? 'automatic' : 'manual');
      if (!canAnimate) { label(state); return; }
      var gap=Number.parseFloat(getComputedStyle(state.track).columnGap) || 0;
      var first=items[0].getBoundingClientRect(),last=items[items.length-1].getBoundingClientRect();
      var length=last.right-first.left+gap,view=state.root.clientWidth;
      if (!(length>0 && view>0)) return;
      // Enough repeated groups cover wide screens and every phase of the loop.
      var sets=Math.max(1,Math.ceil(view/length));
      for(var i=0;i<sets;i++) items.forEach(function (item) { state.track.appendChild(copy(item)); });
      if(state.phase===null) state.phase=Math.max(0,(length-gap-view)/2)/length;
      state.loopPx=length;
      state.duration=duration();
      state.animation=state.track.animate([
        {transform:'translateX(0rem)'},
        {transform:'translateX(-'+(length/rem()).toFixed(6)+'rem)'}
      ],{duration:state.duration,easing:'linear',iterations:Infinity});
      state.animation.currentTime=state.phase*state.duration;
      state.root.scrollLeft=0;
      state.root.setAttribute('data-ki-marquee-ready','true');
      label(state); sync(state);
    }
    function schedule(state) {
      if(state.frame || state.destroyed) return;
      state.frame=requestAnimationFrame(function () { state.frame=0; safe('team marquee layout',function () { build(state); }); });
    }
    function imageReady(image) {
      image.loading='eager';
      if (typeof image.decode==='function') return image.decode().catch(function () {});
      if (image.complete) return Promise.resolve();
      return new Promise(function (resolve) { image.addEventListener('load',resolve,{once:true}); image.addEventListener('error',resolve,{once:true}); });
    }
    function init(root) {
      var old=states.get(root); if(old) { schedule(old); return; }
      if(editing() || root.closest('[data-ki-motion="off"]')) return;
      var track=root.querySelector('.team--list'); if(!track) return;
      var section=root.closest('.section.is--about-team') || root.parentElement;
      var toggle=section && section.querySelector('[data-ki-team-toggle]');
      var control=toggle && toggle.querySelector('button,a,[data-ki-button]');
      var bounds=root.getBoundingClientRect();
      var state={root:root,track:track,toggle:toggle,control:control,animation:null,duration:0,phase:null,
        loopPx:0,dragOffset:0,dragging:false,dragStartX:0,dragBase:0,dragMoved:false,pointerId:null,
        hovered:root.matches(':hover'),userPaused:false,visible:bounds.bottom>0 && bounds.top<window.innerHeight,
        imagesReady:false,printing:false,destroyed:false,frame:0,cleanups:[]};
      states.set(root,state);
      if(control) {
        control.setAttribute('role','button');control.setAttribute('aria-pressed','false');
        var click=function (event) { event.preventDefault(); event.stopPropagation(); state.userPaused=!state.userPaused; label(state); sync(state); };
        listen(state,control,'click',click);
        if(control.tagName!=='BUTTON') listen(state,control,'keydown',function (event) { if(event.key===' ') { event.preventDefault();control.click(); } });
        label(state);
      }
      listen(state,root,'pointerenter',function (event) { if(event.pointerType!=='touch') { state.hovered=true;sync(state); } });
      listen(state,root,'pointerleave',function () { state.hovered=false;sync(state); });
      listen(state,root,'pointerdown',function (event) {
        if (!state.root.hasAttribute('data-ki-marquee-ready')) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.target.closest('a,button,input,select,textarea,[data-ki-team-toggle]')) return;
        // Prevent focus on tabindex cards — focusin would clearLoop + scrollIntoView and jump the row.
        event.preventDefault();
        if (document.activeElement && state.root.contains(document.activeElement) &&
            typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
        state.dragging = true;
        state.dragMoved = false;
        state.pointerId = event.pointerId;
        state.dragStartX = event.clientX;
        state.dragBase = currentOffsetPx(state);
        if (state.animation) {
          if (Number.isFinite(state.animation.currentTime) && state.duration) {
            state.phase = (state.animation.currentTime % state.duration) / state.duration;
          }
          state.animation.cancel();
          state.animation = null;
        }
        applyOffset(state, state.dragBase);
        state.root.setAttribute('data-ki-marquee-dragging', 'true');
        try { state.root.setPointerCapture(event.pointerId); } catch (_) {}
      });
      listen(state,root,'pointermove',function (event) {
        if (!state.dragging || state.pointerId !== event.pointerId) return;
        var delta = event.clientX - state.dragStartX;
        if (Math.abs(delta) > 4) state.dragMoved = true;
        applyOffset(state, state.dragBase + delta);
        if (state.dragMoved) event.preventDefault();
      }, {passive: false});
      function endDrag(event) {
        if (!state.dragging) return;
        if (event && state.pointerId != null && event.pointerId !== state.pointerId) return;
        state.dragging = false;
        state.pointerId = null;
        state.root.removeAttribute('data-ki-marquee-dragging');
        try { if (event) state.root.releasePointerCapture(event.pointerId); } catch (_) {}
        state.phase = phaseFromOffset(state);
        state.track.style.removeProperty('transform');
        resumeFromPhase(state);
      }
      listen(state,root,'pointerup',endDrag);
      listen(state,root,'pointercancel',endDrag);
      listen(state,root,'click',function (event) {
        if (!state.dragMoved) return;
        event.preventDefault();
        event.stopPropagation();
        state.dragMoved = false;
      }, true);
      listen(state,root,'focusin',function (event) {
        if (state.dragging) return;
        // Restore the original CMS row for keyboard navigation. Focus never lands on loop copies.
        clearLoop(state); root.setAttribute('data-ki-marquee-mode','manual');
        var card=event.target.closest('.team--item');
        if(card) requestAnimationFrame(function () { if(card.isConnected) card.scrollIntoView({block:'nearest',inline:'center',behavior:'auto'}); });
      });
      listen(state,root,'focusout',function () { requestAnimationFrame(function () { if(!root.contains(document.activeElement)) schedule(state); }); });
      listen(state,window,'resize',function () { schedule(state); },{passive:true});
      listen(state,document,'visibilitychange',function () { sync(state); });
      listen(state,reduced,'change',function () { schedule(state); });
      listen(state,fine,'change',function () { schedule(state); });
      listen(state,window,'beforeprint',function () { state.printing=true;clearLoop(state); });
      listen(state,window,'afterprint',function () { state.printing=false;schedule(state); });
      if('IntersectionObserver' in window) {
        state.intersection=new IntersectionObserver(function (entries) { entries.forEach(function (entry) { state.visible=entry.isIntersecting;sync(state); }); },{threshold:.01});
        state.intersection.observe(root);
      }
      if('ResizeObserver' in window) {
        state.resize=new ResizeObserver(function () { schedule(state); });state.resize.observe(root);
        var item=originals(state)[0];if(item) state.resize.observe(item);
      }
      if('MutationObserver' in window) {
        state.mutation=new MutationObserver(function (mutations) {
          var changed=mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).concat(Array.from(mutation.removedNodes)).some(function (node) {
              return node.nodeType===1 && !node.hasAttribute('data-ki-marquee-clone');
            });
          });
          if(changed) { state.phase=null;schedule(state); }
        });state.mutation.observe(track,{childList:true});
      }
      var timeout=0;
      var images=Promise.all(Array.from(track.querySelectorAll('img')).map(imageReady));
      var limit=new Promise(function (resolve) { timeout=setTimeout(resolve,Math.max(0,Number(config.imageTimeout)||4000)); });
      Promise.race([images,limit]).then(function () { clearTimeout(timeout);state.imagesReady=true;if(!state.destroyed) schedule(state); });
      state.cleanups.push(function () { clearTimeout(timeout); });
      if(document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if(!state.destroyed) schedule(state); });
    }
    function refresh() {
      if(!started || editing()) return;
      document.querySelectorAll('[data-animation="team-marquee"]').forEach(function (root) { safe('team marquee',function () { init(root); }); });
      // Shared footer slot items retain Home's editable anchors. Resolve those three
      // known routes on About, where the portfolio lives on the Home page.
      if(document.querySelector('[data-ki-page="about"]')) document.querySelectorAll('[data-ki-footer] a[href]').forEach(function (link) {
        var routes={'#main-content':'/','#portfolio':'/#portfolio','#about':'/about'};
        var href=link.getAttribute('href');if(routes[href]) link.setAttribute('href',routes[href]);
      });
      document.querySelectorAll('[data-ki-page="about"] [data-ki-nav] a[href]').forEach(function (link) {
        try {
          var url=new URL(link.getAttribute('href'),window.location.href);
          if(url.origin===window.location.origin && url.pathname.replace(/\/$/,'')===window.location.pathname.replace(/\/$/,'') && !url.hash) link.setAttribute('aria-current','page');
        } catch (_) {}
      });
    }
    function destroy() {
      states.forEach(function (state) {
        state.destroyed=true;if(state.frame) cancelAnimationFrame(state.frame);clearLoop(state);
        if(state.intersection) state.intersection.disconnect();if(state.resize) state.resize.disconnect();if(state.mutation) state.mutation.disconnect();
        state.cleanups.forEach(function (cleanup) { cleanup(); });
      });states.clear();
    }
    window.KitownAbout={version:'1.1.1',config:config,refresh:refresh,destroy:destroy,
      get marqueeCount(){return states.size;},get errors(){return errors.slice();}};
    function start(){if(started) return;started=true;refresh();}
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});else start();
    window.addEventListener('pagehide',destroy);
    window.addEventListener('pageshow',function (event) { if(event.persisted) refresh(); });
  })();
