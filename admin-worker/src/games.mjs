const BOARD_SIZE = 15;
const ROOM_TTL = 24 * 60 * 60 * 1000;
const MAX_INPUT = 16_384;
const ROOM_ID = /^[0-9a-f]{24}$/;
const ROOM_SECRET = /^[0-9a-f]{48}$/;
const WORDS = [
  ['雨伞', 'Umbrella'], ['向日葵', 'Sunflower'], ['茶杯', 'Teacup'],
  ['兔子', 'Rabbit'], ['帆船', 'Sailboat'], ['月亮', 'Moon'],
  ['雪人', 'Snowman'], ['吉他', 'Guitar'], ['松鼠', 'Squirrel'],
  ['热气球', 'Hot air balloon'], ['相机', 'Camera'], ['背包', 'Backpack'],
  ['冰淇淋', 'Ice cream'], ['猫咪', 'Cat'], ['书包', 'Schoolbag'],
];

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomHex(length) {
  return hex(crypto.getRandomValues(new Uint8Array(length)));
}

async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

function response(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function problem(message, status = 422) {
  return response({ error: message }, status);
}

async function readGameInput(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_INPUT) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function handleGame(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = String(env.VISIT_ORIGINS || '').split(',').map(value => value.trim());
  if (!origin || !allowed.includes(origin)) return problem('This origin cannot access game rooms.', 403);

  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const send = (value, status = 200) => Response.json(value, { status, headers: cors });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return send({ error: 'Use POST to access game rooms.' }, 405);
  if (!env.GAME_ROOMS) return send({ error: 'Game rooms are temporarily unavailable.' }, 503);

  const path = new URL(request.url).pathname;
  const operation = path.slice('/api/games/'.length);
  if (!['create', 'join', 'state', 'action'].includes(operation)) return send({ error: 'Unknown game request.' }, 404);
  const input = await readGameInput(request);
  if (!input) return send({ error: 'This game request was invalid or too large.' }, 422);
  const room = operation === 'create' ? randomHex(12) : input.room;
  if (typeof room !== 'string' || !ROOM_ID.test(room)) return send({ error: 'This room link is invalid.' }, 422);

  try {
    const stub = env.GAME_ROOMS.getByName(room);
    const result = await stub.fetch('https://game-room.internal/' + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, room }),
    });
    return new Response(result.body, { status: result.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch {
    return send({ error: 'Game rooms are temporarily unavailable. Try again shortly.' }, 503);
  }
}

function nextWord(previous) {
  const available = WORDS.filter(words => words[0] !== previous);
  const choose = crypto.getRandomValues(new Uint32Array(1))[0] % available.length;
  return available[choose];
}

function newRound(game, round, previous) {
  return game === 'gomoku'
    ? { board: Array(BOARD_SIZE * BOARD_SIZE).fill(0), turn: 0, winner: null, line: [], phase: 'playing' }
    : { drawer: (round - 1) % 2, word: nextWord(previous), strokes: [], guesses: [], phase: 'playing' };
}

function view(room, seat) {
  const game = room.game;
  const data = room.data;
  const common = {
    game,
    seat,
    guestJoined: Boolean(room.players[1]),
    round: room.round,
    version: room.version,
    phase: data.phase,
    ready: room.ready.slice(),
  };
  if (game === 'gomoku') return { ...common, board: data.board, turn: data.turn, winner: data.winner, line: data.line };
  const word = data.drawer === seat || data.phase !== 'playing' ? data.word : null;
  return { ...common, drawer: data.drawer, strokes: data.strokes, guesses: data.guesses, word };
}

function winningLine(board, position, color) {
  const col = position % BOARD_SIZE;
  const row = Math.floor(position / BOARD_SIZE);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const line = [position];
    for (const edge of [-1, 1]) {
      let x = col + dx * edge;
      let y = row + dy * edge;
      while (x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE && board[y * BOARD_SIZE + x] === color) {
        line.push(y * BOARD_SIZE + x);
        x += dx * edge;
        y += dy * edge;
      }
    }
    if (line.length >= 5) return line;
  }
  return [];
}

function playGomoku(room, seat, input) {
  const data = room.data;
  const index = input.position;
  if (input.action !== 'place' || !Number.isInteger(index) || index < 0 || index >= data.board.length) {
    return 'Choose an intersection on the board.';
  }
  if (data.turn !== seat) return 'Wait for your turn.';
  if (data.board[index]) return 'That intersection is occupied.';
  data.board[index] = seat + 1;
  data.line = winningLine(data.board, index, seat + 1);
  if (data.line.length) {
    data.phase = 'won';
    data.winner = seat;
  } else if (data.board.every(Boolean)) {
    data.phase = 'draw';
  } else {
    data.turn = 1 - seat;
  }
  return null;
}

function guessKey(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function playDrawing(room, seat, input) {
  const data = room.data;
  if (input.action === 'guess') {
    if (seat === data.drawer) return 'The other player is guessing.';
    const guess = typeof input.guess === 'string' ? input.guess.trim() : '';
    if (guess.length > 48 || !guessKey(guess)) return 'Enter a short guess.';
    const correct = data.word.some(word => guessKey(word) === guessKey(guess));
    data.guesses = [...data.guesses.slice(-15), { guess, correct }];
    if (correct) data.phase = 'solved';
    return null;
  }

  if (seat !== data.drawer) return 'The other player is drawing.';
  if (input.action === 'clear') {
    data.strokes = [];
    return null;
  }
  if (input.action === 'skip') {
    data.phase = 'skipped';
    return null;
  }
  const points = input.points;
  if (input.action !== 'stroke' || !Array.isArray(points) || !points.length || points.length > 120 ||
      points.some(point => !Array.isArray(point) || point.length !== 2 ||
        point.some(value => !Number.isInteger(value) || value < 0 || value > 1000))) {
    return 'This pencil stroke could not be saved.';
  }
  if (data.strokes.length >= 160) return 'Clear the canvas or move on to another word.';
  data.strokes.push(points);
  return null;
}

function updateRoom(room, seat, input) {
  if (!room.players[1]) return 'Wait for your partner to join.';
  if (input.action === 'next') {
    if (room.data.phase === 'playing') return 'Finish this round first.';
    room.ready[seat] = true;
    if (room.ready.every(Boolean)) {
      room.round += 1;
      room.data = newRound(room.game, room.round, room.data.word?.[0]);
      room.ready = [false, false];
    }
    return null;
  }
  if (room.data.phase !== 'playing') return 'This round has ended.';
  return room.game === 'gomoku' ? playGomoku(room, seat, input) : playDrawing(room, seat, input);
}

export class GameRoom {
  constructor(state) {
    this.storage = state.storage;
    this.storage.sql.exec('CREATE TABLE IF NOT EXISTS room_state (slot INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  }

  load() {
    const row = this.storage.sql.exec('SELECT data FROM room_state WHERE slot = 1').toArray()[0];
    return row ? JSON.parse(row.data) : null;
  }

  save(room) {
    this.storage.sql.exec(
      'INSERT INTO room_state (slot, data) VALUES (1, ?) ON CONFLICT(slot) DO UPDATE SET data = excluded.data',
      JSON.stringify(room)
    );
  }

  async create(input) {
    if (!['gomoku', 'draw'].includes(input.game)) return problem('Choose Gomoku or Draw & Guess.');
    const token = randomHex(24);
    const invite = randomHex(24);
    const [hostHash, inviteHash] = await Promise.all([digest(token), digest(invite)]);
    const room = {
      game: input.game,
      players: [hostHash, null],
      invite: inviteHash,
      round: 1,
      version: 1,
      expiresAt: Date.now() + ROOM_TTL,
      ready: [false, false],
      actions: [null, null],
      data: newRound(input.game, 1),
    };
    const created = this.storage.transactionSync(() => {
      if (this.load()) return false;
      this.save(room);
      return true;
    });
    if (!created) return problem('Try creating another room.', 409);
    await this.storage.setAlarm(room.expiresAt);
    return response({ room: input.room, token, invite, state: view(room, 0) }, 201);
  }

  async fetch(request) {
    if (request.method !== 'POST') return problem('Unknown game request.', 404);
    const path = new URL(request.url).pathname;
    const operation = path.slice(1);
    if (!['create', 'join', 'state', 'action'].includes(operation)) return problem('Unknown game request.', 404);
    const input = await request.json();
    if (operation === 'create') return this.create(input);
    if (typeof input.token !== 'string' || !ROOM_SECRET.test(input.token)) return problem('This player session is invalid.', 403);
    if (operation === 'join' && (typeof input.invite !== 'string' || !ROOM_SECRET.test(input.invite))) {
      return problem('This invitation is invalid.', 403);
    }
    if (operation === 'action' && (typeof input.actionId !== 'string' || !ROOM_SECRET.test(input.actionId))) {
      return problem('This game action is invalid.');
    }

    const [playerHash, inviteHash] = await Promise.all([
      digest(input.token),
      operation === 'join' ? digest(input.invite) : null,
    ]);
    return this.storage.transactionSync(() => {
      const room = this.load();
      if (!room || room.expiresAt <= Date.now()) return problem('This room has expired.', 404);
      const seat = room.players.indexOf(playerHash);
      if (operation === 'join') {
        if (seat === 1) return response({ room: input.room, state: view(room, 1) });
        if (seat === 0 || room.players[1] || room.invite !== inviteHash) {
          return problem('This invitation has already been used or is invalid.', 409);
        }
        room.players[1] = playerHash;
        room.invite = null;
        room.version += 1;
        this.save(room);
        return response({ room: input.room, state: view(room, 1) });
      }
      if (seat < 0) return problem('This player session does not belong to the room.', 403);
      if (operation === 'state') {
        return response(input.version === room.version ? { unchanged: true } : { state: view(room, seat) });
      }
      if (room.actions[seat] === input.actionId) return response({ state: view(room, seat) });
      if (input.round !== room.round) return problem('The game has moved to another round.', 409);
      const error = updateRoom(room, seat, input);
      if (error) return problem(error, 409);
      room.actions[seat] = input.actionId;
      room.version += 1;
      this.save(room);
      return response({ state: view(room, seat) });
    });
  }

  alarm() {
    this.storage.sql.exec('DELETE FROM room_state');
  }
}
