(() => {
  'use strict';

  const countdown = document.getElementById('birthday-days');
  const dateLabel = document.getElementById('birthday-date');
  const switchButton = document.getElementById('birthday-switch');
  if (!countdown || !dateLabel || !switchButton) return;

  const birthdays = [
    { month: 12, day: 17 },
    { month: 4, day: 25 },
  ];
  let selected = 0;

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
    const birthday = birthdays[selected];
    const today = Date.UTC(Number(year), Number(month) - 1, Number(day));
    let target = Date.UTC(Number(year), birthday.month - 1, birthday.day);
    if (target < today) target = Date.UTC(Number(year) + 1, birthday.month - 1, birthday.day);

    const remaining = (target - today) / 86_400_000;
    const date = dateFields(birthdayDate, target);
    const message = remaining === 0 ? 'Happy Birthday!' : remaining + (remaining === 1 ? ' day to go' : ' days to go');
    const label = date.month + ' ' + date.day + ' · ' + date.weekday;
    if (countdown.textContent !== message) countdown.textContent = message;
    if (dateLabel.textContent !== label) dateLabel.textContent = label;
    dateLabel.dateTime = new Date(target).toISOString().slice(0, 10);
  }

  switchButton.addEventListener('click', () => {
    selected = 1 - selected;
    renderBirthday();
  });

  renderBirthday();
  setInterval(renderBirthday, 60_000);
  window.addEventListener('pageshow', renderBirthday);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) renderBirthday();
  });
})();
