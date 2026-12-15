(() => {
  'use strict';

  const section = document.getElementById('travel-maps');
  if (!section) return;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const collator = new Intl.Collator('zh-CN', { sensitivity: 'base' });
  const maps = globalThis.GomokuTravelMaps;
  const state = document.getElementById('embedded-state');

  function addChinaRivers(svg) {
    const rivers = globalThis.GomokuChinaRivers;
    if (!rivers?.length) return;

    const overlay = document.createElementNS(svgNamespace, 'g');
    overlay.setAttribute('class', 'china-map-rivers');
    overlay.setAttribute('pointer-events', 'none');
    for (const { id, name, path, labelAt } of rivers) {
      const river = document.createElementNS(svgNamespace, 'g');
      river.setAttribute('class', 'china-map-river');
      river.dataset.river = id;

      const line = document.createElementNS(svgNamespace, 'path');
      line.setAttribute('class', 'china-map-river-line');
      line.setAttribute('d', path);

      const label = document.createElementNS(svgNamespace, 'text');
      label.setAttribute('class', 'china-map-river-label');
      label.setAttribute('x', labelAt[0]);
      label.setAttribute('y', labelAt[1]);
      label.textContent = name;
      river.append(line, label);
      overlay.append(river);
    }
    svg.append(overlay);
  }

  function setupMap(panel) {
    const kind = panel.dataset.map;
    const dataset = maps?.[kind];
    const svg = panel.querySelector('.travel-map');
    const summary = panel.querySelector('.travel-summary');
    const visitedList = panel.querySelector('.travel-visited');
    const regionLinks = new Map([...panel.querySelectorAll('[data-map-region-link]')]
      .map(link => [link.dataset.mapRegionLink, link]));
    if (!svg || !summary || !visitedList) return;
    if (!Array.isArray(dataset?.regions) || !dataset.regions.length || !Array.isArray(dataset.viewBox)) {
      summary.textContent = 'This map is unavailable.';
      return;
    }

    svg.setAttribute('viewBox', dataset.viewBox.join(' '));
    const paths = new Map();
    for (const { id, name, path: coordinates } of dataset.regions) {
      const path = document.createElementNS(svgNamespace, 'path');
      path.setAttribute('d', coordinates);
      path.setAttribute('class', 'travel-region');
      path.dataset.region = id;
      if (regionLinks.has(id)) path.classList.add('has-details');
      const label = document.createElementNS(svgNamespace, 'title');
      path.append(label);
      svg.append(path);
      paths.set(id, { path, label, name });
    }
    if (kind === 'china') addChinaRivers(svg);

    let total = '';
    svg.addEventListener('click', event => {
      const region = event.target.closest?.('path[data-region]');
      if (!region) return;
      const regionLink = regionLinks.get(region.dataset.region);
      if (regionLink) {
        window.location.assign(regionLink.href);
        return;
      }
      const label = region.querySelector('title');
      if (label) summary.textContent = `${label.textContent}. ${total}`;
    });

    return visits => {
      const visited = new Set(visits[kind]);
      const names = [];
      for (const [id, { path, label, name }] of paths) {
        const highlighted = visited.has(id);
        path.classList.toggle('is-visited', highlighted);
        label.textContent = highlighted ? `${name} · Visited` : name;
        if (highlighted) names.push(name);
      }
      const items = names.sort(collator.compare).map(name => {
        const item = document.createElement('li');
        item.textContent = name;
        return item;
      });
      visitedList.replaceChildren(...items);
      visitedList.hidden = items.length === 0;
      total = `${items.length} ${items.length === 1 ? 'place' : 'places'} visited.`;
      summary.textContent = total;
    };
  }

  const updates = [...section.querySelectorAll('.travel-map-panel[data-map]')].map(setupMap).filter(Boolean);
  function paint() {
    let album;
    try {
      album = JSON.parse(state?.textContent ?? 'null');
    } catch {
      // The album loader handles invalid archive data.
    }
    const visits = globalThis.GomokuVisitedPlaces.resolve(album?.entries, globalThis.GomokuPublishedContent);
    updates.forEach(update => update(visits));
  }

  if (state) new MutationObserver(paint).observe(state, { childList: true });
  paint();
})();
