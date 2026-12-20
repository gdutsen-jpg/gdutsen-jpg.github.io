(() => {
  'use strict';

  const maps = globalThis.GomokuTravelMaps;
  if (!maps) return;

  const namespace = 'http://www.w3.org/2000/svg';
  const width = 540;
  const height = 340;
  const kinds = { popular: '热门', quiet: '小众' };
  const localViews = {
    HANGZHOU: '杭州市', ROME: '罗马', PRAGUE: '布拉格', BUDAPEST: '布达佩斯',
    KOR: '韩国', SEOUL: '首尔', BUSAN: '釜山', VAT: '梵蒂冈', SGP: '新加坡',
    'SZ-FUTIAN': '深圳福田区',
    'CQ-CENTRAL': '重庆中心城区',
    'CQ-YUZHONG-SHAPINGBA': '渝中区与沙坪坝区',
  };

  function element(name, attributes) {
    const node = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  function numberKey(number) {
    const key = document.createElement('span');
    key.className = 'city-place-key';
    key.textContent = number;
    return key;
  }

  function addLegend(svg, area, places, legendTitle) {
    const stage = document.createElement('div');
    stage.className = 'city-place-stage';
    const legend = document.createElement('div');
    legend.className = 'city-place-legend';
    legend.setAttribute('role', 'group');
    legend.setAttribute('aria-label', `${area}${legendTitle || '景点图例'}`);

    const heading = document.createElement('p');
    heading.className = 'city-place-legend-title';
    heading.textContent = `${area} · ${legendTitle || '景点图例'}`;
    const colors = document.createElement('ul');
    colors.className = 'city-place-legend-colors';
    colors.setAttribute('role', 'list');
    const presentKinds = new Set(places.map(({ item }) => item.dataset.kind));
    for (const [kind, name] of Object.entries(kinds)) {
      if (!presentKinds.has(kind)) continue;
      const entry = document.createElement('li');
      entry.dataset.kind = kind;
      entry.textContent = `${name}景点`;
      colors.append(entry);
    }

    const list = document.createElement('ol');
    list.className = 'city-place-legend-list';
    list.setAttribute('role', 'list');
    for (const { item, title, kind, target, number } of places) {
      const entry = document.createElement('li');
      entry.dataset.kind = item.dataset.kind;
      const link = document.createElement('a');
      const name = title.textContent.trim();
      const text = document.createElement('span');
      text.textContent = name;
      link.href = `#${target}`;
      link.setAttribute('aria-label', legendTitle ? `${number} ${name}` : `${number} ${name}，${kind}景点`);
      link.append(numberKey(number), text);
      entry.append(link);
      list.append(entry);
    }

    legend.append(heading);
    if (!legendTitle) legend.append(colors);
    legend.append(list);
    svg.before(stage);
    stage.append(svg, legend);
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
    const obstacles = [...others.filter(other => other !== point), ...placed];
    if (obstacles.every(other => Math.hypot(point.x - other.x, point.y - other.y) > 27)) {
      return point;
    }
    for (const distance of [26, 40, 54, 68, 82, 96, 110]) {
      for (const angle of [-45, 45, -135, 135, 0, 90, 180, 270]) {
        const radians = angle * Math.PI / 180;
        const x = point.x + distance * Math.cos(radians);
        const y = point.y + distance * Math.sin(radians);
        if (x < 24 || x > width - 32 || y < 39 || y > height - 24) continue;
        if (obstacles.every(other => Math.hypot(x - other.x, y - other.y) > 27)) {
          return { x, y };
        }
      }
    }
    return point;
  }

  function geographicPath(rings, project) {
    return rings.map(ring => {
      const points = ring.map(([longitude, latitude]) => {
        const { x, y } = project(longitude, latitude);
        return `${x.toFixed(6)} ${y.toFixed(6)}`;
      });
      return `M${points.join('L')}Z`;
    }).join('');
  }

  function addBoundarySource(section, boundary, prefix) {
    const note = section.querySelector('.city-place-note');
    if (!note || !boundary?.source) return;
    note.append(` ${prefix}${boundary.name}（`);
    const link = document.createElement('a');
    link.href = boundary.source.url;
    link.textContent = boundary.source.label;
    note.append(link, '）。');
  }

  function render(section) {
    const svg = section.querySelector('.city-place-svg');
    const code = section.dataset.placeMap;
    const local = localViews[code];
    const china = code.startsWith('CN-');
    const region = local ? null : (china ? maps.china : maps.world).regions.find(item => item.id === code);
    const items = [...section.querySelectorAll('.city-place-list > li[data-lat][data-lon]')];
    if (!svg || (!local && !region) || !items.length) return;

    const referenceLatitude = Number(items[0].dataset.lat) * Math.PI / 180;
    // Local maps use the same north-up projection for outlines and attractions.
    const projectLocal = (longitude, latitude) => ({ x: longitude * Math.cos(referenceLatitude), y: -latitude });
    const project = local ? projectLocal : china ? projectChina : projectWorld;
    const places = items.map((item, index) => ({
      item,
      title: item.querySelector('h3'),
      kind: kinds[item.dataset.kind],
      number: item.dataset.number || index + 1,
      target: item.dataset.target || item.id,
      location: project(Number(item.dataset.lon), Number(item.dataset.lat)),
    })).filter(({ target, title, kind, location }) => target && title && kind &&
      Number.isFinite(location.x) && Number.isFinite(location.y));
    if (!places.length) return;

    const legendTitle = section.dataset.legendTitle;
    addLegend(svg, local || region.name, places, legendTitle);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const base = element('g', { 'aria-hidden': 'true' });
    const boundary = local && globalThis.GomokuLocalOutlines?.[code];
    const rings = boundary?.rings ?? (local && globalThis.GomokuLocalCoastlines?.[code]);
    const outlinePath = rings?.length ? geographicPath(rings, project) : region?.path;
    const outline = outlinePath ? element('path', { d: outlinePath, class: 'city-place-outline' }) : null;
    if (outline) base.append(outline);
    const islands = globalThis.GomokuRegionalIslands?.[code];
    if (islands) {
      base.append(element('path', {
        d: geographicPath(islands.rings, project), class: 'city-place-outline city-place-islands',
      }));
    }
    addBoundarySource(section, boundary, '轮廓为');
    addBoundarySource(section, islands, '补绘');
    svg.append(base);
    svg.removeAttribute('hidden');

    const points = places.map(place => place.location);
    const bounds = [...points];
    if (base.childElementCount) {
      const boundsOfOutline = base.getBBox();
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

    if (local && !outline) {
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
    for (const [index, { item, title, kind, target, number }] of places.entries()) {
      const position = markers[index];
      const label = labelPosition(position, markers, labels);
      labels.push(label);
      const link = element('a', {
        href: `#${target}`, tabindex: 0, class: 'city-place-marker',
        'data-kind': item.dataset.kind, 'aria-label': legendTitle ? `${number} ${title.textContent}` : `${number} ${title.textContent}，${kind}`,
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

      const tag = document.createElement('span');
      tag.className = 'city-place-kind';
      tag.textContent = kind;
      title.prepend(numberKey(number));
      title.append(tag);
    }
  }

  document.querySelectorAll('[data-place-map]').forEach(render);
})();
