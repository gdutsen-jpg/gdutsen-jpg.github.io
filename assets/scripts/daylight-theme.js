(() => {
  const root = document.documentElement;
  const neutralPaper = [253, 252, 251];
  const overnight = [[168, 151, 205], [91, 71, 123]];
  // Each stop gives the local hour, the petal color, and a darker matching accent.
  const palette = [
    [0, ...overnight],
    [3, [129, 148, 211], [66, 82, 137]],
    [5.5, [115, 178, 215], [43, 94, 126]],
    [8, [127, 192, 156], [48, 104, 76]],
    [10, [184, 207, 119], [76, 101, 39]],
    [12, [242, 211, 112], [116, 88, 28]],
    [14, [245, 176, 119], [132, 76, 36]],
    [16, [237, 153, 145], [141, 66, 58]],
    [18, [232, 160, 193], [134, 65, 101]],
    [21, [196, 160, 211], [105, 70, 124]],
    [24, ...overnight],
  ];

  const bar = document.getElementById('daylight-bar');
  const progress = document.getElementById('daylight-progress');
  const localTime = document.getElementById('daylight-time');

  if (bar) {
    const stops = palette.map(([hour, petal]) => (
      cssColor(petal) + ' ' + (hour / 24 * 100).toFixed(4) + '%'
    ));
    bar.style.setProperty('--daylight-cycle', 'linear-gradient(to right, ' + stops.join(', ') + ')');
  }

  function showDaylightProgress(now, hour) {
    if (!bar || !progress || !localTime) return;
    const percentage = hour / 24 * 100;
    const clock = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, '0')).join(':');
    bar.style.setProperty('--daylight-position', percentage.toFixed(4) + '%');
    progress.setAttribute('aria-valuenow', String(Math.round(percentage)));
    progress.setAttribute('aria-valuetext', clock + ' local time');
    if (clock !== localTime.textContent) {
      localTime.dateTime = clock;
      localTime.textContent = clock;
    }
  }

  function mixColors(from, to, fraction) {
    return from.map((value, index) => value + (to[index] - value) * fraction);
  }

  function cssColor(channels) {
    return 'rgb(' + channels.map(value => value.toFixed(2)).join(', ') + ')';
  }

  let favicon;
  let faviconContext;
  let lastFaviconColors;

  function drawFaviconNeedle(context, tipX, tipY, color) {
    context.beginPath();
    context.moveTo(tipX, tipY);
    context.lineTo(13.25, 13.25);
    context.lineTo(18.75, 18.75);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }

  function showFavicon(accent, petal) {
    const background = cssColor(accent.map(Math.round));
    const ring = cssColor(mixColors(accent, petal, .68).map(Math.round));
    const iconColors = background + ' ' + ring;
    if (iconColors === lastFaviconColors) return;

    if (!faviconContext) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 48;
      faviconContext = canvas.getContext('2d');
      if (!faviconContext) return;
      faviconContext.scale(1.5, 1.5);
    }

    const context = faviconContext;
    context.clearRect(0, 0, 32, 32);
    context.beginPath();
    context.moveTo(7.2, .9);
    context.arcTo(31.1, .9, 31.1, 31.1, 6.3);
    context.arcTo(31.1, 31.1, .9, 31.1, 6.3);
    context.arcTo(.9, 31.1, .9, .9, 6.3);
    context.arcTo(.9, .9, 31.1, .9, 6.3);
    context.closePath();
    context.fillStyle = background;
    context.fill();

    context.beginPath();
    context.arc(16, 16, 11.1, 0, 2 * Math.PI);
    context.strokeStyle = ring;
    context.lineWidth = 1.64;
    context.stroke();
    drawFaviconNeedle(context, 9.2, 22.8, '#e1b468');
    drawFaviconNeedle(context, 22.8, 9.2, '#fff6df');

    if (!favicon) {
      favicon = document.querySelector('link[rel~="icon"]') || document.createElement('link');
      favicon.rel = 'icon';
      favicon.type = 'image/png';
      favicon.sizes = '48x48';
    }
    favicon.href = context.canvas.toDataURL('image/png');
    if (!favicon.isConnected) document.head.append(favicon);
    lastFaviconColors = iconColors;
  }

  function applyDaylight() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const nextIndex = palette.findIndex(([at]) => at > hour);
    const [start, petal, accent] = palette[nextIndex - 1];
    const [end, nextPetal, nextAccent] = palette[nextIndex];
    const fraction = (hour - start) / (end - start);
    const currentPetal = mixColors(petal, nextPetal, fraction);
    const currentAccent = mixColors(accent, nextAccent, fraction);
    root.style.setProperty('--daylight-paper', cssColor(mixColors(neutralPaper, currentPetal, .09)));
    root.style.setProperty('--daylight-tint', cssColor(mixColors(neutralPaper, currentPetal, .38)));
    root.style.setProperty('--daylight-accent', cssColor(currentAccent));
    showDaylightProgress(now, hour);
    showFavicon(currentAccent, currentPetal);
  }

  let timer;
  function syncDaylight() {
    clearInterval(timer);
    applyDaylight();
    if (!document.hidden) timer = setInterval(applyDaylight, 20_000);
  }

  syncDaylight();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('daylight-ready')));
  }
  document.addEventListener('visibilitychange', syncDaylight);
  window.addEventListener('pageshow', syncDaylight);
  window.addEventListener('pagehide', () => clearInterval(timer));
})();
