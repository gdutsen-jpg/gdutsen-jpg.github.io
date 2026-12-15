(() => {
  'use strict';

  const section = document.getElementById('travel-maps');
  if (!section) return;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const collator = new Intl.Collator('zh-CN', { sensitivity: 'base' });
  const maps = globalThis.GomokuTravelMaps;
  const state = document.getElementById('embedded-state');

  function addChinaRivers(svg, legend) {
    const rivers = globalThis.GomokuChinaRivers;
    if (!rivers?.length || !legend) return;

    const overlay = document.createElementNS(svgNamespace, 'g');
    overlay.setAttribute('class', 'china-map-rivers');
    overlay.setAttribute('pointer-events', 'none');
    for (const { id, name, path } of rivers) {
      const line = document.createElementNS(svgNamespace, 'path');
      line.setAttribute('class', 'china-map-river-line');
      line.setAttribute('d', path);
      line.dataset.river = id;
      overlay.append(line);

      const item = document.createElement('li');
      item.dataset.river = id;
      item.textContent = name;
      legend.append(item);
    }
    svg.append(overlay);
    legend.hidden = false;
  }

  function addGuideLabels(svg) {
    for (const link of svg.querySelectorAll('a[data-guide-name]')) {
      const [x, y] = link.dataset.guidePoint.split(' ').map(Number);
      const [labelX, labelY] = link.dataset.guideLabel.split(' ').map(Number);
      const name = link.dataset.guideName;
      const width = name.length * 27 + 16;
      const make = (tag, attributes) => {
        const node = document.createElementNS(svgNamespace, tag);
        for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
        return node;
      };
      const leader = make('line', { x1: x, y1: y, x2: labelX, y2: labelY, class: 'travel-guide-line' });
      const dot = make('circle', { cx: x, cy: y, r: 7, class: 'travel-guide-dot' });
      const target = make('rect', {
        x: labelX - width / 2, y: labelY - 20, width, height: 40, class: 'travel-guide-target'
      });
      const label = make('text', { x: labelX, y: labelY, class: 'travel-guide-label' });
      label.textContent = name;
      link.append(leader, dot, target, label);
      svg.append(link);
    }
  }

  function setupMap(panel) {
    const kind = panel.dataset.map;
    const dataset = maps?.[kind];
    const svg = panel.querySelector('.travel-map');
    const summary = panel.querySelector('.travel-summary');
    const visitedList = panel.querySelector('.travel-visited');
    if (!svg || !summary || !visitedList) return;
    const regionLinks = new Map([...svg.querySelectorAll('[data-map-region-link]')]
      .map(link => [link.dataset.mapRegionLink, link]));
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
      const label = document.createElementNS(svgNamespace, 'title');
      path.append(label);
      const link = regionLinks.get(id);
      if (link) {
        path.classList.add('has-details');
        link.append(path);
      }
      svg.append(link ?? path);
      paths.set(id, { path, label, name });
    }
    if (kind === 'china') addChinaRivers(svg, panel.querySelector('.china-map-legend'));
    addGuideLabels(svg);

    let total = '';
    svg.addEventListener('click', event => {
      const region = event.target.closest?.('path[data-region]');
      if (!region || regionLinks.has(region.dataset.region)) return;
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
