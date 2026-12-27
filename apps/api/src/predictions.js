export const buckets = ['0-5', '6-10', '11+'];

export function predictionTarget(balls) {
  const last = balls.at(-1);
  if (!last) return { innings: 1, over: 0 };
  const inningsBalls = balls.filter(ball => ball.innings === last.innings);
  const legal = inningsBalls.filter(ball => ball.legal).length;
  const wickets = inningsBalls.filter(ball => ball.wicket).length;
  if (legal >= 120 || wickets >= 10 || last.over === 19) return { innings: last.innings + 1, over: 0 };
  return { innings: last.innings, over: last.over + 1 };
}

export function scorePrediction(prediction, balls) {
  const deliveries = balls.filter(ball => ball.innings === prediction.innings && ball.over === prediction.over);
  const legal = deliveries.filter(ball => ball.legal).length;
  const inningsBalls = balls.filter(ball => ball.innings === prediction.innings);
  const ended = inningsBalls.filter(ball => ball.wicket).length >= 10 ||
    inningsBalls.filter(ball => ball.legal).length >= 120 ||
    balls.some(ball => ball.innings > prediction.innings);
  if (legal < 6 && !ended) return null;
  if (!deliveries.length) return { void: true, points: 0 };
  const runs = deliveries.reduce((total, ball) => total + ball.runs, 0);
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  const distance = Math.abs(buckets.indexOf(prediction.bucket.replace(/–/g, '-')) - actual);
  return { runs, actual: buckets[actual], points: distance === 0 ? 10 : distance === 1 ? 3 : 0 };
}

export function leaderboard(predictions, balls) {
  const fans = new Map();
  for (const prediction of predictions) {
    const result = scorePrediction(prediction, balls);
    const fan = fans.get(prediction.fanId) ?? { fanId: prediction.fanId, name: prediction.name, points: 0, scored: 0 };
    if (result && !result.void) { fan.points += result.points; fan.scored++; }
    fans.set(prediction.fanId, fan);
  }
  return [...fans.values()].sort((a, b) => b.points - a.points || b.scored - a.scored || a.name.localeCompare(b.name));
}
