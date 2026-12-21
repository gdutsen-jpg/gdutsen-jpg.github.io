(() => {
  'use strict';

  const storageKey = 'wzqls-style-measurements-v1';
  const defaults = { height: 179, weight: 75, waist: 84, hips: 103, ratio: 0.82 };
  const labels = { height: '身高', weight: '体重', waist: '腰围', hips: '臀围', ratio: '腰臀比' };
  const keys = Object.keys(defaults);
  const dimensions = keys.filter(key => key !== 'ratio');

  const body = document.getElementById('studio-model-body');
  const head = document.getElementById('studio-model-head');
  const hats = document.getElementById('studio-model-hats');
  const outlines = Array.from(body.querySelectorAll('path'), path => ({
    path, original: path.getAttribute('d')
  }));

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function render({ height, weight, waist, hips }) {
    // Keep the soles on the floor and the head round as the body grows.
    const vertical = clamp(1 + (height - defaults.height) / 150, .67, 1.16);
    const lift = (1 - vertical) * 204;
    head.setAttribute('transform', `translate(0 ${lift})`);
    hats?.setAttribute('transform', `translate(0 ${lift})`);
    body.setAttribute('transform', `translate(0 304) scale(1 ${vertical}) translate(0 -304)`);

    const build = clamp(Math.sqrt(weight / defaults.weight * defaults.height / height), .76, 1.26);
    const waistScale = clamp(.65 * (waist / defaults.waist - 1) + .65 * (build - 1) + 1, .73, 1.32);
    const hipScale = clamp(.65 * (hips / defaults.hips - 1) + .65 * (build - 1) + 1, .77, 1.32);
    const legScale = .58 * build + .42 * hipScale;
    const widths = [
      [100, 1], [132, build], [172, waistScale], [208, hipScale],
      [248, legScale], [282, .6 + .4 * legScale], [304, 1]
    ];

    // The body uses absolute SVG x,y pairs. Deform all layers from their original
    // points so seams, skin and hidden garment variants stay aligned after edits.
    function adjustPoint(pair, x, y) {
      if (y <= 100 || y >= 304) return pair;
      const index = widths.findIndex(([level]) => level >= y);
      const [from, a] = widths[index - 1];
      const [to, b] = widths[index];
      const scale = a + (b - a) * (y - from) / (to - from);
      const adjusted = 108 + (x - 108) * scale;
      return Number(adjusted.toFixed(2)) + ',' + y;
    }

    for (const { path, original } of outlines) {
      path.setAttribute('d', original.replace(/([\d.]+),([\d.]+)/g, adjustPoint));
    }
  }

  function initStyleMeasurements() {
    const fields = Object.fromEntries(keys.map(key => [key, document.getElementById('fit-' + key)]));
    const reset = document.getElementById('fit-reset');
    const status = document.getElementById('fit-status');
    if (!reset || !status || keys.some(key => !fields[key])) return;

    function inRange(key, value) {
      const { min, max } = fields[key];
      return Number.isFinite(value)
        && (min === '' || value >= Number(min))
        && (max === '' || value <= Number(max));
    }

    function ratioFor({ waist, hips }) {
      return Number((waist / hips).toFixed(2));
    }

    function load() {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey));
        if (stored && dimensions.every(key => inRange(key, stored[key]))) {
          const ratio = inRange('ratio', stored.ratio)
            && Number((stored.ratio * stored.hips).toFixed(1)) === stored.waist
            ? stored.ratio
            : ratioFor(stored);
          if (inRange('ratio', ratio)) {
            return { height: stored.height, weight: stored.weight, waist: stored.waist, hips: stored.hips, ratio };
          }
        }
      } catch {
        // Browser storage is optional. The inputs still work for this visit.
      }
      return { ...defaults };
    }

    let current = load();

    function showRatio(measurements) {
      const { ratio } = measurements;
      fields.ratio.value = ratio === ratioFor(measurements) ? ratio.toFixed(2) : ratio;
    }

    function showValues(measurements) {
      for (const key of dimensions) fields[key].value = measurements[key];
      showRatio(measurements);
    }

    function reportInvalid(key, prefix = '') {
      const { min, max } = fields[key];
      status.textContent = `${prefix}${labels[key]}需在 ${min}–${max} 之间。`;
    }

    function commit(measurements, message) {
      current = measurements;
      render({ ...current });
      try {
        localStorage.setItem(storageKey, JSON.stringify(current));
        status.textContent = message;
      } catch {
        status.textContent = '已更新。这次更改只在当前页面有效。';
      }
    }

    function update(source) {
      const next = Object.fromEntries(dimensions.map(key => [key, fields[key].valueAsNumber]));
      if (source === 'ratio') {
        next.ratio = fields.ratio.valueAsNumber;
        if (!inRange('ratio', next.ratio)) return reportInvalid('ratio');
        if (!inRange('hips', next.hips)) return reportInvalid('hips');
        next.waist = Number((next.ratio * next.hips).toFixed(1));
      }

      for (const key of dimensions) {
        if (!inRange(key, next[key])) return reportInvalid(key, source === 'ratio' && key === 'waist' ? '换算后，' : '');
      }

      if (source === 'ratio') {
        fields.waist.value = next.waist.toFixed(1);
      } else {
        const shapeChanged = next.waist !== current.waist || next.hips !== current.hips;
        next.ratio = shapeChanged ? ratioFor(next) : current.ratio;
        if (shapeChanged || fields.ratio.valueAsNumber !== next.ratio) showRatio(next);
        if (!inRange('ratio', next.ratio)) return reportInvalid('ratio', '按当前腰围和臀围计算，');
      }

      commit(next, '');
    }

    for (const key of keys) fields[key].addEventListener('input', () => update(key));
    reset.addEventListener('click', event => {
      event.preventDefault();
      const measurements = { ...defaults };
      showValues(measurements);
      commit(measurements, '已恢复默认测量值。');
    });

    showValues(current);
    render({ ...current });
  }
  initStyleMeasurements();
})();
