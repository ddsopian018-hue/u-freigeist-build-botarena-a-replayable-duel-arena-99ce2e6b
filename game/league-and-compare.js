// BotArena league + version comparison, built on the same deterministic duel engine.
import { runDuel } from './duel-engine.js';
import { botLabel } from './bot-strategies.js';

const asSeatBot = (bot) => ({ ...bot, name: botLabel(bot) });

// Round-robin league: every bot version plays every other over several seeds.
// Standings sort by match wins, then total profit. Fully deterministic per seed set.
export function runRoundRobinLeague(botVersions, seeds = [101, 202, 303]) {
  const table = new Map(botVersions.map((b) => [botLabel(b), {
    bot: botLabel(b), played: 0, wins: 0, draws: 0, losses: 0, profit: 0, ordersWon: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < botVersions.length; i++) {
    for (let j = i + 1; j < botVersions.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(asSeatBot(botVersions[i]), asSeatBot(botVersions[j]), seed);
        fixtures.push({ seed, bots: log.bots, winner: log.winner, totals: log.totals, hash: log.hash });
        for (const name of log.bots) {
          const row = table.get(name);
          row.played += 1;
          row.profit = Math.round((row.profit + log.totals[name].profit) * 100) / 100;
          row.ordersWon += log.totals[name].ordersWon;
          if (log.winner === null) row.draws += 1;
          else if (log.winner === name) row.wins += 1;
          else row.losses += 1;
        }
      }
    }
  }
  const standings = [...table.values()].sort((a, b) => b.wins - a.wins || b.profit - a.profit);
  return { standings, fixtures, seeds };
}

// Version comparison: two bot versions, the SAME seed sequence, both seat
// arrangements (the duel itself already swaps seats for playing 2). Side-by-side
// profit / orders / wins per seed, plus an aggregate verdict — the A/B test a
// developer runs before shipping a new bot version.
export function compareBotVersions(botX, botY, seeds = [42, 7, 99, 1234, 2026]) {
  const rows = seeds.map((seed) => {
    const log = runDuel(asSeatBot(botX), asSeatBot(botY), seed);
    const [x, y] = log.bots;
    return {
      seed, hash: log.hash, winner: log.winner,
      x: { bot: x, ...log.totals[x] }, y: { bot: y, ...log.totals[y] },
    };
  });
  const aggregate = (key) => ({
    bot: rows[0][key].bot,
    wins: rows.filter((r) => r.winner === r[key].bot).length,
    profit: Math.round(rows.reduce((s, r) => s + r[key].profit, 0) * 100) / 100,
    ordersWon: rows.reduce((s, r) => s + r[key].ordersWon, 0),
  });
  const xTotal = aggregate('x'); const yTotal = aggregate('y');
  const verdict = xTotal.profit === yTotal.profit ? 'Dead heat on profit'
    : `${xTotal.profit > yTotal.profit ? xTotal.bot : yTotal.bot} earns more on identical seeds`;
  return { rows, xTotal, yTotal, verdict, seeds };
}
