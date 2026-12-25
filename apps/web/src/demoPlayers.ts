type Delivery = { innings: number; over: number; runs: number; wicket: boolean; legal: boolean };

const squads = {
  Mumbai: {
    batters: ['Arjun Mehta', 'Rohan Desai', 'Kabir Shah', 'Dev Kapoor', 'Ishaan Rao', 'Neel Joshi', 'Vihaan Patel', 'Aarav Nair', 'Aditya Singh', 'Sahil Verma', 'Manav Iyer'],
    bowlers: ['Sahil Verma', 'Manav Iyer', 'Aarav Nair', 'Neel Joshi', 'Vihaan Patel']
  },
  Delhi: {
    batters: ['Veer Khanna', 'Rishab Malhotra', 'Ayaan Sethi', 'Dhruv Batra', 'Yash Arora', 'Reyansh Gill', 'Kabir Sood', 'Om Tyagi', 'Kunal Rana', 'Parth Malik', 'Rajat Bedi'],
    bowlers: ['Kunal Rana', 'Parth Malik', 'Rajat Bedi', 'Reyansh Gill', 'Kabir Sood']
  }
};

export function currentPlayers(balls: Delivery[], innings: number) {
  const batting = innings % 2 === 1 ? squads.Mumbai : squads.Delhi;
  const bowling = innings % 2 === 1 ? squads.Delhi : squads.Mumbai;
  let striker = 0, nonStriker = 1, next = 2, legal = 0;
  const runs = Array<number>(11).fill(0);
  const faced = Array<number>(11).fill(0);
  for (const ball of balls) {
    if (ball.innings !== innings) continue;
    runs[striker] += ball.legal ? ball.runs : 0;
    if (ball.legal) faced[striker]++;
    if (ball.wicket) {
      if (next < 11) striker = next++;
    } else if (ball.legal && ball.runs % 2 === 1) {
      [striker, nonStriker] = [nonStriker, striker];
    }
    if (ball.legal && ++legal % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  }
  const over = Math.floor(legal / 6);
  return {
    striker: { name: batting.batters[striker], runs: runs[striker], balls: faced[striker] },
    nonStriker: { name: batting.batters[nonStriker], runs: runs[nonStriker], balls: faced[nonStriker] },
    bowler: bowling.bowlers[over % bowling.bowlers.length]
  };
}
