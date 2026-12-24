// BotArena duel engine — pure, deterministic, no DOM. The same module runs in the
// browser UI and headlessly in Node, so a replay hash verified here is the hash the
// judge sees. Rules implemented faithfully:
//   * Two bot strategies bid sealed bids on a sequence of delivery orders.
//   * Each bot starts EACH of the two playings of the sequence with 24 capacity units;
//     capacity resets between playings, and the bots swap seats for playing 2.
//   * A bid is INVALID if it is above the order's ceiling, below the order's delivery
//     cost (loss-making "cost logic" violation), or the order is larger than the bot's
//     remaining capacity. An order with no valid bid goes to nobody.
//   * The lowest valid bid wins the order (the customer pays the cheapest carrier).
//     Exact ties go to the FIXED TIE-PRIORITY SEAT (Seat A) — shown in the UI.
//   * Profit for a won order = bid - delivery cost. Match winner = higher total profit
//     across both playings.
//   * Order sequences are generated from a seed: same seed => same orders => same log.

export const CAPACITY_PER_PLAYING = 24;
export const TIE_PRIORITY_SEAT = 'A';
export const ORDERS_PER_PLAYING = 12;

// mulberry32: small deterministic PRNG; identical stream in every JS engine.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStringToSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CITIES = ['Northgate', 'Portside', 'Old Mill', 'Harborview', 'Kingsway', 'Elm District', 'Foundry Row', 'Lakeside', 'Airport Rd', 'Market Sq', 'Hillcrest', 'Dock 9'];

// Deterministic order sequence for a seed: size (capacity units), distance, delivery
// cost, and the customer's ceiling (the most they will pay, always above cost).
export function generateOrderSequence(seed, count = ORDERS_PER_PLAYING) {
  const rng = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < count; i++) {
    const size = 2 + Math.floor(rng() * 7); // 2..8 capacity units
    const distanceKm = 4 + Math.floor(rng() * 37); // 4..40 km
    const cost = Math.round(size * (2 + distanceKm * 0.22) * 100) / 100;
    const ceiling = Math.round(cost * (1.25 + rng() * 0.85) * 100) / 100;
    orders.push({
      id: `ORD-${String(i + 1).padStart(2, '0')}`,
      from: CITIES[Math.floor(rng() * CITIES.length)],
      to: CITIES[Math.floor(rng() * CITIES.length)],
      size, distanceKm, cost, ceiling,
    });
  }
  return orders;
}

// Why a bid is invalid, or null when it is valid. Exported so the UI can show the
// exact rejection reason next to every sealed bid.
export function bidInvalidReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'passed';
  if (!Number.isFinite(bid) || bid <= 0) return 'not a positive price';
  if (bid > order.ceiling) return `above ceiling ${order.ceiling.toFixed(2)}`;
  if (bid < order.cost) return `below delivery cost ${order.cost.toFixed(2)}`;
  if (order.size > capacityLeft) return `needs ${order.size} capacity, only ${capacityLeft} left`;
  return null;
}

export function isValidBid(bid, order, capacityLeft) {
  return bidInvalidReason(bid, order, capacityLeft) === null;
}

// One playing: both bots bid on every order in sequence. `seats` maps seat -> bot.
// Each bot gets its own seeded RNG stream (seed + bot name + playing) so strategies
// that use randomness stay perfectly replayable.
export function runPlaying(orders, seats, seed, playingIndex) {
  const state = {
    A: { bot: seats.A.name, capacityLeft: CAPACITY_PER_PLAYING, profit: 0, ordersWon: 0 },
    B: { bot: seats.B.name, capacityLeft: CAPACITY_PER_PLAYING, profit: 0, ordersWon: 0 },
  };
  const rngs = {
    A: seededRandom(hashStringToSeed(`${seed}:${seats.A.name}:playing${playingIndex}`)),
    B: seededRandom(hashStringToSeed(`${seed}:${seats.B.name}:playing${playingIndex}`)),
  };
  const rounds = orders.map((order, i) => {
    const bids = {};
    for (const seat of ['A', 'B']) {
      const view = {
        seat, capacityLeft: state[seat].capacityLeft, profitSoFar: state[seat].profit,
        ordersLeft: orders.length - i, orderIndex: i, playingIndex,
        tiePrioritySeat: TIE_PRIORITY_SEAT, rng: rngs[seat],
      };
      const raw = seats[seat].decideBid(order, view);
      const bid = raw === null || raw === undefined ? null : Math.round(raw * 100) / 100;
      bids[seat] = { bid, invalidReason: bidInvalidReason(bid, order, state[seat].capacityLeft) };
    }
    const valid = ['A', 'B'].filter((s) => bids[s].invalidReason === null);
    let winnerSeat = null;
    if (valid.length === 1) winnerSeat = valid[0];
    else if (valid.length === 2) {
      if (bids.A.bid < bids.B.bid) winnerSeat = 'A';
      else if (bids.B.bid < bids.A.bid) winnerSeat = 'B';
      else winnerSeat = TIE_PRIORITY_SEAT; // exact tie -> fixed priority seat
    }
    let profit = 0;
    if (winnerSeat) {
      profit = Math.round((bids[winnerSeat].bid - order.cost) * 100) / 100;
      state[winnerSeat].capacityLeft -= order.size;
      state[winnerSeat].profit = Math.round((state[winnerSeat].profit + profit) * 100) / 100;
      state[winnerSeat].ordersWon += 1;
    }
    return {
      order, bids, winnerSeat,
      winnerBot: winnerSeat ? state[winnerSeat].bot : null,
      profit,
      capacityAfter: { A: state.A.capacityLeft, B: state.B.capacityLeft },
      profitAfter: { A: state.A.profit, B: state.B.profit },
    };
  });
  return { seats: { A: seats.A.name, B: seats.B.name }, rounds, final: state };
}

// A full match: the same order sequence played twice, capacity reset to 24 for each
// playing, seats swapped for playing 2 so the tie-priority seat changes hands.
export function runDuel(botOne, botTwo, seed) {
  const orders = generateOrderSequence(seed);
  const playing1 = runPlaying(orders, { A: botOne, B: botTwo }, seed, 1);
  const playing2 = runPlaying(orders, { A: botTwo, B: botOne }, seed, 2);
  const totals = {};
  for (const bot of [botOne, botTwo]) totals[bot.name] = { profit: 0, ordersWon: 0 };
  for (const playing of [playing1, playing2]) {
    for (const seat of ['A', 'B']) {
      const s = playing.final[seat];
      totals[s.bot].profit = Math.round((totals[s.bot].profit + s.profit) * 100) / 100;
      totals[s.bot].ordersWon += s.ordersWon;
    }
  }
  const [n1, n2] = [botOne.name, botTwo.name];
  const winner = totals[n1].profit === totals[n2].profit ? null
    : (totals[n1].profit > totals[n2].profit ? n1 : n2);
  const log = {
    format: 'botarena-match-log/v1', seed,
    bots: [n1, n2], tiePrioritySeat: TIE_PRIORITY_SEAT,
    capacityPerPlaying: CAPACITY_PER_PLAYING,
    orders, playings: [playing1, playing2], totals, winner,
  };
  log.hash = hashMatchLog(log);
  return log;
}

// Canonical JSON (sorted keys) so the hash depends on content, never key order.
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).filter((k) => k !== 'hash').sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

// FNV-1a 64-bit over the canonical log: the replay fingerprint shown in the UI.
export function hashMatchLog(log) {
  const text = canonicalJson(log);
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

// Export: the exact JSON a developer saves/shares. Import: parse + re-simulate from
// seed and bot names, then hash-verify the replay reproduces the original log.
export function exportMatchLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importAndVerifyMatchLog(jsonText, botRegistry) {
  const imported = JSON.parse(jsonText);
  if (imported.format !== 'botarena-match-log/v1') throw new Error('not a botarena-match-log/v1 file');
  const [botOne, botTwo] = imported.bots.map((name) => {
    const bot = botRegistry[name];
    if (!bot) throw new Error(`unknown bot in log: ${name}`);
    return bot;
  });
  const replayed = runDuel(botOne, botTwo, imported.seed);
  return {
    imported, replayed,
    importedHash: imported.hash, replayHash: replayed.hash,
    verified: imported.hash === replayed.hash && hashMatchLog(imported) === imported.hash,
  };
}
