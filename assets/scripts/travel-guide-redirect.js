(() => {
  'use strict';

  const link = document.querySelector('[data-guide-redirect]');
  if (!link) return;

  const destination = new URL(link.href);
  destination.search = window.location.search;
  let fragment = window.location.hash.slice(1);
  const city = link.dataset.guideCity;
  if (fragment === 'sights' && link.dataset.guideSights) fragment = link.dataset.guideSights;
  if (city && fragment) {
    const timelineAnchors = city === 'seoul' ? ['early', 'modern-era', 'today'] : ['port', 'wartime', 'screen'];
    if (timelineAnchors.includes(fragment)) fragment = `${city}-${fragment}`;
    else if (fragment.startsWith('place-') && !fragment.startsWith(`place-${city}-`)) {
      fragment = `place-${city}-${fragment.slice('place-'.length)}`;
    }
  }
  if (fragment) destination.hash = fragment;
  window.location.replace(destination);
})();
