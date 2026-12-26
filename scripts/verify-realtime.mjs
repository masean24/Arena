// End-to-end integration test against running local Cloudflare Worker (http://localhost:8787)
import crypto from 'node:crypto';

const BASE = process.env.REALTIME_URL || 'http://localhost:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');
const TEST_SUPABASE_JWT_SECRET = process.env.TEST_SUPABASE_JWT_SECRET || '';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

function toBase64Url(strOrBuf) {
  return Buffer.from(strOrBuf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signSupabaseTestJwt(payload, secret) {
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const bodyB64 = toBase64Url(JSON.stringify(payload));
  const input = `${headerB64}.${bodyB64}`;
  const sig = crypto.createHmac('sha256', secret).update(input).digest();
  return `${input}.${toBase64Url(sig)}`;
}

async function postJson(path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data };
}

function connectWs(code, token, reconnectToken, extraQuery = {}) {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ token, ...extraQuery });
    if (reconnectToken) q.set('reconnectToken', reconnectToken);
    const ws = new WebSocket(`${WS_BASE}/ws/room/${code}?${q.toString()}`);
    const queue = [];
    const waiters = [];

    const api = {
      ws,
      send(obj) {
        ws.send(JSON.stringify(obj));
      },
      waitFor(predicate, timeoutMs = 5000) {
        const idx = queue.findIndex(predicate);
        if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error(`Timeout waiting for WS message (${timeoutMs}ms)`)), timeoutMs);
          waiters.push({ predicate, res, timer });
        });
      },
      close(code = 1000) {
        ws.close(code);
      },
    };

    ws.addEventListener('open', () => resolve(api));
    ws.addEventListener('error', (err) => reject(err));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      const wi = waiters.findIndex((w) => w.predicate(msg));
      if (wi >= 0) {
        const w = waiters.splice(wi, 1)[0];
        clearTimeout(w.timer);
        w.res(msg);
      } else {
        queue.push(msg);
      }
    });
  });
}

async function run() {
  console.log('1) Checking GET /api/health...');
  const healthRes = await fetch(`${BASE}/api/health`);
  const health = await healthRes.json();
  assert(health.ok === true && health.region === 'apac', `Unexpected health: ${JSON.stringify(health)}`);
  console.log('   OK:', health);

  console.log('2) Minting 3 distinct Guest HMAC tokens...');
  const gA = (await postJson('/api/auth/guest', { nickname: 'Alice', locale: 'id' })).data;
  const gB = (await postJson('/api/auth/guest', { nickname: 'Bob', locale: 'id' })).data;
  const gC = (await postJson('/api/auth/guest', { nickname: 'Charlie', locale: 'en' })).data;
  assert(gA.token && gB.token && gC.token, 'Missing guest tokens');
  console.log('   OK:', gA.playerId, gB.playerId, gC.playerId);

  console.log('3) Creating a PUBLIC room via POST /api/rooms...');
  const createRes = await postJson('/api/rooms', { gameId: 'warmup-blitz', visibility: 'public', locale: 'id' }, gA.token);
  assert(createRes.status === 201 && /^[A-Z0-9]{6}$/.test(createRes.data.code), `Bad create: ${JSON.stringify(createRes)}`);
  const { code } = createRes.data;
  console.log('   OK: Room code =', code);

  console.log('4) Connecting Alice (Host) & Bob via WebSocket...');
  const wsA = await connectWs(code, gA.token);
  const welcomeA = await wsA.waitFor((m) => m.type === 'WELCOME');
  assert(welcomeA.room.hostPlayerId === gA.playerId, 'Alice should be host');

  const wsB = await connectWs(code, gB.token);
  const welcomeB = await wsB.waitFor((m) => m.type === 'WELCOME');
  assert(!welcomeB.isSpectator, 'Bob should join active seat');
  const bobReconnectToken = welcomeB.reconnectToken;

  const listRes = await fetch(`${BASE}/api/rooms`);
  const listData = await listRes.json();
  assert(listData.rooms.some((r) => r.code === code), 'Room missing from public room browser');
  console.log('   OK: Room visible in Public Browser with', listData.rooms.find((r) => r.code === code).playerCount, 'players');

  console.log('5) Testing profanity censoring & quick emotes...');
  wsA.send({ type: 'CHAT_SEND', text: 'Halo jangan goblok dong shit!' });
  const chatB = await wsB.waitFor((m) => m.type === 'CHAT_MESSAGE' && m.message.kind === 'chat');
  assert(chatB.message.text === 'Halo jangan ****** dong ****!', `Bad censor: ${chatB.message.text}`);
  wsB.send({ type: 'EMOTE', text: 'Gas!' });
  const emoteA = await wsA.waitFor((m) => m.type === 'EMOTE_EVENT');
  assert(emoteA.text === 'Gas!' && emoteA.playerId === gB.playerId, 'Emote relay mismatch');
  console.log('   OK: Censored chat ->', chatB.message.text);

  console.log('6) Testing WebRTC Voice signaling relay...');
  wsA.send({ type: 'VOICE_SIGNAL', toPlayerId: gB.playerId, payload: { kind: 'offer', sdp: 'v=0-fake-offer' } });
  const sigB = await wsB.waitFor((m) => m.type === 'VOICE_SIGNAL');
  assert(sigB.fromPlayerId === gA.playerId && sigB.payload.sdp === 'v=0-fake-offer', 'Voice signal relay failed');
  console.log('   OK: Voice SDP offer relayed A -> B');

  console.log('7) Testing Host game switch (ludo-classic 4p cap) & back to warmup-blitz...');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'ludo-classic' });
  const ludoState = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'ludo-classic');
  assert(ludoState.room.maxPlayers === 4, `Expected Ludo cap 4, got ${ludoState.room.maxPlayers}`);
  wsA.send({ type: 'SWITCH_GAME', gameId: 'warmup-blitz' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'warmup-blitz');
  console.log('   OK: Game switch & capacity updated seamlessly without new code');

  console.log('8) Adding Bot & starting Reflex Blitz match; verifying secret bonus isolation...');
  wsA.send({ type: 'ADD_BOT', difficulty: 'medium' });
  const botState = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.players.some((p) => p.isBot));
  assert(botState.room.players.length === 3, 'Expected 2 humans + 1 bot');

  wsA.send({ type: 'START_MATCH' });
  const viewA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'warmup-blitz');
  const viewB = await wsB.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'warmup-blitz');
  assert(viewA.view.mySecretBonusColor && viewB.view.mySecretBonusColor, 'Missing player secret bonus color');
  assert(!JSON.stringify(viewB.view.players).includes('secretBonusColor'), 'LEAKED secretBonusColor in players array!');

  const wsC = await connectWs(code, gC.token);
  const welcomeC = await wsC.waitFor((m) => m.type === 'WELCOME');
  assert(welcomeC.isSpectator === true, 'Late joiner should spectate');
  assert(welcomeC.gameView.mySecretBonusColor === null, 'Spectator must NOT receive secret bonus color');
  console.log('   OK: Hidden bonus colors strictly isolated; late joiner became Spectator');

  console.log('9) Testing unexpected drop -> Stand-in Bot takeover -> reconnect reclaim...');
  wsB.ws.close(4500, 'SIMULATED_DROP');
  const dropState = await wsA.waitFor(
    (m) => m.type === 'ROOM_STATE' && m.room.players.some((p) => p.playerId === gB.playerId && p.standInActive),
  );
  assert(
    dropState.room.players.find((p) => p.playerId === gB.playerId)?.standInActive === true,
    'Bob should have Stand-in Bot active during grace window',
  );
  const wsB2 = await connectWs(code, gB.token, bobReconnectToken);
  const rewB = await wsB2.waitFor((m) => m.type === 'WELCOME');
  assert(rewB.playerId === gB.playerId && !rewB.isSpectator, 'Bob should reclaim his active seat!');
  console.log('   OK: Stand-in Bot activated on drop, reconnect reclaimed Bob seat');

  console.log('10) Switching to color-clash & verifying strict hidden-hand isolation...');
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'color-clash' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'color-clash');
  wsA.send({ type: 'START_MATCH' });
  const ccA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'color-clash');
  const ccB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'color-clash');
  const ccC = await wsC.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'color-clash');
  assert(Array.isArray(ccA.view.myHand) && ccA.view.myHand.length === 7, 'Alice should have 7 cards');
  assert(Array.isArray(ccB.view.myHand) && ccB.view.myHand.length === 7, 'Bob should have 7 cards');
  assert(ccC.isSpectator === false && ccC.view.myHand.length === 7, 'Promoted Charlie should have 7 cards');
  const ccAIds = ccA.view.myHand.map((c) => c.id);
  const ccBJson = JSON.stringify(ccB.view);
  assert(!ccAIds.some((id) => ccBJson.includes(`"${id}"`)), 'LEAKED Alice card IDs to Bob in color-clash!');

  const gD = (await postJson('/api/auth/guest', { nickname: 'DinaSpec', locale: 'id' })).data;
  const wsD = await connectWs(code, gD.token);
  const welcomeD = await wsD.waitFor((m) => m.type === 'WELCOME');
  assert(welcomeD.isSpectator === true && welcomeD.gameView.myHand.length === 0, 'Mid-match spectator must receive empty hand');
  wsD.close(1000);
  console.log('   OK: Color Clash hidden hands strictly isolated across players & spectators');

  console.log('11) Switching to draw-guess & verifying strict hidden-word isolation...');
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'draw-guess' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'draw-guess');
  wsA.send({ type: 'START_MATCH' });
  const dgA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'draw-guess');
  const dgB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'draw-guess');
  const dgC = await wsC.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'draw-guess');
  const drawerPid = dgA.view.drawerPlayerId;
  for (const [pid, pkt] of [
    [gA.playerId, dgA],
    [gB.playerId, dgB],
    [gC.playerId, dgC],
  ]) {
    if (pid === drawerPid) {
      assert(pkt.view.wordChoices.length === 3 || Boolean(pkt.view.secretWord), 'Drawer missing wordChoices/secretWord');
    } else {
      assert(pkt.view.wordChoices.length === 0 && pkt.view.secretWord === null, `LEAKED secret word to non-drawer ${pid}!`);
    }
  }
  console.log('   OK: Draw & Guess secret word strictly isolated (drawer =', drawerPid, ')');

  console.log('12) Starting ludo-classic, mini-golf-3d & knockout-arena-3d live matches...');
  for (const gid of ['ludo-classic', 'mini-golf-3d', 'knockout-arena-3d']) {
    wsA.send({ type: 'STOP_MATCH' });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
    wsA.send({ type: 'SWITCH_GAME', gameId: gid });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === gid);
    wsA.send({ type: 'START_MATCH' });
    const gv = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === gid);
    assert(gv.view && typeof gv.view === 'object', `Invalid view for ${gid}`);
    console.log(`   OK: ${gid} live GAME_STATE received`);
  }

  console.log('12b) Testing Wave 3 games: undercover, trivia-arena, connect-four (with isolation checks)...');
  // Undercover (3+ players) — verify roles/words are NOT leaked to peers
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'undercover' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'undercover');
  wsA.send({ type: 'START_MATCH' });
  const ucA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'undercover');
  const ucB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'undercover');
  assert(!('wordPairId' in ucA.view), 'LEAKED wordPairId in undercover!');
  assert(!('myRole' in ucA.view), 'LEAKED myRole in undercover!');
  assert(ucA.view.players.every((p) => p.revealedRole === null), 'LEAKED alive revealedRole in undercover!');
  assert(ucB.view.revealedCivilianWord === null && ucB.view.revealedUndercoverWord === null, 'LEAKED undercover words before finish!');
  console.log('   OK: undercover live & strict role/word isolation verified');

  // Trivia Arena — verify correctIndex is hidden during question phase
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'trivia-arena' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'trivia-arena');
  wsA.send({ type: 'START_MATCH' });
  const taA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'trivia-arena');
  assert(taA.view.correctIndex === null, 'LEAKED correctIndex during trivia question!');
  assert(!('botHintCorrectIndex' in taA.view), 'LEAKED botHintCorrectIndex to human in trivia-arena!');
  console.log('   OK: trivia-arena live & strict hidden-answer isolation verified');

  // Test VOTE_NEXT_GAME majority auto-switch & REMATCH_READY state tracking
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'VOTE_NEXT_GAME', gameId: 'capsa-banting' });
  wsB2.send({ type: 'VOTE_NEXT_GAME', gameId: 'capsa-banting' });
  const votedRoom = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'capsa-banting');
  assert(votedRoom.room.gameId === 'capsa-banting', 'VOTE_NEXT_GAME majority did not switch to capsa-banting');
  wsA.send({ type: 'REMATCH_READY', ready: true });
  const rrRoom = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && Array.isArray(m.room.rematchReadyIds) && m.room.rematchReadyIds.includes(gA.playerId));
  assert(rrRoom.room.rematchReadyIds.includes(gA.playerId), 'REMATCH_READY missing player');
  console.log('   OK: VOTE_NEXT_GAME majority switch & REMATCH_READY verified');

  // Capsa Banting — verify strict hidden-hand isolation
  wsA.send({ type: 'START_MATCH' });
  const cbA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'capsa-banting');
  const cbB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'capsa-banting');
  assert(Array.isArray(cbA.view.myHand) && cbA.view.myHand.length >= 13, 'Alice missing capsa-banting hand');
  const cbAIds = cbA.view.myHand.map((c) => c.id);
  const cbBJson = JSON.stringify(cbB.view);
  assert(!cbAIds.some((id) => cbBJson.includes(`"${id}"`)), 'LEAKED Alice card IDs to Bob in capsa-banting!');
  console.log('   OK: capsa-banting live & strict hidden-hand isolation verified');

  // 2-player games (connect-four, chess-classic, air-hockey-3d): stop match BEFORE closing Charlie so DO removes Charlie cleanly
  console.log('12c) Testing 2-player games: connect-four, chess-classic, air-hockey-3d...');
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsC.close(1000);
  const afterLeave = await wsA.waitFor(
    (m) => m.type === 'ROOM_STATE' && !m.room.players.some((p) => p.playerId === gC.playerId),
  );
  for (const p of afterLeave.room.players) {
    if (p.isBot) {
      wsA.send({ type: 'REMOVE_MEMBER', playerId: p.playerId });
    }
  }
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.players.every((p) => !p.isBot));
  for (const gid of ['connect-four', 'chess-classic', 'air-hockey-3d']) {
    wsA.send({ type: 'SWITCH_GAME', gameId: gid });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === gid);
    wsA.send({ type: 'START_MATCH' });
    const gvA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === gid);
    const gvB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === gid);
    assert(gvA.view && gvB.view, `Missing view for ${gid}`);
    if (gid === 'chess-classic') {
      const whiteMoves = gvA.view.legalMoves.length;
      const blackMoves = gvB.view.legalMoves.length;
      assert((whiteMoves === 20 && blackMoves === 0) || (whiteMoves === 0 && blackMoves === 20), `Unexpected chess legalMoves counts: ${whiteMoves}/${blackMoves}`);
    }
    console.log(`   OK: ${gid} live GAME_STATE received`);
    wsA.send({ type: 'STOP_MATCH' });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  }

  console.log('12d) Testing v3 Platform Features (title, teams, tournament, cheer/predict) & 6 new games...');
  // Custom title in UPDATE_PROFILE
  wsA.send({
    type: 'UPDATE_PROFILE',
    nickname: 'Alice',
    avatarConfig: JSON.stringify({ shellColor: '#00C2FF', visorStyle: 'dots', accessory: 'crown', backdrop: '#1E293B' }),
    title: 'Raja Gaple',
  });
  const titled = await wsA.waitFor(
    (m) => m.type === 'ROOM_STATE' && m.room.players.find((p) => p.playerId === gA.playerId)?.title === 'Raja Gaple',
  );
  assert(titled.room.players.find((p) => p.playerId === gA.playerId)?.title === 'Raja Gaple', 'Custom title not saved');

  // 2v2 Team assignment
  wsA.send({ type: 'SET_TEAM', team: 'A' });
  wsB2.send({ type: 'SET_TEAM', team: 'B' });
  const teamed = await wsA.waitFor(
    (m) =>
      m.type === 'ROOM_STATE' &&
      m.room.players.find((p) => p.playerId === gA.playerId)?.team === 'A' &&
      m.room.players.find((p) => p.playerId === gB.playerId)?.team === 'B',
  );
  assert(teamed.room.players.some((p) => p.team === 'A') && teamed.room.players.some((p) => p.team === 'B'), 'SET_TEAM failed');
  console.log('   OK: UPDATE_PROFILE custom title & SET_TEAM verified');

  // Congklak (2p) live + Karambol-3d (2p) + Domino Gaple (2p hidden-hand isolation) + Sambung Kata (2p)
  for (const gid of ['congklak', 'karambol-3d', 'domino-gaple', 'sambung-kata']) {
    wsA.send({ type: 'SWITCH_GAME', gameId: gid });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === gid);
    wsA.send({ type: 'START_MATCH' });
    const gvA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === gid);
    const gvB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === gid);
    if (gid === 'domino-gaple') {
      assert(Array.isArray(gvA.view.myHand) && gvA.view.myHand.length === 7, 'Alice missing 7 domino tiles');
      const aIds = gvA.view.myHand.map((t) => t.id);
      const bStr = JSON.stringify(gvB.view);
      assert(!aIds.some((id) => bStr.includes(`"${id}"`)), 'LEAKED domino tiles in domino-gaple!');
    }
    console.log(`   OK: ${gid} live GAME_STATE received${gid === 'domino-gaple' ? ' & hidden-hand isolated' : ''}`);
    wsA.send({ type: 'STOP_MATCH' });
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  }

  // Tournament Bracket on 1v1 game (congklak) with 3 participants (2 humans + 1 bot) + Spectator Predict & Cheer
  wsA.send({ type: 'SWITCH_GAME', gameId: 'congklak' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'congklak');
  wsA.send({ type: 'ADD_BOT', difficulty: 'easy' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.spectators.length >= 1 || (m.type === 'ROOM_STATE' && m.room.players.some((p) => p.isBot)));
  // Ensure 3 total via Charlie joining as spectator
  const wsC2 = await connectWs(code, gC.token);
  await wsC2.waitFor((m) => m.type === 'WELCOME');
  wsA.send({ type: 'START_TOURNAMENT' });
  const tState = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.tournament && m.room.tournament.status === 'active');
  assert(tState.room.tournament.rounds.length >= 2, 'Tournament bracket missing rounds');
  wsC2.send({ type: 'SPECTATOR_CHEER', kind: 'confetti' });
  const cheerEv = await wsA.waitFor((m) => m.type === 'SPECTATOR_CHEER_EVENT' && m.kind === 'confetti');
  assert(cheerEv.playerId === gC.playerId, 'SPECTATOR_CHEER_EVENT mismatch');
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'STOP_TOURNAMENT' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && !m.room.tournament);
  console.log('   OK: START_TOURNAMENT, SPECTATOR_CHEER_EVENT & STOP_TOURNAMENT verified');

  // Codenames (4p) — ensure at least 4 seated players and verify Spymaster vs Operative keycard isolation
  wsA.send({ type: 'SWITCH_GAME', gameId: 'codenames' });
  const cnRoom = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'codenames');
  if (cnRoom.room.players.length < 4) {
    for (let i = cnRoom.room.players.length; i < 4; i += 1) {
      wsA.send({ type: 'ADD_BOT', difficulty: 'medium' });
    }
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.players.length >= 4);
  }
  wsA.send({ type: 'START_MATCH' });
  const cnA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'codenames');
  const cnB = await wsB2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'codenames');
  const cnC = await wsC2.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'codenames');
  for (const pkt of [cnA, cnB, cnC]) {
    if (pkt.view.myRole === 'spymaster') {
      assert(pkt.view.cards.some((c) => c.role === 'assassin'), 'Spymaster missing assassin keycard');
    } else {
      assert(pkt.view.cards.every((c) => c.revealed || c.role === 'hidden'), 'LEAKED unrevealed codenames keycard to Operative!');
    }
  }
  console.log('   OK: codenames live & strict Spymaster/Operative keycard isolation verified');

  // Werewolf Mini (5p) — ensure at least 5 seated players and verify secret-role isolation
  wsA.send({ type: 'STOP_MATCH' });
  await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.status === 'waiting');
  wsA.send({ type: 'SWITCH_GAME', gameId: 'werewolf-mini' });
  const wwRoom = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.gameId === 'werewolf-mini');
  if (wwRoom.room.players.length < 5) {
    for (let i = wwRoom.room.players.length; i < 5; i += 1) {
      wsA.send({ type: 'ADD_BOT', difficulty: 'medium' });
    }
    await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.players.length >= 5);
  }
  wsA.send({ type: 'START_MATCH' });
  const wwA = await wsA.waitFor((m) => m.type === 'GAME_STATE' && m.gameId === 'werewolf-mini');
  assert(Boolean(wwA.view.myRole), 'Alice missing werewolf myRole');
  assert(wwA.view.players.every((p) => p.revealedRole === null), 'LEAKED alive revealedRole in werewolf-mini!');
  assert(!('nightActions' in wwA.view), 'LEAKED nightActions in werewolf-mini!');
  console.log('   OK: werewolf-mini live & strict secret-role isolation verified');

  wsC2.close(1000);
  wsA.close(1000);
  wsB2.close(1000);

  console.log('13) Testing Ranked 100% Human-Only & Leaderboard endpoints...');
  const guestRanked = await postJson('/api/matchmaking/ranked', { gameId: 'color-clash', locale: 'id' }, gA.token);
  assert(guestRanked.status === 403 && guestRanked.data.error === 'ACCOUNT_REQUIRED', `Expected 403 ACCOUNT_REQUIRED, got ${JSON.stringify(guestRanked)}`);
  console.log('   OK: Guest rejected from Ranked queue (403 ACCOUNT_REQUIRED)');

  const lbRes = await fetch(`${BASE}/api/leaderboard?gameId=color-clash&seasonId=s1`);
  const lbData = await lbRes.json();
  assert(lbRes.status === 200 && Array.isArray(lbData.entries), `Unexpected leaderboard: ${JSON.stringify(lbData)}`);
  console.log(`   OK: GET /api/leaderboard returned ${lbData.entries.length} entries (source=${lbData.source})`);

  if (TEST_SUPABASE_JWT_SECRET) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const u1Token = signSupabaseTestJwt(
      { sub: '00000000-0000-4000-8000-000000000001', email: 'ranker1@example.com', user_metadata: { nickname: 'RankerOne', locale: 'id' }, exp },
      TEST_SUPABASE_JWT_SECRET,
    );
    const u2Token = signSupabaseTestJwt(
      { sub: '00000000-0000-4000-8000-000000000002', email: 'ranker2@example.com', user_metadata: { nickname: 'RankerTwo', locale: 'id' }, exp },
      TEST_SUPABASE_JWT_SECRET,
    );

    const badGame = await postJson('/api/matchmaking/ranked', { gameId: 'draw-guess', locale: 'id' }, u1Token);
    assert(badGame.status === 400 && badGame.data.error === 'GAME_NOT_RANKED', `Expected 400 GAME_NOT_RANKED, got ${JSON.stringify(badGame)}`);
    const badUndercover = await postJson('/api/matchmaking/ranked', { gameId: 'undercover', locale: 'id' }, u1Token);
    assert(badUndercover.status === 400 && badUndercover.data.error === 'GAME_NOT_RANKED', `Expected 400 GAME_NOT_RANKED for undercover, got ${JSON.stringify(badUndercover)}`);

    const r1 = await postJson('/api/matchmaking/ranked', { gameId: 'color-clash', locale: 'id' }, u1Token);
    assert(r1.status === 201 && r1.data.mode === 'ranked', `Bad ranked room create: ${JSON.stringify(r1)}`);
    const rCode = r1.data.code;

    const rWs1 = await connectWs(rCode, u1Token);
    const rWelcome1 = await rWs1.waitFor((m) => m.type === 'WELCOME');
    assert(rWelcome1.room.mode === 'ranked', 'Ranked room mode mismatch');

    // Second verified user should match existing ranked room
    const r2 = await postJson('/api/matchmaking/ranked', { gameId: 'color-clash', locale: 'id' }, u2Token);
    assert(r2.data.code === rCode && r2.data.matchedExisting === true, `Expected second user to match ${rCode}, got ${JSON.stringify(r2)}`);

    // Verify ADD_BOT rejected in Ranked mode
    rWs1.send({ type: 'ADD_BOT', difficulty: 'hard' });
    const botErr = await rWs1.waitFor((m) => m.type === 'ERROR' && m.code === 'RANKED_NO_BOTS');
    assert(botErr.code === 'RANKED_NO_BOTS', 'ADD_BOT must fail in Ranked mode');

    // Verify SWITCH_GAME, STOP_MATCH, and REMOVE_MEMBER locked in Ranked mode
    rWs1.send({ type: 'SWITCH_GAME', gameId: 'draw-guess' });
    const switchErr = await rWs1.waitFor((m) => m.type === 'ERROR' && (m.code === 'RANKED_GAME_NOT_ALLOWED' || m.code === 'RANKED_ACTION_LOCKED'));
    assert(Boolean(switchErr.code), 'Game switch must fail in Ranked mode');

    rWs1.send({ type: 'STOP_MATCH' });
    const stopErr = await rWs1.waitFor((m) => m.type === 'ERROR' && m.code === 'RANKED_ACTION_LOCKED');
    assert(stopErr.code === 'RANKED_ACTION_LOCKED', 'STOP_MATCH must fail in Ranked mode');

    // Verify Guest cannot connect WS into Ranked room
    let guestBlocked = false;
    try {
      const badWs = await connectWs(rCode, gA.token);
      badWs.close(1000);
    } catch {
      guestBlocked = true;
    }
    assert(guestBlocked, 'Guest WebSocket must be blocked from joining a Ranked room');

    // Ranked rooms must NOT appear in casual public room browser
    const casualList = await (await fetch(`${BASE}/api/rooms`)).json();
    assert(!casualList.rooms.some((r) => r.code === rCode), 'Ranked room leaked into casual browser!');

    rWs1.close(1000);
    console.log('   OK: Supabase JWT Ranked queue, matching, no-bot, non-ranked switch guard & guest WS block verified');
  } else {
    console.log('   SKIP: Set TEST_SUPABASE_JWT_SECRET to run full Supabase JWT Ranked WS checks');
  }

  console.log('14) Testing Juragan Meja social APIs & Saweria webhook/redeem...');
  const cafeAlpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randCode = `JM-${Array.from({ length: 5 }, () => cafeAlpha[crypto.randomInt(cafeAlpha.length)]).join('')}`;
  const syncRes = await postJson(
    '/api/cafe/sync',
    {
      cafeCode: randCode,
      cafeName: 'Kopi Alice goblok',
      day: 4,
      tier: 2,
      activeBranchId: 'kampus',
      branchCount: 1,
      assetCount: 2,
      unlockedGamesCount: 5,
      netWorth: 450000,
      cash: 120000,
      rating: 4.5,
      duelsWon: 3,
      enabledCosmetics: ['kucing-oren'],
      isSupporter: true,
    },
    gA.token,
  );
  assert(syncRes.status === 200 && syncRes.data.ok === true, `Bad cafe sync: ${JSON.stringify(syncRes)}`);
  assert(syncRes.data.cafe.isSupporter === false, 'Player must NOT spoof supporter status on sync');
  assert(syncRes.data.cafe.cafeName === 'Kopi Alice ******', `Expected censored cafeName, got ${syncRes.data.cafe.cafeName}`);

  const cafeLb = await (await fetch(`${BASE}/api/cafe/leaderboard`)).json();
  assert(Array.isArray(cafeLb.cafes) && cafeLb.cafes.some((c) => c.cafeCode === randCode), 'Synced cafe missing from leaderboard');

  const cafeDetail = await (await fetch(`${BASE}/api/cafe/${randCode}`)).json();
  assert(cafeDetail.cafe && cafeDetail.cafe.cafeCode === randCode, `Bad cafe detail: ${JSON.stringify(cafeDetail)}`);

  const visitRes = await postJson(
    `/api/cafe/${randCode}/visit`,
    { stars: 5, text: 'Mantap banget jangan shit ya!', tip: 999999 },
    gB.token,
  );
  assert(visitRes.status === 200 && visitRes.data.ok === true, `Bad visit: ${JSON.stringify(visitRes)}`);
  assert(visitRes.data.review.text === 'Mantap banget jangan **** ya!', `Visit text not censored: ${visitRes.data.review.text}`);
  assert(visitRes.data.review.tip === 15000, `Visit tip not clamped to 15000: ${visitRes.data.review.tip}`);

  const dupVisitRes = await postJson(
    `/api/cafe/${randCode}/visit`,
    { stars: 4, text: 'Coba lagi', tip: 5000 },
    gB.token,
  );
  assert(dupVisitRes.status === 409 && dupVisitRes.data.error === 'ALREADY_VISITED_TODAY', `Expected 409 ALREADY_VISITED_TODAY, got ${JSON.stringify(dupVisitRes)}`);

  const selfVisitRes = await postJson(
    `/api/cafe/${randCode}/visit`,
    { stars: 5, text: 'Self review', tip: 5000 },
    gA.token,
  );
  assert(selfVisitRes.status === 400 && selfVisitRes.data.error === 'SELF_VISIT', `Expected 400 SELF_VISIT, got ${JSON.stringify(selfVisitRes)}`);

  const donationId = `saweria-test-${Date.now()}`;
  const webhookRes = await postJson('/api/webhooks/saweria', {
    id: donationId,
    donator_name: 'Sultan Kopi',
    donator_email: 'secret@example.com',
    amount_raw: 50000,
    message: `Semangat kafe ${randCode}!`,
  });
  assert(webhookRes.status === 200 && webhookRes.data.ok === true, `Bad Saweria webhook: ${JSON.stringify(webhookRes)}`);

  const wofData = await (await fetch(`${BASE}/api/cafe/wall-of-fame`)).json();
  const wofMatch = (wofData.donations || []).find((d) => d.id === donationId);
  assert(Boolean(wofMatch) && wofMatch.donatorName === 'Sultan Kopi', 'Donation missing from Wall of Fame');
  assert(!('donator_email' in wofMatch) && !('donatorEmail' in wofMatch), 'LEAKED donator_email in Wall of Fame!');

  const aliceSupporterRes = await fetch(`${BASE}/api/supporter/status?cafeCode=${randCode}`, {
    headers: { Authorization: `Bearer ${gA.token}` },
  });
  const aliceSupporter = await aliceSupporterRes.json();
  assert(aliceSupporter.isSupporter === true && aliceSupporter.unlockedCosmetics.length === 4, `Expected Alice supporter unlocked, got ${JSON.stringify(aliceSupporter)}`);

  const redeemRes = await postJson('/api/supporter/redeem', { code: 'ARENACAFE2026' }, gB.token);
  assert(redeemRes.status === 200 && redeemRes.data.isSupporter === true && redeemRes.data.unlockedCosmetics.length === 4, `Bad supporter redeem: ${JSON.stringify(redeemRes)}`);
  console.log('   OK: Cafe sync, leaderboard, friend visit guards, profanity censoring, Saweria webhook/Wall of Fame & redeem verified');

  console.log('\nALL REALTIME INTEGRATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
