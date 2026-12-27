(() => {
  const map = document.getElementById('people-map');
  const canvas = map.querySelector('.people-edges');
  const nodes = new Map(Array.from(map.querySelectorAll('[data-person]'), node => [node.dataset.person, node]));
  const smallViewport = window.matchMedia('(max-width: 720px)');
  const subject = 'wzhong';
  let current = subject;
  let frame;

  function drawEdges() {
    const area = map.getBoundingClientRect();
    canvas.setAttribute('viewBox', '0 0 ' + area.width + ' ' + area.height);
    const compact = smallViewport.matches;
    const center = nodes.get(subject).getBoundingClientRect();
    const edges = [];

    for (const [id, node] of nodes) {
      if (id === subject) continue;
      const target = node.getBoundingClientRect();
      const targetX = target.left - area.left;
      const targetY = target.top - area.top + target.height / 2;
      let path;

      if (compact) {
        const startX = center.left - area.left + center.width / 2;
        const startY = center.bottom - area.top;
        const bendX = targetX - 17;
        const bendY = startY + 7;
        path = 'M ' + startX + ' ' + startY + ' V ' + bendY + ' H ' + bendX + ' V ' + targetY + ' H ' + targetX;
      } else {
        const left = target.right < center.left;
        const startX = (left ? center.left : center.right) - area.left;
        const startY = center.top - area.top + center.height / 2;
        const endX = (left ? target.right : target.left) - area.left;
        const bend = (startX + endX) / 2;
        path = 'M ' + startX + ' ' + startY + ' C ' + bend + ' ' + startY + ' ' + bend + ' ' + targetY + ' ' + endX + ' ' + targetY;
      }

      const edge = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const category = node.closest('.people-primary') ? 'primary' : 'junior';
      const active = id === current;
      edge.setAttribute('class', 'people-edge people-' + category + '-edge' + (active ? ' active' : ''));
      edge.setAttribute('d', path);
      edges.push(edge);
    }

    canvas.replaceChildren(...edges);
  }

  function scheduleDraw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(drawEdges);
  }

  function selectPerson(id, focus) {
    current = id;
    for (const [person, node] of nodes) {
      const selected = person === id;
      if (selected) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
      const biography = document.getElementById('bio-' + person);
      biography.hidden = !selected;
      if (selected && focus) {
        biography.focus({ preventScroll: true });
        biography.scrollIntoView({ block: 'nearest' });
      }
    }
    scheduleDraw();
  }

  const fromHash = () => location.hash.slice('#bio-'.length);
  map.addEventListener('click', event => {
    const node = event.target.closest('[data-person]');
    if (!node || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectPerson(node.dataset.person, true);
  });

  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#bio-') && nodes.has(fromHash())) selectPerson(fromHash(), true);
  });

  const initial = location.hash.startsWith('#bio-') && nodes.has(fromHash()) ? fromHash() : subject;
  selectPerson(initial, false);
  const observer = new ResizeObserver(scheduleDraw);
  observer.observe(map);
  nodes.forEach(node => observer.observe(node));
})();
