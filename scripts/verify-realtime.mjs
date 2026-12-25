// End-to-end integration test against running local Cloudflare Worker (http://localhost:8787)
const BASE = process.env.REALTIME_URL || 'http://localhost:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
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

function connectWs(code, token, reconnectToken) {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ token });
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

  // Verify room appears in Public Room Browser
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

  console.log('8) Adding Bot & starting match; verifying secret bonus isolation...');
  wsA.send({ type: 'ADD_BOT', difficulty: 'medium' });
  const botState = await wsA.waitFor((m) => m.type === 'ROOM_STATE' && m.room.players.some((p) => p.isBot));
  assert(botState.room.players.length === 3, 'Expected 2 humans + 1 bot');

  wsA.send({ type: 'START_MATCH' });
  const viewA = await wsA.waitFor((m) => m.type === 'GAME_STATE');
  const viewB = await wsB.waitFor((m) => m.type === 'GAME_STATE');
  assert(viewA.view.mySecretBonusColor && viewB.view.mySecretBonusColor, 'Missing player secret bonus color');
  assert(!JSON.stringify(viewB.view.players).includes('secretBonusColor'), 'LEAKED secretBonusColor in players array!');

  // Charlie joins mid-match -> must be Spectator with null secret bonus!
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

  // Verify cleanup: close everyone cleanly
  wsA.close(1000);
  wsB2.close(1000);
  wsC.close(1000);
  console.log('\nALL REALTIME INTEGRATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
