/* Kitown — Transactions listing, v1.1.0.
   data-ki-transactions="6" sets how many cards are shown per batch.
   The shared button component inside [data-ki-transactions-actions] loads the next batch. */
(function () {
  'use strict';

  function init(root) {
    if (root.hasAttribute('data-ki-transactions-ready')) return;
    root.setAttribute('data-ki-transactions-ready', '');

    // Until the detail template exists, cards keep a placeholder link.
    root.querySelectorAll('.transaction--card[href="#"]').forEach(function (card) {
      card.removeAttribute('href');
    });

    var actions = root.querySelector('[data-ki-transactions-actions]');
    var button = actions && actions.querySelector('a, button');
    if (!button) return;

    var items = Array.from(root.querySelectorAll('.transactions--item'));
    var step = parseInt(root.getAttribute('data-ki-transactions'), 10) || 6;
    var shown = step;

    function render() {
      items.forEach(function (item, i) { item.hidden = i >= shown; });
      actions.hidden = shown >= items.length;
    }
    function more(event) {
      event.preventDefault();
      var first = items[shown];
      shown += step;
      render();
      if (first && event.detail === 0) {
        var target = first.querySelector('a[href]') || first;
        if (!target.hasAttribute('href')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    }

    if (button.tagName === 'A') {
      button.setAttribute('href', '#');
      button.setAttribute('role', 'button');
      button.addEventListener('keydown', function (event) {
        if (event.key === ' ') more(event);
      });
    }
    button.addEventListener('click', more);
    render();
    actions.setAttribute('data-ki-ready', '');
  }

  function boot() { document.querySelectorAll('[data-ki-transactions]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
