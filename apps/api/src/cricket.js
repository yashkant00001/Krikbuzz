export const demoMatch = { id: 'demo', homeTeam: 'Mumbai Meteors', awayTeam: 'Delhi Falcons', status: 'live' };

export function scoreBalls(balls) {
  const innings = {};
  for (const ball of balls) {
    const score = innings[ball.innings] ??= { runs: 0, wickets: 0, legalBalls: 0 };
    score.runs += ball.runs;
    score.wickets += Number(ball.wicket);
    score.legalBalls += Number(ball.legal);
  }
  for (const score of Object.values(innings)) {
    score.overs = `${Math.floor(score.legalBalls / 6)}.${score.legalBalls % 6}`;
    score.runRate = score.legalBalls ? Number((score.runs * 6 / score.legalBalls).toFixed(2)) : 0;
  }
  return innings;
}

export function nextBall(balls, random = Math.random) {
  const previous = balls.at(-1);
  let innings = previous?.innings ?? 1;
  let score = scoreBalls(balls)[innings] ?? { legalBalls: 0, wickets: 0 };
  if (score.legalBalls >= 120 || score.wickets >= 10) {
    innings += 1;
    score = { legalBalls: 0, wickets: 0 };
  }
  const outcome = random();
  const legal = outcome >= 0.06;
  const wicket = legal && outcome < 0.11;
  const runs = !legal ? 1 : wicket ? 0 : outcome < 0.38 ? 0 : outcome < 0.66 ? 1 : outcome < 0.78 ? 2 : outcome < 0.91 ? 4 : 6;
  return { seq: (previous?.seq ?? 0) + 1, innings, over: Math.floor(score.legalBalls / 6), runs, wicket, legal };
}

export function ballsAfter(balls, since) {
  return balls.filter(ball => ball.seq > since);
}
