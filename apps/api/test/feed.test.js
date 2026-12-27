import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';

test('live deliveries are replayed after reconnect', {
  timeout: 20000
}, async () => {
  const child = spawn(process.execPath, ['src/index.js'], {
    env: {
      ...process.env,
      PORT: '0',
      DATABASE_URL: '',
      GEMINI_API_KEY: '',
      REDIS_URL: '',
      SIMULATOR_ENABLED: 'true'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let socket;

  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.on('data', chunk => {
        const match = chunk.toString().match(/listening on (\d+)/);
        if (match) resolve(Number(match[1]));
      });

      child.stderr.on('data', chunk => {
        console.error(chunk.toString());
      });

      child.once('error', reject);
      child.once('exit', code =>
        reject(new Error(`Server exited: ${code}`))
      );
    });

    const connect = since => new WebSocket(
      `ws://127.0.0.1:${port}/ws?matchId=demo&since=${since}`
    );

    const nextBall = client => new Promise(resolve => {
      const listener = data => {
        const message = JSON.parse(data.toString());

        if (message.type === 'ball') {
          client.off('message', listener);
          resolve(message);
        }
      };

      client.on('message', listener);
    });

    socket = connect(0);

    const first = await nextBall(socket);

    assert.equal(first.type, 'ball');
    assert.equal(first.seq, 1);

    socket.close();
    await once(socket, 'close');

    await new Promise(resolve => setTimeout(resolve, 3300));

    socket = connect(first.seq);

    const replay = await nextBall(socket);

    assert.equal(replay.type, 'ball');
    assert.equal(replay.seq, first.seq + 1);

    const next = await nextBall(socket);

    assert.equal(next.seq, replay.seq + 1);

  } finally {
    socket?.terminate();
    child.kill();
  }
});