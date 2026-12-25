import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBalls, nextBall, ballsAfter } from '../src/cricket.js';

test('score counts extras and only legal deliveries toward overs', () => {
  const balls = [
    { seq: 1, innings: 1, runs: 4, legal: true, wicket: false },
    { seq: 2, innings: 1, runs: 1, legal: false, wicket: false },
    { seq: 3, innings: 1, runs: 0, legal: true, wicket: true }
  ];
  assert.deepEqual(scoreBalls(balls)[1], { runs: 5, wickets: 1, legalBalls: 2, overs: '0.2', runRate: 15 });
  assert.deepEqual(ballsAfter(balls, 2).map(ball => ball.seq), [3]);
});

test('simulator advances to the next innings after ten wickets', () => {
  const balls = Array.from({ length: 10 }, (_, i) => ({
    seq: i + 1, innings: 1, over: Math.floor(i / 6), runs: 0, wicket: true, legal: true
  }));
  assert.deepEqual(nextBall(balls, () => 0.2), {
    seq: 11, innings: 2, over: 0, runs: 0, wicket: false, legal: true
  });
});

test('simulator advances overs after six legal balls', () => {
  const balls = Array.from({ length: 6 }, (_, i) => ({
    seq: i + 1, innings: 1, over: 0, runs: 1, wicket: false, legal: true
  }));
  assert.equal(nextBall(balls, () => 0.5).over, 1);
});
