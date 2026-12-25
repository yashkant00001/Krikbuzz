import test from 'node:test';
import assert from 'node:assert/strict';
import { predictionTarget, scorePrediction, leaderboard } from '../src/predictions.js';

test('target moves past an over as soon as its first delivery starts', () => {
  assert.deepEqual(predictionTarget([]), { innings: 1, over: 0 });
  assert.deepEqual(predictionTarget([{ innings: 1, over: 0, legal: false }]), { innings: 1, over: 1 });
  assert.deepEqual(predictionTarget([{ innings: 1, over: 19, legal: true }]), { innings: 2, over: 0 });
});

test('scores exact, adjacent and distant buckets after an over ends', () => {
  const balls = Array.from({ length: 6 }, () => ({ innings: 1, over: 0, legal: true, runs: 2 }));
  const prediction = { innings: 1, over: 0, fanId: 'a', name: 'A', bucket: '11+' };
  assert.equal(scorePrediction(prediction, balls.slice(0, 5)), null);
  assert.equal(scorePrediction(prediction, balls).points, 10);
  assert.equal(scorePrediction({ ...prediction, bucket: '6–10' }, balls).points, 3);
  assert.equal(scorePrediction({ ...prediction, bucket: '0–5' }, balls).points, 0);
  assert.equal(leaderboard([prediction], balls)[0].points, 10);
});
