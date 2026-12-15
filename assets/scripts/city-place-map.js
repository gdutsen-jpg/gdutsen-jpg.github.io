(() => {
  'use strict';

  const maps = globalThis.GomokuTravelMaps;
  if (!maps) return;

  const namespace = 'http://www.w3.org/2000/svg';
  const width = 540;
  const height = 340;
  const kinds = { popular: '热门', quiet: '小众' };
  const localViews = new Set(['HANGZHOU', 'ROME', 'PRAGUE', 'BUDAPEST', 'SEOUL', 'BUSAN', 'VAT', 'SGP']);

  function element(name, attributes) {
    const node = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  function projectChina(longitude, latitude) {
    // Align WGS84 coordinates with the Albers Equal Area artwork in travel-map-data.js.
    const radians = Math.PI / 180;
    const eccentricity = 0.08181919084262149;
    const sine = Math.sin(latitude * radians);
    const product = eccentricity * sine;
    const q = (1 - eccentricity ** 2) * (
      sine / (1 - product ** 2) - Math.log((1 - product) / (1 + product)) / (2 * eccentricity)
    );
    const n = 0.5777046781;
    const radius = 1297.8557336 * Math.sqrt(1.3077923688 - n * q) / n;
    const angle = n * (longitude - 105.01) * radians;
    return { x: 543.1128583 + radius * Math.sin(angle), y: -1356.0083014 + radius * Math.cos(angle) };
  }

  function projectWorld(longitude, latitude) {
    // Use the Equal Earth layout of the site's world map for local guide markers.
    const radians = Math.PI / 180;
    const rootThree = Math.sqrt(3);
    const angle = Math.asin(rootThree / 2 * Math.sin(latitude * radians));
    const angle2 = angle * angle;
    const angle6 = angle2 ** 3;
    const x = 2 * rootThree * longitude * radians * Math.cos(angle) /
      (3 * (1.340264 - .243318 * angle2 + angle6 * (.006251 + .034164 * angle2)));
    const y = angle * (1.340264 - .081106 * angle2 + angle6 * (.000893 + .003796 * angle2));
    return { x: 497.6546 + 184.7283 * x, y: 248.5315 - 183.7155 * y };
  }

  function labelPosition(point, others, placed) {
    if (others.every(other => other === point || Math.hypot(point.x - other.x, point.y - other.y) > 27)) {
      return point;
    }
    for (const distance of [26, 40, 54, 68, 82]) {
      for (const angle of [-45, 45, -135, 135, 0, 90, 180, 270]) {
        const radians = angle * Math.PI / 180;
        const x = point.x + distance * Math.cos(radians);
        const y = point.y + distance * Math.sin(radians);
        if (x < 24 || x > width - 32 || y < 39 || y > height - 24) continue;
        if ([...others, ...placed].every(other => Math.hypot(x - other.x, y - other.y) > 27)) {
          return { x, y };
        }
      }
    }
    return point;
  }

  function render(section) {
    const svg = section.querySelector('.city-place-svg');
    const code = section.dataset.placeMap;
    const local = localViews.has(code);
    const china = code.startsWith('CN-');
    const region = local ? null : (china ? maps.china : maps.world).regions.find(item => item.id === code);
    const items = [...section.querySelectorAll('.city-place-list > li[data-lat][data-lon]')];
    if (!svg || (!local && !region) || !items.length) return;

    const referenceLatitude = Number(items[0].dataset.lat) * Math.PI / 180;
    // City views use a north-up grid because the world outlines are too coarse at street scale.
    const projectLocal = (longitude, latitude) => ({ x: longitude * Math.cos(referenceLatitude), y: -latitude });
    const project = local ? projectLocal : china ? projectChina : projectWorld;
    const places = items.map(item => ({
      item,
      title: item.querySelector('h3'),
      kind: kinds[item.dataset.kind],
      location: project(Number(item.dataset.lon), Number(item.dataset.lat)),
    })).filter(({ item, title, kind, location }) => item.id && title && kind &&
      Number.isFinite(location.x) && Number.isFinite(location.y));
    if (!places.length) return;

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const base = element('g', { 'aria-hidden': 'true' });
    const outline = region ? element('path', { d: region.path, class: 'city-place-outline' }) : null;
    if (outline) base.append(outline);
    svg.append(base);
    svg.removeAttribute('hidden');

    const points = places.map(place => place.location);
    const bounds = [...points];
    if (outline) {
      const boundsOfOutline = outline.getBBox();
      bounds.push(
        { x: boundsOfOutline.x, y: boundsOfOutline.y },
        { x: boundsOfOutline.x + boundsOfOutline.width, y: boundsOfOutline.y + boundsOfOutline.height },
      );
    }
    const left = Math.min(...bounds.map(point => point.x));
    const top = Math.min(...bounds.map(point => point.y));
    const spanX = Math.max(...bounds.map(point => point.x)) - left;
    const spanY = Math.max(...bounds.map(point => point.y)) - top;
    const minimumSpan = local ? .01 : 1;
    const scale = Math.min((width - 92) / Math.max(spanX, minimumSpan), (height - 92) / Math.max(spanY, minimumSpan));
    const offsetX = (width - spanX * scale) / 2 - left * scale;
    const offsetY = (height - spanY * scale) / 2 - top * scale;
    base.setAttribute('transform', `translate(${offsetX} ${offsetY}) scale(${scale})`);

    if (local) {
      const grid = element('g', { class: 'city-place-grid', 'aria-hidden': 'true' });
      for (let x = 45; x < width; x += 45) grid.append(element('line', { x1: x, x2: x, y1: 0, y2: height }));
      for (let y = 35; y < height; y += 45) grid.append(element('line', { x1: 0, x2: width, y1: y, y2: y }));
      svg.append(grid);
    }

    const compass = element('g', { class: 'city-place-compass', 'aria-hidden': 'true' });
    const north = element('text', { x: width - 24, y: 45 });
    north.textContent = '北';
    compass.append(element('path', { d: `M${width - 24} 29v-15m-5 5 5-5 5 5` }), north);
    svg.append(compass);

    const markers = points.map(point => ({ x: point.x * scale + offsetX, y: point.y * scale + offsetY }));
    const labels = [];
    for (const [index, { item, title, kind }] of places.entries()) {
      const position = markers[index];
      const label = labelPosition(position, markers, labels);
      labels.push(label);
      const number = index + 1;
      const link = element('a', {
        href: `#${item.id}`, tabindex: 0, class: 'city-place-marker',
        'data-kind': item.dataset.kind, 'aria-label': `${number} ${title.textContent}，${kind}`,
      });
      if (label !== position) {
        link.append(element('line', { x1: position.x, y1: position.y, x2: label.x, y2: label.y }));
        link.append(element('circle', { class: 'city-place-dot', cx: position.x, cy: position.y, r: 3 }));
      }
      const hitArea = element('circle', { class: 'city-place-hit', cx: label.x, cy: label.y, r: 20 });
      const badge = element('circle', { class: 'city-place-badge', cx: label.x, cy: label.y, r: 13 });
      const name = element('text', { x: label.x, y: label.y });
      name.textContent = number;
      link.append(hitArea, badge, name);
      svg.append(link);

      const key = document.createElement('span');
      key.className = 'city-place-key';
      key.textContent = number;
      const tag = document.createElement('span');
      tag.className = 'city-place-kind';
      tag.textContent = kind;
      title.prepend(key);
      title.append(tag);
    }
  }

  document.querySelectorAll('[data-place-map]').forEach(render);
})();
