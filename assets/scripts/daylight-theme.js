(() => {
  const root = document.documentElement;
  // Local clock hours paired with paper, tint, and an accent of the same color family.
  const overnight = [[248, 247, 252], [221, 218, 239], [89, 78, 119]];
  const palette = [
    [0, ...overnight],
    [6, [251, 247, 249], [237, 217, 227], [125, 75, 97]],
    [10, [252, 250, 244], [238, 226, 207], [119, 86, 51]],
    [12, [249, 250, 245.5], [225.5, 228.5, 214], [76, 102, 76]],
    [14, [246, 250, 247], [213, 231, 221], [62, 100, 77]],
    [15.5, [248.25, 248.875, 247.375], [222.375, 224.25, 221.75], [66, 98, 76]],
    [18, [252, 247, 248], [238, 213, 223], [121, 76, 98]],
    [22, ...overnight],
    [24, ...overnight],
  ];

  const bar = document.getElementById('daylight-bar');
  const progress = document.getElementById('daylight-progress');
  const localTime = document.getElementById('daylight-time');

  if (bar) {
    const stops = palette.map(([hour, , tint]) => (
      'rgb(' + tint.join(', ') + ') ' + (hour / 24 * 100).toFixed(4) + '%'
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

  function colorBetween(from, to, fraction) {
    const channels = from.map((value, index) => (
      value + (to[index] - value) * fraction
    ).toFixed(2));
    return `rgb(${channels.join(', ')})`;
  }

  function applyDaylight() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const nextIndex = palette.findIndex(([at]) => at > hour);
    const [start, paper, tint, accent] = palette[nextIndex - 1];
    const [end, nextPaper, nextTint, nextAccent] = palette[nextIndex];
    const fraction = (hour - start) / (end - start);
    root.style.setProperty('--daylight-paper', colorBetween(paper, nextPaper, fraction));
    root.style.setProperty('--daylight-tint', colorBetween(tint, nextTint, fraction));
    root.style.setProperty('--daylight-accent', colorBetween(accent, nextAccent, fraction));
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
