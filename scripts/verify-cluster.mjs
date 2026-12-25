import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { PrismaClient } from '@prisma/client';

const url = process.env.CLUSTER_TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== '/krikbuzz_cluster_test' || !process.env.REDIS_URL) {
  throw new Error('Use a dedicated empty krikbuzz_cluster_test database and a test Redis instance.');
}
const db = new PrismaClient({ datasourceUrl: url });
const children = [];
let socket;
async function start(producer) {
  const child = spawn(process.execPath, ['apps/api/src/index.js'], {
    env: { ...process.env, DATABASE_URL: url, PORT: '0', SIMULATOR_ENABLED: String(producer), GEMINI_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  children.push(child);
  const port = await new Promise((resolve, reject) => {
    child.stdout.on('data', data => {
      const match = data.toString().match(/listening on (\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error('API exited: ' + code)));
    child.stderr.on('data', data => process.stderr.write(data));
  });
  return `http://127.0.0.1:${port}`;
}
try {
  assert.equal(await db.match.count(), 0, 'Use an empty dedicated database.');
  const primary = await start(true);
  const replica = await start(false);
  socket = new WebSocket(replica.replace('http:', 'ws:') + '/ws?matchId=demo&since=0');
  const received = new Promise((resolve, reject) => {
    socket.on('error', reject);
    socket.on('message', data => {
      const message = JSON.parse(data.toString());
      if (message.type === 'ball' && message.seq === 1) resolve(message);
    });
  });
  const ball = await received;
  assert.equal(ball.seq, 1);
  const response = await fetch(replica + '/api/matches/demo/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fanId: 'cluster-fan', name: 'Test Fan', text: 'Great match!' })
  });
  assert.equal(response.status, 201);
  await new Promise(resolve => setTimeout(resolve, 500));
  const chat = await (await fetch(primary + '/api/matches/demo/chat')).json();
  assert.equal(chat.messages.at(-1).text, 'Great match!');
  console.log('Two-instance Redis delivery and chat verified.');
} finally {
  socket?.terminate();
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
  }
  await db.$disconnect();
}
