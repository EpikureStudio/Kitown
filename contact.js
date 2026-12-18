/* Kitown — Contact, v1.1.3.
   Webflow owns delivery and success/error states. The phone enhancer adds
   phone_e164 and phone_country without renaming the editable native phone field.
   Entity select can be prefilled from ?entity= via CTA links.
   No submission endpoint, animation library or fake success is added. */
   (function () {
    'use strict';
    var VERSION = '1.1.3';
    if (window.KitownContact && window.KitownContact.version === VERSION) {
      window.KitownContact.refresh(); return;
    }
    var PHONE_VERSION = '25.12.5';
    var PHONE_SCRIPT = 'https://cdn.jsdelivr.net/npm/intl-tel-input@' + PHONE_VERSION + '/build/js/intlTelInputWithUtils.min.js';
    var COUNTRY_URL = 'https://ipapi.co/country/';
    var COUNTRY_TIMEOUT = 3500;
    var defaults = {full_name:'Your name',email:'name@company.com',message:'Tell us about your project or inquiry...'};
    var errors = [], started = false, libraryPromise, countryPromise;
    var phones = new WeakMap();
    var api = {version:VERSION,refresh:refresh,ready:Promise.resolve(),get errors(){return errors.slice();}};
    window.KitownContact = api;
  
    function editing() {
      try {
        return document.documentElement.classList.contains('w-editor') ||
          document.documentElement.hasAttribute('data-wf-design-mode') ||
          !!(window.Webflow && typeof window.Webflow.env === 'function' &&
            (window.Webflow.env('design') || window.Webflow.env('editor')));
      } catch (_) { return false; }
    }
    function record(feature,error) { errors.push({feature:feature,message:error.message || String(error)}); }
  
    function loadPhoneLibrary() {
      if (typeof window.intlTelInput === 'function') return Promise.resolve(window.intlTelInput);
      if (libraryPromise) return libraryPromise;
      libraryPromise = new Promise(function (resolve,reject) {
        var script = Array.from(document.scripts).find(function (s) {return /intlTelInput(?:WithUtils)?(?:\.min)?\.js(?:[?#]|$)/.test(s.src);});
        var owned = !script, timer;
        if (!script) { script=document.createElement('script');script.src=PHONE_SCRIPT;script.async=true;script.setAttribute('data-ki-phone-library',''); }
        function finish(error) {
          clearTimeout(timer);script.removeEventListener('load',loaded);script.removeEventListener('error',failed);
          if (error) reject(error); else resolve(window.intlTelInput);
        }
        function loaded() { finish(typeof window.intlTelInput === 'function' ? null : new Error('Telephone library is unavailable.')); }
        function failed() { finish(new Error('Telephone library could not load. The native phone input remains available.')); }
        script.addEventListener('load',loaded,{once:true});script.addEventListener('error',failed,{once:true});
        timer=setTimeout(failed,12000);
        if (owned) document.head.appendChild(script);
      });
      return libraryPromise;
    }
  
    // One country-only lookup per page. No coordinates, GPS request, cookie or IP log.
    function lookupCountry() {
      if (countryPromise) return countryPromise;
      countryPromise = new Promise(function (resolve) {
        var settled=false, controller=typeof AbortController === 'function' ? new AbortController() : null;
        function finish(country) {
          if (settled) return;settled=true;clearTimeout(timer);
          resolve(country && /^[a-z]{2}$/.test(country) ? country : null);
        }
        var timer=setTimeout(function () {finish(null);if(controller)controller.abort();},COUNTRY_TIMEOUT);
        if (typeof window.fetch !== 'function') {finish(null);return;}
        var options={credentials:'omit',referrerPolicy:'no-referrer',mode:'cors'};
        if(controller)options.signal=controller.signal;
        window.fetch(COUNTRY_URL,options).then(function (response) {
          if(!response.ok)throw new Error('Country lookup unavailable.');return response.text();
        }).then(function (text) {finish(text.trim().toLowerCase());}).catch(function () {finish(null);});
      });
      return countryPromise;
    }
  
    function output(form,name,kind) {
      var existing=form.elements.namedItem(name);
      if(existing) {
        if(existing.tagName !== 'INPUT' || existing.type !== 'hidden')throw new Error('The phone output name is already in use: '+name);
        return existing;
      }
      var input=document.createElement('input');input.type='hidden';input.name=name;
      input.setAttribute('data-name',name);input.setAttribute('data-phone-output',kind);
      form.appendChild(input);return input;
    }
  
    function enhancePhone(input,form) {
      if(phones.has(input)) {var previous=phones.get(input);if(previous.sync)previous.sync();return previous.ready;}
      var state={touched:!!input.value,userCountry:false,applying:false,showValidation:false};phones.set(input,state);
      state.ready=loadPhoneLibrary().then(function (factory) {
        if(!input.isConnected || editing())return;
        var existing=typeof factory.getInstance === 'function' && factory.getInstance(input);
        var originalPlaceholder=input.getAttribute('placeholder');
        if(!existing && (!originalPlaceholder || originalPlaceholder === '+33 6 ...'))input.removeAttribute('placeholder');
        var mobilePopup = window.matchMedia ? window.matchMedia('(max-width: 47.9375rem)').matches : false;
        var iti=existing || factory(input,{
          initialCountry:'',separateDialCode:true,nationalMode:true,showFlags:true,
          countrySearch:true,autoPlaceholder:'polite',formatAsYouType:true,
          validationNumberTypes:null,
          // Desktop: inline under the field. Mobile: fullscreen on body.
          useFullscreenPopup:mobilePopup,
          dropdownContainer:mobilePopup ? document.body : null
        });
        state.iti=iti;
        var host = input.closest('.iti') || input.parentElement;
        function syncDropdownWidth() {
          if (!host || !input.isConnected) return;
          var width = input.getBoundingClientRect().width;
          if (width > 0) host.style.setProperty('--ki-phone-field-width', width.toFixed(2) + 'px');
        }
        syncDropdownWidth();
        if ('ResizeObserver' in window) {
          var widthObserver = new ResizeObserver(syncDropdownWidth);
          widthObserver.observe(input);
          state.widthObserver = widthObserver;
        }
        window.addEventListener('resize', syncDropdownWidth, {passive: true});
        var full=output(form,'phone_e164','e164'), country=output(form,'phone_country','country');
        function sync(validate) {
          var raw=input.value.trim(), data=iti.getSelectedCountryData() || {}, number='', valid=true;
          if(raw) {
            try {
              var utils=factory.utils || window.intlTelInputUtils;
              valid=utils && typeof iti.isValidNumber === 'function' ? iti.isValidNumber() : true;
              if(valid && utils && typeof iti.getNumber === 'function')number=iti.getNumber();
            } catch (_) {valid=true;}
          }
          full.value=number;country.value=raw ? (data.iso2 || '') : '';
          input.setCustomValidity(validate && !valid ? 'Please enter a valid phone number for the selected country.' : '');
          return {valid:valid,number:number,country:country.value};
        }
        state.sync=sync;
        input.addEventListener('input',function () {state.touched=true;sync(false);});
        input.addEventListener('change',function () {state.touched=true;sync(state.showValidation);});
        input.addEventListener('blur',function () {state.showValidation=true;sync(true);});
        input.addEventListener('countrychange',function () {
          if(!state.applying){state.touched=true;state.userCountry=true;input.setAttribute('data-phone-country-source','manual');}
          sync(state.showValidation);
        });
        form.addEventListener('submit',function (event) {
          var value=sync(true);
          if(!value.valid){event.preventDefault();event.stopImmediatePropagation();input.reportValidity();}
        },true);
        form.addEventListener('formdata',function (event) {
          var value=sync(false);event.formData.set('phone_e164',value.number);event.formData.set('phone_country',value.country);
        });
        form.addEventListener('reset',function () {setTimeout(function () {state.showValidation=false;sync(false);},0);});
        input.setAttribute('data-phone-ready','true');sync(false);
  
        var utilsReady=Promise.resolve(iti.promise).catch(function(error){record('Telephone utilities',error);});
        if(!factory.utils && typeof factory.attachUtils === 'function') {
          var version=/^\d+\.\d+\.\d+$/.test(factory.version || '') ? factory.version : PHONE_VERSION;
          utilsReady=factory.attachUtils(function () {return import('https://cdn.jsdelivr.net/npm/intl-tel-input@'+version+'/build/js/utils.js');})
            .catch(function(error){record('Telephone utilities',error);});
        }
        if(existing || (input.value.trim() && (iti.getSelectedCountryData() || {}).iso2)) {
          input.setAttribute('data-phone-country-source','existing');
          return utilsReady.then(function(){sync(false);});
        }
        return Promise.all([lookupCountry(),utilsReady]).then(function (values) {
          // A national number typed before lookup still needs a country.
          // Explicit selections and internationally prefixed numbers take priority.
          if(state.userCountry || ((iti.getSelectedCountryData() || {}).iso2 && state.touched)) {sync(state.showValidation);return;}
          var code=values[0], supported=factory.getCountryData().some(function(c){return c.iso2 === code;});
          var fallback=input.getAttribute('data-phone-fallback-country') || 'fr';
          if(!factory.getCountryData().some(function(c){return c.iso2 === fallback;}))fallback='fr';
          state.applying=true;
          try {iti.setCountry(supported ? code : fallback);input.setAttribute('data-phone-country-source',supported ? 'ip' : 'fallback');}
          finally {state.applying=false;}
          sync(state.showValidation);
        });
      }).catch(function(error){input.setAttribute('data-phone-ready','unavailable');record('International telephone',error);});
      return state.ready;
    }
  
    function normalizeEntityParam(raw) {
      var value=String(raw || '').trim().toLowerCase().replace(/[\s-]+/g,'_');
      if(!value)return '';
      if(value === 'kitown_properties' || value === 'properties' || value === 'property' || value === 'submit_a_property')return 'kitown_properties';
      if(value === 'kitown_partners' || value === 'partners' || value === 'partner' || value === 'co_investment' || value === 'coinvestment')return 'kitown_partners';
      return value;
    }

    function prefillEntity(select) {
      if(!select || select.tagName !== 'SELECT')return;
      var params;
      try { params=new URLSearchParams(window.location.search); } catch (_) { return; }
      var wanted=normalizeEntityParam(params.get('entity') || params.get('subject'));
      if(!wanted)return;
      var match=Array.prototype.find.call(select.options,function(option){
        if(!option.value)return false;
        var byValue=normalizeEntityParam(option.value) === wanted;
        var byLabel=normalizeEntityParam(option.textContent) === wanted;
        return byValue || byLabel;
      });
      if(!match)return;
      select.value=match.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }

    function refresh() {
      if(!started || editing())return Promise.resolve();
      var root=document.querySelector('[data-ki-page="contact"]');if(!root)return Promise.resolve();
      var tasks=[];
      try {
        var form=root.querySelector('form[data-form="contact"]');
        if(form) {
          Object.keys(defaults).forEach(function(name){var field=form.elements.namedItem(name);if(field && 'placeholder' in field && !field.getAttribute('placeholder'))field.setAttribute('placeholder',defaults[name]);});
          var entity=form.elements.namedItem('entity') || form.querySelector('#contact-entity') || form.elements.namedItem('subject');
          if(entity && entity.tagName === 'SELECT') {
            entity.required=true;
            if(entity.options[0] && entity.options[0].value === '')entity.options[0].disabled=true;
            prefillEntity(entity);
          }
          var phone=form.querySelector('[data-phone="international"]') || form.elements.namedItem('phone');
          if(phone)tasks.push(enhancePhone(phone,form));
        }
        var routes={'#main-content':'/','#portfolio':'/#portfolio','#about':'/about'};
        document.querySelectorAll('[data-ki-footer] a[href]').forEach(function(link){var href=link.getAttribute('href');if(Object.prototype.hasOwnProperty.call(routes,href))link.setAttribute('href',routes[href]);});
      } catch(error) {record('Contact helpers',error);}
      api.ready=Promise.all(tasks);return api.ready;
    }
    function start(){if(started)return;started=true;refresh();}
    if(document.readyState === 'loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
    window.addEventListener('pageshow',function(event){if(event.persisted)refresh();});
  })();
  