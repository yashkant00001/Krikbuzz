import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { PrismaClient } from '@prisma/client';
import { demoMatch, scoreBalls, nextBall, ballsAfter } from './cricket.js';
import { buckets, predictionTarget, scorePrediction, leaderboard } from './predictions.js';
import { moderate, takeChatSlot } from './moderation.js';
import { commentary, aiCommentary, askMatch, completedInnings, inningsSummary } from './match-ai.js';
import { connectBus } from './redis-bus.js';
import {
  SESSION_COOKIE, clearSessionCookie, createSessionToken, hashPassword, hashToken,
  normalizeEmail, publicUser, readCookie, sessionCookie, verifyPassword,
} from './auth.js';

try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const db = process.env.DATABASE_URL ? new PrismaClient() : null;
if (process.env.REDIS_URL && !db) throw new Error('Redis broadcasting requires DATABASE_URL.');
if (process.env.SIMULATOR_ENABLED === 'false' && !process.env.REDIS_URL) throw new Error('A secondary instance requires Redis.');
const balls = [];
const predictions = [];
const chat = [];
const chatWindows = new Map();
const commentaryUpdates = new Map();
const publicChat = ({ id, name, text, createdAt }) => ({ id, name, text, createdAt });
const withCommentary = ball => ({ ...ball, commentary: commentaryUpdates.get(ball.seq) ?? commentary(ball) });
if (db) {
  await db.match.upsert({ where: { id: 'demo' }, create: demoMatch, update: {} });
  const saved = await db.ball.findMany({ where: { matchId: 'demo' }, orderBy: { seq: 'asc' } });
  balls.push(...saved.map(({ seq, innings, over, runs, wicket, legal }) => ({ seq, innings, over, runs, wicket, legal })));
  predictions.push(...await db.prediction.findMany({ where: { matchId: 'demo' }, orderBy: { createdAt: 'asc' } }));
  const savedChat = await db.chatMessage.findMany({ where: { matchId: 'demo' }, orderBy: { createdAt: 'desc' }, take: 50 });
  chat.push(...savedChat.reverse());
}

const app = express();
app.use(express.json());
const secureRequest = request => request.secure || request.headers['x-forwarded-proto'] === 'https';
async function currentSession(request) {
  if (!db) return null;
  const authorization = request.headers.authorization;
const bearer = authorization?.match(/^Bearer\s+(\S+)$/i);
const token = authorization
  ? bearer?.[1]
  : readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date()) {
    if (session) await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session;
}

async function requireAuth(request, response, next) {
  try {
    const session = await currentSession(request);

    if (!session) {
      return response.status(401).json({
        error: 'Please login first.',
      });
    }

    request.user = session.user;
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    response.status(500).json({
      error: 'Authentication failed.',
    });
  }
}

function requireAdmin(request, response, next) {
  if (request.user?.role !== 'ADMIN') {
    return response.status(403).json({
      error: 'Admin access required.',
    });
  }

  next();
}
app.post(['/api/auth/register', '/api/auth/signup'], async (request, response) => {
  if (!db) return response.status(503).json({ error: 'Authentication requires DATABASE_URL.' });
  const email = normalizeEmail(request.body?.email);
  const name = typeof request.body?.name === 'string' ? request.body.name.trim() : '';
  const password = request.body?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || name.length > 50 ||
      typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return response.status(400).json({ error: 'Enter a valid email, name, and password of 8–128 characters.' });
  }
  if (await db.user.findUnique({ where: { email } })) {
    return response.status(409).json({ error: 'An account with this email already exists.' });
  }
  try {
    const user = await db.user.create({ data: { email, name, passwordHash: await hashPassword(password) } });
    const token = createSessionToken();
    await db.session.create({
      data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });
    response.setHeader('Set-Cookie', sessionCookie(token, secureRequest(request)));
    return response.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    console.error('Could not register account:', error);
    return response.status(500).json({ error: 'Could not create account.' });
  }
});
app.post('/api/auth/login', async (request, response) => {
  if (!db) return response.status(503).json({ error: 'Authentication requires DATABASE_URL.' });
  const email = normalizeEmail(request.body?.email);
  const password = request.body?.password;
  try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || typeof password !== 'string' || !(await verifyPassword(password, user.passwordHash))) {
      return response.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const token = createSessionToken();
    await db.session.create({
      data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });
    response.setHeader('Set-Cookie', sessionCookie(token, secureRequest(request)));
    return response.json({ token, user: publicUser(user) });
  } catch (error) {
    console.error('Could not authenticate:', error);
    return response.status(500).json({ error: 'Authentication is unavailable. Ensure database migrations are applied.' });
  }
});
app.post('/api/auth/logout', async (request, response) => {
  if (db) {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  response.setHeader('Set-Cookie', clearSessionCookie(secureRequest(request)));
  response.status(204).end();
});
app.get('/api/auth/me', async (request, response) => {
  if (!db) return response.status(503).json({ error: 'Authentication requires DATABASE_URL.' });
  try {
    const session = await currentSession(request);
    if (!session) return response.status(401).json({ user: null });
    response.json({ user: publicUser(session.user) });
  } catch (error) {
    console.error('Could not read session:', error);
    return response.status(500).json({ error: 'Authentication is unavailable. Ensure database migrations are applied.' });
  }
});
const webDist = fileURLToPath(new URL('../../web/dist/', import.meta.url));
app.use(express.static(webDist));
app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
app.post(['/api/admin/simulate', '/api/matches/:id/simulate'], requireAuth, requireAdmin, async (request, response) => {
  if (request.params.id && request.params.id !== 'demo') {
    return response.status(404).json({ error: 'Match not found' });
  }
  try {
    if (process.env.SIMULATOR_ENABLED === 'false') {
      return response.status(503).json({
        error: 'Simulation is disabled on this server.',
      });
    }

    const success = await simulateOneBall();

    if (!success) {
      return response.status(409).json({
        error: 'Simulation is already running.',
      });
    }

    response.json({
      success: true,
      message: 'Ball simulated successfully.',
    });
  } catch (error) {
    response.status(500).json({
      error: 'Simulation failed.',
    });
  }
});
app.get('/api/matches', (_request, response) => response.json({ matches: [demoMatch] }));
app.get('/api/matches/:id', (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  response.json({ match: demoMatch, innings: scoreBalls(balls), lastSeq: balls.at(-1)?.seq ?? 0 });
});
app.get('/api/matches/:id/balls', (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const since = Number(request.query.since ?? 0);
  if (!Number.isSafeInteger(since) || since < 0) return response.status(400).json({ error: 'Invalid sequence' });
  response.json({ balls: ballsAfter(balls, since) });
});
app.get('/api/matches/:id/predictions', requireAuth, (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const mine = predictions.filter(p => p.fanId === request.user.id);
  response.json({ target: predictionTarget(balls), buckets, mine: mine.map(p => ({ ...p, result: scorePrediction(p, balls) })) });
});
app.post('/api/matches/:id/predictions', requireAuth, async (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const { innings, over, bucket } = request.body ?? {};
const fanId = request.user.id;
const name = request.user.name;
  if (typeof fanId !== 'string' || !fanId.length || fanId.length > 100 ||
      typeof name !== 'string' || !name.trim() || name.trim().length > 30 || !buckets.includes(bucket)) {
    return response.status(400).json({ error: 'Enter a name and select a bucket.' });
  }
  const target = predictionTarget(balls);
  if (innings !== target.innings || over !== target.over) return response.status(409).json({ error: 'This over is locked. Refresh your prediction.' });
  if (predictions.some(p => p.fanId === fanId && p.innings === innings && p.over === over)) {
    return response.status(409).json({ error: 'You already predicted this over.' });
  }
  const prediction = { matchId: 'demo', fanId, name: name.trim(), innings, over, bucket };
  predictions.push(prediction);
  try {
    if (db) await db.prediction.create({ data: prediction });
    if (bus) void bus.publish({ type: 'prediction', prediction });
    response.status(201).json({ prediction });
  } catch (error) {
    const index = predictions.indexOf(prediction);
if (index !== -1) predictions.splice(index, 1);

if (error.code === 'P2002') {
  return response.status(409).json({
    error: 'You already predicted this over.'
  });
}
    console.error('Could not save prediction:', error);
    response.status(500).json({ error: 'Could not save prediction.' });
  }
});
app.get('/api/matches/:id/leaderboard', (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  response.json({ leaderboard: leaderboard(predictions, balls) });
});
app.post('/api/matches/:id/ask', async (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const question = request.body?.question;
  if (typeof question !== 'string' || !question.trim() || question.trim().length > 300) {
    return response.status(400).json({ error: 'Enter a question up to 300 characters.' });
  }
  const snapshot = balls.slice();
  response.json({ answer: await askMatch(question.trim(), snapshot) });
});
const summaries = new Map();
app.get('/api/matches/:id/summary', async (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const innings = completedInnings(balls);
  if (!innings) return response.json({ summary: null });
  if (!summaries.has(innings)) {
    const pending = inningsSummary(balls.slice(), innings);
    summaries.set(innings, pending);
    pending.catch(() => summaries.delete(innings));
  }
  response.json({ summary: await summaries.get(innings) });
});
app.get('/api/matches/:id/chat', (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  response.json({ messages: chat.slice(-50).map(publicChat), moderation: process.env.GEMINI_API_KEY ? 'Gemini' : 'Local filter' });
});
app.post('/api/matches/:id/chat', requireAuth, async (request, response) => {
  if (request.params.id !== 'demo') return response.status(404).json({ error: 'Match not found' });
  const { text } = request.body ?? {};
const fanId = request.user.id;
const name = request.user.name;
  if (typeof fanId !== 'string' || !fanId.length || fanId.length > 100 ||
      typeof name !== 'string' || !name.trim() || name.trim().length > 30 ||
      typeof text !== 'string' || !text.trim() || text.trim().length > 300) {
    return response.status(400).json({ error: 'Enter a name and a message up to 300 characters.' });
  }
 let slot;

try {
  if (bus) {
    slot = await bus.takeRateLimit(fanId);
  } else {
    slot = takeChatSlot(chatWindows.get(fanId) ?? []);
    chatWindows.set(fanId, slot.recent);
  }
} catch (error) {
  console.error('Rate limiter failed:', error.message);
  return response.status(503).json({
    error: 'Chat temporarily unavailable.'
  });
}
  if (!slot.allowed) {
    response.set('Retry-After', String(slot.retryAfter));
    return response.status(429).json({ error: 'Limit reached. Try again in ' + slot.retryAfter + ' seconds.' });
  }
  try {
    if (!await moderate(text.trim()) || !await moderate(name.trim())) {
      return response.status(422).json({ error: 'Message blocked by moderation.' });
    }
    const message = { id: randomUUID(), matchId: 'demo', fanId, name: name.trim(), text: text.trim(), createdAt: new Date() };
    if (db) await db.chatMessage.create({ data: message });
    chat.push(message);
    if (chat.length > 50) chat.shift();
    broadcast({ type: 'chat', message: publicChat(message) });
    response.status(201).json({ message: publicChat(message) });
  } catch (error) {
    console.error('Chat processing failed:', error.message);
    response.status(503).json({ error: 'Chat moderation is temporarily unavailable. Please try again.' });
  }
});
app.use('/api', (_request, response) => response.status(404).json({ error: 'API endpoint not found.' }));

const server = createServer(app);
const sockets = new WebSocketServer({ noServer: true });
server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url, 'http://localhost');
  const since = Number(url.searchParams.get('since') ?? 0);
  if (url.pathname !== '/ws' || url.searchParams.get('matchId') !== 'demo' || !Number.isSafeInteger(since) || since < 0) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  sockets.handleUpgrade(request, socket, head, client => {
    const reset = since > (balls.at(-1)?.seq ?? 0);
    if (reset) client.send(JSON.stringify({ type: 'reset' }));
    for (const ball of ballsAfter(balls, reset ? 0 : since)) client.send(JSON.stringify({ type: 'ball', ...withCommentary(ball) }));
    client.send(JSON.stringify({ type: 'chat_history', messages: chat.slice(-50).map(publicChat) }));
    sockets.emit('connection', client, request);
  });
});

let producing = false;

let bus;
let remoteQueue = Promise.resolve();
function broadcast(payload, relay = true) {
  const message = JSON.stringify(payload);
  for (const client of sockets.clients) if (client.readyState === WebSocket.OPEN) client.send(message);
  if (relay && bus) void bus.publish(payload);
}
async function applyRemote(payload) {
  if (payload.type === 'ball') {
    const { type, commentary: text, ...ball } = payload;
    if (ball.seq <= (balls.at(-1)?.seq ?? 0)) return;
    if (ball.seq > (balls.at(-1)?.seq ?? 0) + 1 && db) {
      const missing = await db.ball.findMany({
        where: { matchId: 'demo', seq: { gt: balls.at(-1)?.seq ?? 0, lt: ball.seq } },
        orderBy: { seq: 'asc' }
      });
      for (const row of missing) {
        const { seq, innings, over, runs, wicket, legal } = row;
        const recovered = { seq, innings, over, runs, wicket, legal };
        balls.push(recovered);
        broadcast({ type: 'ball', ...withCommentary(recovered) }, false);
      }
    }
    balls.push(ball);
    if (text) commentaryUpdates.set(ball.seq, text);
  } else if (payload.type === 'chat') {
    if (!chat.some(message => message.id === payload.message.id)) chat.push(payload.message);
    if (chat.length > 50) chat.shift();
  } else if (payload.type === 'commentary') {
    commentaryUpdates.set(payload.seq, payload.commentary);
  } else if (payload.type === 'prediction') {
    const p = payload.prediction;
    if (!predictions.some(item => item.fanId === p.fanId && item.innings === p.innings && item.over === p.over)) predictions.push(p);
    return;
  } else return;
  broadcast(payload, false);
}
bus = await connectBus(payload => {
  remoteQueue = remoteQueue.then(() => applyRemote(payload)).catch(error => console.error('Could not apply match event:', error.message));
});
const syncTimer = bus && process.env.SIMULATOR_ENABLED === 'false' ? setInterval(() => {
  remoteQueue = remoteQueue.then(async () => {
    const saved = await db.ball.findMany({ where: { matchId: 'demo', seq: { gt: balls.at(-1)?.seq ?? 0 } }, orderBy: { seq: 'asc' } });
    for (const { seq, innings, over, runs, wicket, legal } of saved) {
      await applyRemote({ type: 'ball', seq, innings, over, runs, wicket, legal });
    }
    const savedPredictions = await db.prediction.findMany({ where: { matchId: 'demo' } });
    for (const p of savedPredictions) await applyRemote({ type: 'prediction', prediction: p });
    const savedChat = await db.chatMessage.findMany({ where: { matchId: 'demo' }, orderBy: { createdAt: 'desc' }, take: 50 });
    for (const message of savedChat.reverse()) {
      if (!chat.some(item => item.id === message.id)) await applyRemote({ type: 'chat', message: publicChat(message) });
    }
  }).catch(error => console.error('Could not refresh replica:', error.message));
}, 10000) : null;
async function simulateOneBall() {
  if (producing) return false;

  producing = true;

  try {
    const ball = nextBall(balls);

    if (db) {
      await db.ball.create({ data: { matchId: 'demo', ...ball } });
    }

    balls.push(ball);
    broadcast({ type: 'ball', ...withCommentary(ball) });

   if (process.env.GEMINI_API_KEY) {
  aiCommentary(ball)
    .then(text => {
      commentaryUpdates.set(ball.seq, text);
      broadcast({
        type: 'commentary',
        seq: ball.seq,
        commentary: text
      });
    })
    .catch(error => {
      console.error('AI commentary failed:', error.message);
    });
}

    return true;
  } catch (error) {
    console.error('Could not record delivery:', error);
    throw error;
  } finally {
    producing = false;
  }
}
const timer = process.env.SIMULATOR_ENABLED === 'false'
  ? null
  : setInterval(() => {
      simulateOneBall().catch(error => {
        console.error('Simulation failed:', error);
      });
    }, 3000);
const port = Number(process.env.PORT || 3001);
server.listen(port, () => console.log(`Krikbuzz API listening on ${server.address().port}`));
function shutdown() {
  clearInterval(timer);
  clearInterval(syncTimer);
  for (const client of sockets.clients) client.close();
  server.close(async () => {
    if (bus) await bus.close().catch(() => {});
    if (db) await db.$disconnect();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
