(() => {
  'use strict';

  const root = document.getElementById('album-games');
  if (!root) return;
  const byId = id => document.getElementById(id);
  const apiOrigin = 'https://gomoku-album-admin.gomoku-admin-sync-29856e6495364ba9b60860d816411c48.workers.dev';
  const publishedOrigins = new Set([
    'http://www.lifcoach.online',
    'https://www.lifcoach.online',
    'http://www.wzqls.online',
    'https://www.wzqls.online',
    'https://gdutsen-jpg.github.io',
  ]);
  const storageKey = 'gomoku-album-game';
  const pendingKey = storageKey + '-joining';
  const roomPattern = /^[0-9a-f]{24}$/;
  const secretPattern = /^[0-9a-f]{48}$/;

  const entrance = byId('album-game-start');
  const joinForm = byId('album-game-join-form');
  const joinInput = byId('album-game-join-input');
  const joinSubmit = byId('album-game-join-submit');
  const joinStatus = byId('album-game-join-status');
  const message = byId('album-game-message');
  const roomPanel = byId('album-game-room');
  const roomTitle = byId('album-game-name');
  const note = byId('album-game-status');
  const invitePanel = byId('album-game-invite');
  const inviteLink = byId('album-game-link');
  const inviteCode = byId('album-game-code');
  const copy = byId('album-game-copy');
  const copyCode = byId('album-game-copy-code');
  const board = byId('album-gomoku-board');
  const drawing = byId('album-draw-game');
  const word = byId('album-draw-word');
  const canvas = byId('album-draw-canvas');
  const drawTools = byId('album-draw-tools');
  const guessForm = byId('album-draw-form');
  const guessInput = byId('album-draw-guess');
  const guesses = byId('album-draw-guesses');
  const next = byId('album-game-next');
  const startButtons = Array.from(root.querySelectorAll('[data-game-create]'));
  const startLabels = startButtons.map(button => button.textContent);
  const drawButtons = Array.from(drawTools.querySelectorAll('button'));
  const canvasContext = canvas.getContext('2d');
  const points = [];
  const boardSize = 15;
  const center = 112;
  let room;
  let state;
  let starting;
  let busy = false;
  let timer;
  let pollSession;
  let pollingError = false;
  let pointer;
  let pencil = [];
  let strokeQueue = [];
  let paintFrame;

  function setMessage(text = '') {
    message.hidden = !text;
    message.textContent = text;
  }

  function setJoinStatus(text = '') {
    joinStatus.hidden = !text;
    joinStatus.textContent = text;
  }

  function stored(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function remember(key, value) {
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {
      // The current session can still play when browser storage is disabled.
    }
  }

  if (!publishedOrigins.has(location.origin)) {
    startButtons.forEach(button => { button.disabled = true; });
    joinSubmit.disabled = true;
    joinInput.disabled = true;
    setMessage('Online rooms are available on the published album.');
    return;
  }

  function randomSecret() {
    return Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function send(operation, payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const result = await fetch(apiOrigin + '/api/games/' + operation, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload),
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal,
      });
      const packet = await result.json().catch(() => null);
      if (!result.ok) {
        const error = new Error(packet?.error || 'The game room is unavailable.');
        error.status = result.status;
        throw error;
      }
      if (!packet) throw new Error('Invalid game server response.');
      return packet;
    } finally {
      clearTimeout(timeout);
    }
  }

  function roomCode(link) {
    return link.room + '.' + link.invite;
  }

  function inviteURL() {
    const url = new URL(location.pathname, location.origin);
    url.hash = 'games=' + roomCode(room);
    return url.toString();
  }

  function invitation(text = location.hash) {
    const pattern = /^(?:#?games=)?([0-9a-f]{24})\.([0-9a-f]{48})$/i;
    const value = text.trim();
    let match = pattern.exec(value);
    if (!match) {
      try {
        const url = new URL(value);
        if (url.protocol === 'http:' || url.protocol === 'https:') match = pattern.exec(url.hash);
      } catch {
        return null;
      }
    }
    return match ? { room: match[1].toLowerCase(), invite: match[2].toLowerCase() } : null;
  }

  function handleError(error) {
    if (error.status === 403 || error.status === 404) {
      leave();
    }
    setMessage(error.status ? error.message : 'Connection interrupted. Please try again.');
  }

  function leave() {
    clearTimeout(timer);
    room = null;
    state = null;
    busy = false;
    pollingError = false;
    pointer = null;
    pencil = [];
    strokeQueue = [];
    remember(storageKey, null);
    if (invitation()) history.replaceState(null, '', '#album-games');
    render();
    setMessage();
    setJoinStatus();
  }

  function schedulePoll() {
    clearTimeout(timer);
    if (room && !document.hidden) timer = setTimeout(refresh, state?.guestJoined ? 1400 : 2200);
  }

  async function refresh() {
    const current = room;
    if (!current || pollSession === current) return;
    pollSession = current;
    try {
      const nextState = await send('state', { room: room.room, token: room.token, version: state?.version });
      if (room === current) {
        accept(nextState.state);
        if (pollingError) setMessage();
        pollingError = false;
      }
    } catch (error) {
      if (room === current) {
        pollingError = true;
        handleError(error);
      }
    } finally {
      if (pollSession === current) pollSession = null;
      if (room === current) schedulePoll();
    }
  }

  function accept(incoming) {
    if (!incoming || (state && incoming.version < state.version)) return;
    if (state?.round !== incoming.round) {
      pencil = [];
      pointer = null;
      strokeQueue = [];
      guessInput.value = '';
    }
    state = incoming;
    render();
  }

  function setRoom(credentials, incoming, scroll) {
    room = credentials;
    state = null;
    busy = false;
    pollingError = false;
    remember(storageKey, credentials);
    if (invitation()) history.replaceState(null, '', '#album-games');
    accept(incoming);
    if (scroll) root.scrollIntoView({ block: 'start' });
    schedulePoll();
  }

  async function create(game) {
    if (starting) return;
    starting = game;
    setMessage('Creating room…');
    render();
    try {
      const { room: id, token, invite, state: initial } = await send('create', { game });
      setRoom({ room: id, token, invite }, initial, false);
      setMessage();
    } catch (error) {
      setMessage(error.status ? error.message : 'Could not connect to the game server. Tap Start again to retry.');
    } finally {
      starting = null;
      render();
    }
  }

  async function openInvitation(link) {
    if (starting) return;
    if (room?.room === link.room) {
      history.replaceState(null, '', '#album-games');
      root.scrollIntoView({ block: 'start' });
      setMessage('This is your current room. Share its link or code with your partner.');
      return;
    }
    const previous = stored(pendingKey);
    const token = previous?.room === link.room && secretPattern.test(previous.token)
      ? previous.token
      : randomSecret();
    starting = 'join';
    remember(pendingKey, { room: link.room, token });
    joinInput.value = roomCode(link);
    joinInput.removeAttribute('aria-invalid');
    setJoinStatus('Joining…');
    setMessage('Joining your partner’s room…');
    root.scrollIntoView({ block: 'start' });
    render();
    try {
      const { state: initial } = await send('join', { ...link, token });
      remember(pendingKey, null);
      setRoom({ room: link.room, token }, initial, true);
      setMessage();
      setJoinStatus();
      joinInput.value = '';
    } catch (error) {
      const retry = !error.status || error.status >= 500 || [408, 425, 429].includes(error.status);
      if (!retry) remember(pendingKey, null);
      const message = retry ? 'Could not join right now. Tap Join room to retry.' : error.message;
      setMessage(message);
      setJoinStatus(message);
    } finally {
      starting = null;
      render();
    }
  }

  async function action(name, detail = {}, actionId = randomSecret()) {
    if (!room || !state || busy) return false;
    busy = true;
    const current = room;
    const payload = { room: room.room, token: room.token, round: state.round, actionId, action: name, ...detail };
    setMessage();
    render();
    try {
      let packet;
      try {
        packet = await send('action', payload);
      } catch (error) {
        if (error.status) throw error;
        packet = await send('action', payload);
      }
      if (room !== current) return false;
      accept(packet.state);
      return true;
    } catch (error) {
      if (room === current) handleError(error);
      return false;
    } finally {
      if (room === current) {
        busy = false;
        render();
      }
    }
  }

  function canPlace(index) {
    return !busy && state?.game === 'gomoku' && state.guestJoined && state.phase === 'playing' &&
      state.turn === state.seat && !state.board[index];
  }

  function setupBoard() {
    const fragment = document.createDocumentFragment();
    for (let position = 0; position < boardSize * boardSize; position += 1) {
      const point = document.createElement('button');
      point.type = 'button';
      point.className = 'album-game-point';
      point.dataset.position = position;
      point.tabIndex = position === center ? 0 : -1;
      fragment.append(point);
      points.push(point);
    }
    board.append(fragment);
  }

  function renderBoard() {
    if (!points.length) setupBoard();
    points.forEach((point, index) => {
      const value = state.board[index];
      point.dataset.piece = value;
      const name = value === 1 ? 'black stone' : value === 2 ? 'white stone' : 'empty';
      point.setAttribute('aria-label', 'Row ' + (Math.floor(index / boardSize) + 1) + ', column ' + (index % boardSize + 1) + ', ' + name);
      point.setAttribute('aria-disabled', String(!canPlace(index)));
      point.classList.toggle('is-win', state.line.includes(index));
    });
  }

  function drawLine(points, color) {
    if (!points.length) return;
    const x = value => value * canvas.width / 1000;
    const y = value => value * canvas.height / 1000;
    canvasContext.strokeStyle = color;
    canvasContext.fillStyle = color;
    canvasContext.lineWidth = 5;
    canvasContext.lineJoin = 'round';
    canvasContext.lineCap = 'round';
    canvasContext.beginPath();
    canvasContext.moveTo(x(points[0][0]), y(points[0][1]));
    if (points.length === 1) {
      canvasContext.arc(x(points[0][0]), y(points[0][1]), 2.5, 0, Math.PI * 2);
      canvasContext.fill();
      return;
    }
    for (const [col, row] of points.slice(1)) canvasContext.lineTo(x(col), y(row));
    canvasContext.stroke();
  }

  function repaintCanvas() {
    if (paintFrame) return;
    paintFrame = requestAnimationFrame(() => {
      paintFrame = 0;
      if (!canvasContext || state?.game !== 'draw') return;
      const ink = getComputedStyle(root).color;
      canvasContext.clearRect(0, 0, canvas.width, canvas.height);
      for (const stroke of state.strokes) drawLine(stroke, ink);
      for (const stroke of strokeQueue) drawLine(stroke.points, ink);
      drawLine(pencil, ink);
    });
  }

  function renderDrawing() {
    const isDrawer = state.drawer === state.seat;
    const playing = state.guestJoined && state.phase === 'playing';
    canvas.classList.toggle('is-drawing', Boolean(canvasContext && playing && isDrawer));
    word.hidden = !state.word;
    if (state.word) word.textContent = (playing || !state.guestJoined ? 'Your word: ' : 'The word was ') + state.word.join(' / ');
    drawTools.hidden = !playing || !isDrawer;
    drawButtons.forEach(button => { button.disabled = busy || Boolean(strokeQueue.length); });
    guessForm.hidden = !playing || isDrawer;
    guessForm.querySelector('button').disabled = busy;
    guesses.hidden = !state.guesses.length;
    const items = state.guesses.slice(-5).map(({ guess, correct }) => {
      const item = document.createElement('li');
      item.textContent = correct ? guess + ' ✓' : guess;
      item.classList.toggle('is-correct', correct);
      return item;
    });
    guesses.replaceChildren(...items);
    repaintCanvas();
  }

  function statusText() {
    if (!state.guestJoined) return 'Waiting for your partner to join.';
    if (state.game === 'gomoku') {
      const side = state.seat === 0 ? 'Black' : 'White';
      if (state.phase === 'won') return state.winner === state.seat ? 'You won this round.' : 'Your partner won this round.';
      if (state.phase === 'draw') return 'The round ended in a draw.';
      return side + ' · ' + (state.turn === state.seat ? 'Your turn' : 'Your partner’s turn');
    }
    if (state.phase === 'solved') return 'Correct guess! Swap roles for the next round.';
    if (state.phase === 'skipped') return 'Word skipped. Swap roles for the next round.';
    return state.drawer === state.seat ? 'Your turn to draw' : 'Your turn to guess';
  }

  function render() {
    startButtons.forEach((button, index) => {
      button.disabled = Boolean(starting);
      button.textContent = starting === button.dataset.gameCreate ? 'Creating room…' : startLabels[index];
    });
    joinSubmit.disabled = Boolean(starting);
    joinSubmit.textContent = starting === 'join' ? 'Joining…' : 'Join room';
    joinInput.disabled = Boolean(starting);
    entrance.hidden = Boolean(room && state);
    roomPanel.hidden = !room || !state;
    if (!room || !state) return;
    roomTitle.textContent = state.game === 'gomoku' ? 'Gomoku' : 'Draw & Guess';
    const status = statusText();
    if (note.textContent !== status) note.textContent = status;
    invitePanel.hidden = state.guestJoined || !room.invite;
    if (!invitePanel.hidden) {
      const url = inviteURL();
      if (inviteLink.value !== url) inviteLink.value = url;
      const code = roomCode(room);
      if (inviteCode.value !== code) inviteCode.value = code;
    }
    board.hidden = state.game !== 'gomoku';
    drawing.hidden = state.game !== 'draw';
    if (state.game === 'gomoku') renderBoard();
    else renderDrawing();
    next.hidden = state.phase === 'playing';
    next.disabled = busy || state.ready[state.seat];
    next.textContent = state.ready[state.seat] ? 'Waiting for your partner…' : 'Next round';
  }

  function pointerLocation(event) {
    const rect = canvas.getBoundingClientRect();
    const coordinate = (value, size) => Math.max(0, Math.min(1000, Math.round(value * 1000 / size)));
    return [coordinate(event.clientX - rect.left, rect.width), coordinate(event.clientY - rect.top, rect.height)];
  }

  async function publishStrokes() {
    const current = room;
    while (room === current && strokeQueue.length && !busy) {
      const stroke = strokeQueue[0];
      if (!await action('stroke', { points: stroke.points }, stroke.id)) {
        if (room === current && strokeQueue[0] === stroke) strokeQueue = [];
        break;
      }
      if (strokeQueue[0] === stroke) strokeQueue.shift();
    }
    if (room === current) render();
  }

  startButtons.forEach(button => {
    button.addEventListener('click', () => create(button.dataset.gameCreate));
  });
  joinForm.addEventListener('submit', event => {
    event.preventDefault();
    const link = invitation(joinInput.value);
    if (link) {
      openInvitation(link);
    } else {
      setJoinStatus('Enter the complete invitation link or ask your partner to copy the room code.');
      joinInput.setAttribute('aria-invalid', 'true');
      joinInput.focus();
    }
  });
  joinInput.addEventListener('input', () => {
    joinInput.removeAttribute('aria-invalid');
    setJoinStatus();
  });
  byId('album-game-leave').addEventListener('click', leave);

  async function copyValue(input, label) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(input.value);
        setMessage(label + ' copied.');
        return;
      } catch {
        // Use the selected field when the browser denies clipboard access.
      }
    }
    input.focus();
    input.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Selection remains available. */ }
    setMessage(copied ? label + ' copied.' : label + ' selected. Copy it to invite your partner.');
  }

  copy.addEventListener('click', () => copyValue(inviteLink, 'Invitation link'));
  copyCode.addEventListener('click', () => copyValue(inviteCode, 'Room code'));

  root.querySelectorAll('[data-game-action]').forEach(button => {
    button.addEventListener('click', () => action(button.dataset.gameAction));
  });
  board.addEventListener('click', event => {
    const point = event.target.closest('[data-position]');
    if (point && canPlace(Number(point.dataset.position))) action('place', { position: Number(point.dataset.position) });
  });
  board.addEventListener('focusin', event => {
    const point = event.target.closest('[data-position]');
    if (!point) return;
    const previous = board.querySelector('[tabindex="0"]');
    if (previous && previous !== point) previous.tabIndex = -1;
    point.tabIndex = 0;
  });
  board.addEventListener('keydown', event => {
    const current = event.target.closest('[data-position]');
    const position = Number(current?.dataset.position);
    if (!Number.isInteger(position)) return;
    const col = position % boardSize;
    const row = Math.floor(position / boardSize);
    const adjacent = {
      ArrowLeft: col > 0 ? position - 1 : position,
      ArrowRight: col < boardSize - 1 ? position + 1 : position,
      ArrowUp: row > 0 ? position - boardSize : position,
      ArrowDown: row < boardSize - 1 ? position + boardSize : position,
    };
    if (!Object.hasOwn(adjacent, event.key)) return;
    event.preventDefault();
    points[adjacent[event.key]].focus();
  });

  guessForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (await action('guess', { guess: guessInput.value })) guessInput.value = '';
  });
  canvas.addEventListener('pointerdown', event => {
    if (!canvas.classList.contains('is-drawing') || !event.isPrimary || (busy && !strokeQueue.length) ||
        event.button !== 0 || pointer !== null || strokeQueue.length >= 15) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    pencil = [pointerLocation(event)];
    repaintCanvas();
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer || pencil.length >= 120) return;
    const point = pointerLocation(event);
    const previous = pencil[pencil.length - 1];
    if (Math.hypot(point[0] - previous[0], point[1] - previous[1]) >= 2) {
      pencil.push(point);
      repaintCanvas();
    }
  });
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    strokeQueue.push({ points: pencil, id: randomSecret() });
    pointer = null;
    pencil = [];
    publishStrokes();
  });
  canvas.addEventListener('pointercancel', event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    pencil = [];
    repaintCanvas();
  });

  window.addEventListener('hashchange', () => {
    const link = invitation();
    if (link) openInvitation(link);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else refresh();
  });

  const previousRoom = stored(storageKey);
  const link = invitation();
  if (previousRoom && roomPattern.test(previousRoom.room) && secretPattern.test(previousRoom.token) &&
      (!link || link.room === previousRoom.room)) {
    room = previousRoom;
    if (link) {
      history.replaceState(null, '', '#album-games');
      setMessage('This is your current room. Share its link or code with your partner.');
    }
    refresh();
  } else if (link) {
    openInvitation(link);
  }
})();
