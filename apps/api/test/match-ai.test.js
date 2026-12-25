import test from 'node:test';
import assert from 'node:assert/strict';
import { commentary, localIntent, answerFor, askMatch } from '../src/match-ai.js';

const balls = [
  { seq: 1, innings: 1, over: 0, legal: true, runs: 4, wicket: false },
  { seq: 2, innings: 1, over: 0, legal: true, runs: 0, wicket: true }
];
test('commentary uses recorded delivery outcomes', () => {
  assert.match(commentary(balls[0]), /Four/);
  assert.match(commentary(balls[1]), /wicket/);
});
test('answers use recorded totals and refuse unavailable player data', async () => {
  assert.equal(localIntent('What is the current score?'), 'score');
  assert.match(answerFor('score', balls), /4\/1 after 0.2 overs/);
  assert.match(answerFor('rate', balls), /12.00/);
  assert.match(await askMatch('Who is the top scorer?', balls), /not available/);
  assert.match(answerFor('score', []), /no recorded deliveries/);
});
