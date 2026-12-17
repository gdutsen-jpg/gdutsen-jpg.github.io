(() => {
  'use strict';

  const root = document.getElementById('transit-guide');
  const controls = root?.querySelector('.cq-transit-switch');
  if (!controls) return;

  const buttons = [...controls.querySelectorAll('button[data-cq-map-view]')];
  const panels = [...root.querySelectorAll('[data-cq-map-panel]')];

  function show(view) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.cqMapView === view));
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.cqMapPanel !== view;
    }
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button[data-cq-map-view]');
    if (button) show(button.dataset.cqMapView);
  });

  root.addEventListener('click', event => {
    if (!event.target.closest('[data-cq-show-urban]')) return;
    event.preventDefault();
    show('urban');
    controls.querySelector('[data-cq-map-view="urban"]')?.focus();
  });

  show(window.location.hash === '#cq-transit-urban' ? 'urban' : 'outer');
  controls.hidden = false;
})();
