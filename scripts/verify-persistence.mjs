import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { PrismaClient } from '@prisma/client';

const url = process.env.PERSISTENCE_TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== '/krikbuzz_persistence_test') {
  throw new Error('Use a dedicated krikbuzz_persistence_test database via PERSISTENCE_TEST_DATABASE_URL.');
}
const db = new PrismaClient({ datasourceUrl: url });
let child;
async function start() {
  child = spawn(process.execPath, ['apps/api/src/index.js'], {
    env: { ...process.env, DATABASE_URL: url, PORT: '0', GEMINI_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const port = await new Promise((resolve, reject) => {
    child.stdout.on('data', chunk => {
      const match = chunk.toString().match(/listening on (\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error('API exited before startup: ' + code)));
    child.stderr.on('data', chunk => process.stderr.write(chunk));
  });
  return `http://127.0.0.1:${port}/api/matches/demo`;
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  await exited;
}
async function post(base, path, body) {
  const response = await fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(response.status, 201, await response.text());
}
try {
  assert.equal(await db.match.count(), 0, 'Use an empty dedicated test database.');
  let base = await start();
  await post(base, '/predictions', { fanId: 'persistence-test', name: 'Test Fan', innings: 1, over: 0, bucket: '6–10' });
  await post(base, '/chat', { fanId: 'persistence-test', name: 'Test Fan', text: 'Great match!' });
  await new Promise(resolve => setTimeout(resolve, 3300));
  await stop();
  const saved = await db.ball.findMany({ where: { matchId: 'demo' }, orderBy: { seq: 'asc' } });
  assert.ok(saved.length > 0, 'Expected a persisted delivery.');
  let legal = saved.filter(b => b.legal).length;
  let runs = saved.reduce((sum, b) => sum + b.runs, 0);
  let seq = saved.at(-1).seq;
  assert.ok(legal < 6, 'Test setup must stop during the first over.');
  while (legal < 6) {
    const add = runs < 6 ? 6 : 0;
    await db.ball.create({ data: { matchId: 'demo', seq: ++seq, innings: 1, over: 0, runs: add, legal: true, wicket: false } });
    runs += add;
    legal++;
  }
  base = await start();
  const history = await (await fetch(base + '/balls')).json();
  assert.ok(history.balls.length >= 6);
  const chat = await (await fetch(base + '/chat')).json();
  assert.equal(chat.messages[0].text, 'Great match!');
  const predictions = await (await fetch(base + '/predictions?fanId=persistence-test')).json();
  assert.equal(predictions.mine[0].result.points, 10);
  const board = await (await fetch(base + '/leaderboard')).json();
  assert.equal(board.leaderboard[0].points, 10);
  console.log('Persistence verified across API restart: deliveries, chat, predictions and leaderboard.');
} finally {
  await stop();
  await db.$disconnect();
}
