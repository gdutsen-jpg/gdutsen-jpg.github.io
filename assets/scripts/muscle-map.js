(() => {
  'use strict';

  const atlas = document.getElementById('muscle-map');
  if (!atlas) return;
  const preview = atlas.querySelector('.muscle-preview-copy');
  const title = preview.querySelector('h4');
  const location = preview.querySelector('.muscle-preview-location');
  const summary = preview.querySelector('.muscle-preview-summary');
  const detailsLink = preview.querySelector('.muscle-preview-link');
  const status = atlas.querySelector('[role="status"]');
  const picker = atlas.querySelector('select');
  const regions = [...atlas.querySelectorAll('a[data-muscle]')];
  const detailsPage = new URL(detailsLink.getAttribute('href'), document.baseURI);

  function enablePreview() {
    const data = document.getElementById('muscle-map-data');
    if (!data) return;
    const muscles = new Map(Object.entries(JSON.parse(data.textContent)));
    const ids = [...new Set(regions.map(region => region.dataset.muscle))];
    if (ids.some(id => !muscles.has(id))) return;

    for (const id of ids) picker.add(new Option(muscles.get(id).name, id));
    picker.options[0].disabled = true;
    picker.closest('.muscle-picker').hidden = false;
    location.hidden = false;
    detailsLink.hidden = false;

    let active;
    function show(id) {
      if (active === id) return;
      active = id;
      const muscle = muscles.get(id);
      title.textContent = muscle.name;
      location.textContent = muscle.location;
      summary.textContent = muscle.summary;
      detailsLink.href = new URL('#' + id, detailsPage);
      picker.value = id;
      for (const region of regions) {
        if (region.dataset.muscle === id) region.setAttribute('aria-current', 'true');
        else region.removeAttribute('aria-current');
      }
    }

    for (const region of regions) {
      const id = region.dataset.muscle;
      region.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') show(id);
      });
      region.addEventListener('focus', () => show(id));
      region.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        show(id);
        status.textContent = muscles.get(id).name + '。' + muscles.get(id).summary;
        if (window.matchMedia('(pointer: coarse)').matches) preview.scrollIntoView({ block: 'nearest' });
      });
    }

    picker.addEventListener('change', () => {
      show(picker.value);
      status.textContent = muscles.get(picker.value).summary;
    });

    show('chest');
  }

  enablePreview();
})();

