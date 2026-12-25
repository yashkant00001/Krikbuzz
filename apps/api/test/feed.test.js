import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';

test('live deliveries are replayed after reconnect', { timeout: 20000 }, async () => {
  const child = spawn(process.execPath, ['src/index.js'], {
    env: { ...process.env, PORT: '0', DATABASE_URL: '', GEMINI_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let socket;
  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.on('data', chunk => {
        const match = chunk.toString().match(/listening on (\d+)/);
        if (match) resolve(Number(match[1]));
      });
      child.once('error', reject);
      child.once('exit', code => reject(new Error(`Server exited: ${code}`)));
    });
    const connect = since => new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=${since}`);
    const nextMessage = (client, type = 'ball') => new Promise(resolve => {
      const listener = data => {
        const message = JSON.parse(data.toString());
        if (message.type === type) { client.off('message', listener); resolve(message); }
      };
      client.on('message', listener);
    });
    socket = connect(0);
    const first = await nextMessage(socket);
    assert.equal(first.type, 'ball');
    assert.equal(first.seq, 1);
    const base = `http://127.0.0.1:${port}/api/matches/demo`;
    const target = (await (await fetch(`${base}/predictions?fanId=test-fan`)).json()).target;
    const submit = body => fetch(`${base}/predictions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const prediction = { fanId: 'test-fan', name: 'Test Fan', ...target, bucket: '6–10' };
    assert.equal((await submit(prediction)).status, 201);
    assert.equal((await submit(prediction)).status, 409);
    assert.equal((await submit({ ...prediction, over: 0 })).status, 409);
    assert.equal((await (await fetch(`${base}/leaderboard`)).json()).leaderboard[0].name, 'Test Fan');
    const sendChat = body => fetch(`${base}/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const incomingChat = nextMessage(socket, 'chat');
    const chatBody = { fanId: 'chat-fan', name: 'Fan', text: 'Great over!' };
    assert.equal((await sendChat(chatBody)).status, 201);
    assert.equal((await incomingChat).message.text, 'Great over!');
    for (let i = 0; i < 4; i++) assert.equal((await sendChat(chatBody)).status, 201);
    assert.equal((await sendChat(chatBody)).status, 429);
    assert.equal((await sendChat({ ...chatBody, fanId: 'other', text: 'shit' })).status, 422);
    const ask = question => fetch(`${base}/ask`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question })
    });
    assert.equal((await ask('')).status, 400);
    assert.match((await (await ask('What is the current score?')).json()).answer, /Mumbai Meteors|Delhi Falcons/);
    socket.close();
    await once(socket, 'close');
    await new Promise(resolve => setTimeout(resolve, 3300));
    socket = connect(first.seq);
    const replay = await nextMessage(socket);
    assert.equal(replay.type, 'ball');
    assert.equal(replay.seq, 2);
  } finally {
    socket?.terminate();
    child.kill();
  }
});
