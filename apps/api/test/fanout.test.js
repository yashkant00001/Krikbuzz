import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

test('a delivery reaches 50 connected fans within one second of each other', { timeout: 15000 }, async () => {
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
  const clients = [];
  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.on('data', chunk => {
        const match = chunk.toString().match(/listening on (\d+)/);
        if (match) resolve(Number(match[1]));
      });
      child.once('error', reject);
      child.once('exit', code => reject(new Error(`Server exited: ${code}`)));
    });
    const arrivals = await Promise.all(Array.from({ length: 50 }, () => new Promise((resolve, reject) => {
      const client = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
      clients.push(client);
      client.on('error', reject);
      client.on('message', data => {
        const message = JSON.parse(data.toString());
        if (message.type === 'ball' && message.seq === 1) resolve(Date.now());
      });
    })));
    assert.ok(Math.max(...arrivals) - Math.min(...arrivals) < 1000);
  } finally {
    for (const client of clients) client.terminate();
    child.kill();
  }
});
