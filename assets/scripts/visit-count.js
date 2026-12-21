(() => {
  'use strict';

  const origins = new Set([
    'http://www.lifcoach.online',
    'https://www.lifcoach.online',
    'http://www.wzqls.online',
    'https://www.wzqls.online',
    'https://gdutsen-jpg.github.io',
  ]);
  if (!origins.has(location.origin) || navigator.onLine === false) return;

  const trigger = document.getElementById('visitor-stats-trigger');
  const dialog = document.getElementById('visitor-stats-dialog');
  const status = document.getElementById('visitor-stats-status');
  const values = document.getElementById('visitor-stats-values');
  if (!trigger || typeof dialog?.showModal !== 'function' || !status || !values) return;

  trigger.addEventListener('click', () => {
    if (!dialog.open) dialog.showModal();
  });
  trigger.hidden = false;

  async function loadVisitorStats() {
    try {
      const response = await fetch('https://gomoku-album-admin.gomoku-admin-sync-29856e6495364ba9b60860d816411c48.workers.dev/api/visits', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('Visitor stats request failed');
      const { visits, uniqueIps } = await response.json();
      if (![visits, uniqueIps].every(count => Number.isSafeInteger(count) && count >= 0)) {
        throw new Error('Visitor stats response is invalid');
      }
      const format = new Intl.NumberFormat('en');
      document.getElementById('visitor-page-views').textContent = format.format(visits);
      document.getElementById('visitor-unique-ips').textContent = format.format(uniqueIps);
      status.hidden = true;
      values.hidden = false;
    } catch {
      status.textContent = 'Visitor stats are unavailable right now.';
    }
  }

  loadVisitorStats();
})();
