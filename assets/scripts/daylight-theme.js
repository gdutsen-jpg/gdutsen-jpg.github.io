(() => {
  const root = document.documentElement;
  const neutralPaper = [253, 252, 251];
  const overnight = [[168, 151, 205], [91, 71, 123]];
  // Each stop gives the local hour, the petal color, and a darker matching accent.
  const palette = [
    [0, ...overnight],
    [3, [196, 160, 211], [105, 70, 124]],
    [6, [232, 160, 193], [134, 65, 101]],
    [8, [237, 153, 145], [141, 66, 58]],
    [10, [245, 176, 119], [132, 76, 36]],
    [12, [242, 211, 112], [116, 88, 28]],
    [14, [184, 207, 119], [76, 101, 39]],
    [16, [127, 192, 156], [48, 104, 76]],
    [18.5, [115, 178, 215], [43, 94, 126]],
    [21, [129, 148, 211], [66, 82, 137]],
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

  function applyDaylight() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const nextIndex = palette.findIndex(([at]) => at > hour);
    const [start, petal, accent] = palette[nextIndex - 1];
    const [end, nextPetal, nextAccent] = palette[nextIndex];
    const fraction = (hour - start) / (end - start);
    const currentPetal = mixColors(petal, nextPetal, fraction);
    root.style.setProperty('--daylight-paper', cssColor(mixColors(neutralPaper, currentPetal, .09)));
    root.style.setProperty('--daylight-tint', cssColor(mixColors(neutralPaper, currentPetal, .38)));
    root.style.setProperty('--daylight-accent', cssColor(mixColors(accent, nextAccent, fraction)));
    showDaylightProgress(now, hour);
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
