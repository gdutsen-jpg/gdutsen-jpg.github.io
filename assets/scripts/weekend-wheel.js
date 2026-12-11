(() => {
  'use strict';

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = 2 * Math.PI;
  const palette = ['#edd9e6', '#f5e1d7', '#e3e9d8', '#dfe7f0', '#ede0ef', '#f4e9d6', '#e7e1ef'];
  const root = document.documentElement;
  const themeSource = document.querySelector('.album-wheels') ?? root;
  const canMix = window.CSS?.supports('color', 'color-mix(in srgb, white, black)');
  let colors;
  let colorKey;

  function readWheelColors() {
    const style = getComputedStyle(themeSource);
    const tint = style.getPropertyValue('--wheel-tint').trim();
    const base = style.getPropertyValue('--wheel-base').trim() || '#f3eef3';
    const divider = style.getPropertyValue('--wheel-divider').trim() || '#fffcfa';
    const label = style.getPropertyValue('--wheel-label').trim() || '#443344';
    const key = [tint, base, divider, label].join('|');
    if (key === colorKey) return false;
    colorKey = key;
    const sectors = canMix && tint
      ? palette.map(color => 'color-mix(in srgb, ' + color + ' 48%, ' + tint + ')')
      : palette;
    colors = { base, divider, label, sectors };
    return true;
  }

  readWheelColors();
  const wheelSettings = {
    activities: {
      name: 'Activity wheel',
      empty: 'No activities yet.',
      fallback: [],
    },
    cuisines: {
      name: 'Cuisine wheel',
      empty: 'No cuisines yet.',
      fallback: [
        '粤菜', '川菜', '湘菜', '江浙菜', '西北菜', '云贵菜', '东北菜', '火锅',
        '烧烤烤肉', '海鲜', '小吃简餐', '自助餐', '日式料理', '韩式料理', '东南亚菜', '西餐',
      ],
    },
    cafeterias: {
      name: 'Campus cafeteria wheel',
      empty: 'No cafeterias yet.',
      fallback: [],
    },
  };

  function setupSpinPower(button, meter, spin) {
    const maxHold = meter.max;
    let charge;

    function powerAt(time) {
      return Math.min(1, Math.max(0, (time - charge.startedAt) / maxHold));
    }

    function update(time) {
      if (!charge) return;
      meter.value = powerAt(time) * maxHold;
      charge.frame = requestAnimationFrame(update);
    }

    function finish(power) {
      if (!charge) return;
      const { frame, timer } = charge;
      charge = null;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      meter.value = (power ?? 0) * maxHold;
      if (power !== null) spin(power);
    }

    function start(kind, id) {
      if (charge || button.disabled) return false;
      meter.value = 0;
      charge = { kind, id, startedAt: performance.now() };
      charge.frame = requestAnimationFrame(update);
      charge.timer = setTimeout(() => finish(1), maxHold);
      return true;
    }

    function matches(kind, id) {
      return charge?.kind === kind && charge.id === id;
    }

    button.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0 && start('pointer', event.pointerId)) {
        button.setPointerCapture(event.pointerId);
      }
    });
    button.addEventListener('pointerup', event => {
      if (matches('pointer', event.pointerId)) finish(powerAt(performance.now()));
    });
    function cancelPointer(event) {
      if (matches('pointer', event.pointerId)) finish(null);
    }
    button.addEventListener('pointercancel', cancelPointer);
    button.addEventListener('lostpointercapture', cancelPointer);
    button.addEventListener('contextmenu', event => {
      if (charge?.kind === 'pointer') event.preventDefault();
    });

    const isSpinKey = event => event.key === ' ' || event.key === 'Enter';
    button.addEventListener('keydown', event => {
      if (!isSpinKey(event)) return;
      event.preventDefault();
      if (!event.repeat) start('key', event.key);
    });
    button.addEventListener('keyup', event => {
      if (!isSpinKey(event)) return;
      event.preventDefault();
      if (matches('key', event.key)) finish(powerAt(performance.now()));
    });
    button.addEventListener('blur', () => finish(null));
    window.addEventListener('blur', () => finish(null));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) finish(null);
    });
    button.addEventListener('click', event => {
      // Assistive technology can send a click without a pointer or held key.
      if (event.detail !== 0 || charge) return;
      meter.value = 0;
      spin(0);
    });
  }

  function setupWheel(wheel) {
    const kind = wheel.dataset.wheel || 'activities';
    const settings = wheelSettings[kind];
    const disc = wheel.querySelector('.weekend-dial canvas');
    const spin = wheel.querySelector('.weekend-play button');
    const result = wheel.querySelector('.weekend-play [role="status"]');
    if (!settings || !disc || !spin || !result) return;

    const context = disc.getContext('2d');
    const configured = globalThis.GomokuPublishedContent?.[kind];
    const entries = (Array.isArray(configured) ? configured : settings.fallback).flatMap(option => {
      const label = typeof option === 'string' ? option : option?.label;
      const weight = typeof option === 'string' ? 1 : option?.weight;
      if (typeof label !== 'string' || !label.trim() || !Number.isSafeInteger(weight) || weight < 1) return [];
      return [{ label: label.trim(), weight }];
    });
    const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
    let weightSoFar = 0;
    // The same boundaries determine the slice sizes, odds, and stopping angle.
    const sectors = entries.map(({ label, weight }) => {
      const start = weightSoFar / totalWeight;
      weightSoFar += weight;
      return { label, start, end: weightSoFar / totalWeight, chance: weight / totalWeight };
    });
    let rotation = 0;
    let animation = null;

    function fitLabel(text, width, fontSize) {
      const font = size => `600 ${size}px "Gomoku Pixel", "Microsoft YaHei", sans-serif`;
      context.font = font(fontSize);
      const measured = context.measureText(text).width;
      if (measured <= width) return text;

      context.font = font(Math.max(10, Math.floor(fontSize * width / measured)));
      if (context.measureText(text).width <= width) return text;

      let visible = '';
      for (const character of text) {
        if (context.measureText(visible + character + '…').width > width) break;
        visible += character;
      }
      return `${visible}…`;
    }

    function drawWheel() {
      const size = disc.clientWidth;
      if (!context || size < 4) return;

      const pixels = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
      if (disc.width !== pixels || disc.height !== pixels) {
        disc.width = pixels;
        disc.height = pixels;
      }
      context.setTransform(pixels / size, 0, 0, pixels / size, 0, 0);
      context.clearRect(0, 0, size, size);

      const center = size / 2;
      const radius = center - 1;
      context.beginPath();
      context.arc(center, center, radius, 0, fullTurn);
      context.fillStyle = colors.base;
      context.fill();

      const fontSize = Math.max(11, Math.min(17, radius * 0.105));

      sectors.forEach((sector, index) => {
        const start = -Math.PI / 2 + fullTurn * sector.start;
        const end = -Math.PI / 2 + fullTurn * sector.end;
        context.beginPath();
        context.moveTo(center, center);
        context.arc(center, center, radius, start, end);
        context.closePath();
        context.fillStyle = colors.sectors[index % colors.sectors.length];
        context.fill();

        if (sectors.length > 1) {
          context.lineWidth = 1;
          context.strokeStyle = colors.divider;
          context.stroke();
        }

        if (sectors.length > 1 && (end - start) * radius * 0.57 < fontSize + 2) return;

        const mid = (start + end) / 2;
        const upsideDown = Math.cos(mid) < 0;
        context.save();
        context.translate(center, center);
        context.rotate(mid + (upsideDown ? Math.PI : 0));
        context.fillStyle = colors.label;
        context.textAlign = upsideDown ? 'left' : 'right';
        context.textBaseline = 'middle';
        const inset = radius * 0.88 * (upsideDown ? -1 : 1);
        const label = fitLabel(sector.label, radius * 0.66, fontSize);
        context.fillText(label, inset, 0);
        context.restore();
      });
    }

    function showSelection(option, degrees) {
      rotation = degrees;
      disc.style.transform = `rotate(${degrees}deg)`;
      spin.disabled = false;
      result.textContent = `Selected: ${option}`;
    }

    function spinWheel(power) {
      if (animation || !sectors.length) return;
      const roll = Math.random();
      const { label, start, end } = sectors.find(sector => roll < sector.end);
      // Bring the selected sector's midpoint to the stationary top pointer.
      const destination = 360 - (start + end) * 180;
      if (motionPreference.matches || typeof disc.animate !== 'function') {
        showSelection(label, destination);
        return;
      }

      const distance = (destination - rotation + 360) % 360;
      const turns = power === undefined ? 4 : 2 + Math.round(power * 5);
      const duration = power === undefined ? 3000 : 1500 + Math.round(power * 2600);
      const currentSpin = disc.animate([
        { transform: `rotate(${rotation}deg)` },
        { transform: `rotate(${rotation + turns * 360 + distance}deg)` },
      ], { duration, easing: 'cubic-bezier(.16,.72,.18,1)', fill: 'forwards' });
      animation = currentSpin;
      spin.disabled = true;
      result.textContent = 'Spinning…';

      currentSpin.finished.then(() => {
        if (animation !== currentSpin) return;
        animation = null;
        showSelection(label, destination);
        currentSpin.cancel();
      }, () => {
        if (animation !== currentSpin) return;
        animation = null;
        spin.disabled = false;
        result.textContent = '';
      });
    }

    if (sectors.length) {
      const hasUnequalOdds = entries.some(entry => entry.weight !== entries[0].weight);
      const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
      const labels = sectors.map(({ label, chance }) => (
        hasUnequalOdds ? label + ' (' + percent.format(chance) + ')' : label
      ));
      disc.setAttribute('aria-label', settings.name + ': ' + labels.join(', '));
    }
    spin.disabled = sectors.length === 0;
    result.textContent = sectors.length ? '' : settings.empty;
    const meter = wheel.querySelector('#cafeteria-power');
    if (meter) setupSpinPower(spin, meter, spinWheel);
    else spin.addEventListener('click', () => spinWheel());
    drawWheel();
    if (document.fonts) document.fonts.ready.then(drawWheel);
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(drawWheel).observe(disc);
    } else {
      window.addEventListener('resize', drawWheel);
    }
    return drawWheel;
  }

  const redraws = Array.from(document.querySelectorAll('.weekend-wheel'), setupWheel).filter(Boolean);
  if (!redraws.length) return;

  const themeProperties = new Set(['--daylight-paper', '--daylight-tint']);
  const transitioning = new Set();
  let themeFrame = 0;
  let lastRead = -Infinity;

  function queueThemeRedraw() {
    if (!themeFrame) themeFrame = requestAnimationFrame(refreshTheme);
  }

  function refreshTheme(time) {
    themeFrame = 0;
    // The page interpolates daylight colors over 18 seconds. A few samples
    // per second are enough to catch the visible palette changes.
    if (!transitioning.size || time - lastRead >= 125) {
      lastRead = time;
      if (readWheelColors()) redraws.forEach(draw => draw());
    }
    if (transitioning.size) queueThemeRedraw();
  }

  function daylightTransition(event) {
    if (event.target !== root || !themeProperties.has(event.propertyName)) return;
    if (event.type === 'transitionrun') transitioning.add(event.propertyName);
    else transitioning.delete(event.propertyName);
    queueThemeRedraw();
  }

  root.addEventListener('transitionrun', daylightTransition);
  root.addEventListener('transitionend', daylightTransition);
  root.addEventListener('transitioncancel', daylightTransition);
  // Reduced-motion transitions apply the final colors immediately.
  new MutationObserver(queueThemeRedraw).observe(root, { attributes: true, attributeFilter: ['style'] });
})();
