(() => {
  'use strict';

  const countdown = document.getElementById('birthday-days');
  const dateLabel = document.getElementById('birthday-date');
  if (!countdown || !dateLabel) return;

  const localDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric',
  });
  const birthdayDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', weekday: 'short',
  });

  function dateFields(formatter, date) {
    return Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
  }

  function renderBirthday() {
    const { year, month, day } = dateFields(localDate, new Date());
    const today = Date.UTC(Number(year), Number(month) - 1, Number(day));
    let target = Date.UTC(Number(year), 11, 17);
    if (target < today) target = Date.UTC(Number(year) + 1, 11, 17);

    const remaining = (target - today) / 86_400_000;
    const date = dateFields(birthdayDate, target);
    const message = remaining === 0 ? 'Happy Birthday!' : remaining + (remaining === 1 ? ' day to go' : ' days to go');
    const label = date.month + ' ' + date.day + ' · ' + date.weekday;
    if (countdown.textContent !== message) countdown.textContent = message;
    if (dateLabel.textContent !== label) dateLabel.textContent = label;
    dateLabel.dateTime = new Date(target).toISOString().slice(0, 10);
  }

  renderBirthday();
  setInterval(renderBirthday, 60_000);
  window.addEventListener('pageshow', renderBirthday);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) renderBirthday();
  });
})();
