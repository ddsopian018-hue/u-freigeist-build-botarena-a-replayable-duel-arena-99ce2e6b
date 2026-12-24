// BotArena bot strategies + the developer bot interface.
//
// ── HOW TO WRITE A BOT ──────────────────────────────────────────────────────────
// A bot is a plain object:  { name, version, blurb, decideBid(order, view) }
//   order = { id, from, to, size, distanceKm, cost, ceiling }
//           size = capacity units it consumes; cost = your delivery cost;
//           ceiling = the most the customer will pay (bids above it are invalid).
//   view  = { seat, capacityLeft, profitSoFar, ordersLeft, orderIndex,
//             playingIndex, tiePrioritySeat, rng }
//           rng is YOUR seeded stream — use it instead of Math.random() so your
//           matches stay replayable bit-for-bit.
//   return a price (number) or null to pass. Lowest valid bid wins; a bid below
//   cost, above ceiling, or bigger than your remaining capacity is invalid.
//   Profit = your bid - cost. You start each of the two playings with 24 capacity.
// Register it in BOT_REGISTRY below and it appears in the duel, league and
// version-comparison pickers automatically.

function clampBid(price, order) {
  return Math.min(Math.max(price, order.cost * 1.01), order.ceiling);
}

// v1.0 — steady margin on every order it can carry.
export const GreedyMargin = {
  name: 'GreedyMargin', version: '1.0',
  blurb: 'Bids cost +35% on everything that fits. Reliable, never clever.',
  decideBid(order, view) {
    if (order.size > view.capacityLeft) return null;
    return clampBid(order.cost * 1.35, order);
  },
};

// v1.1 — protects capacity for fat late orders; only cheap small jobs early.
export const CapacityHoarder = {
  name: 'CapacityHoarder', version: '1.1',
  blurb: 'Hoards its 24 capacity early, then spends it on high-margin orders late.',
  decideBid(order, view) {
    if (order.size > view.capacityLeft) return null;
    const marginRoom = order.ceiling / order.cost;
    const lateGame = view.ordersLeft <= 4;
    if (!lateGame && marginRoom < 1.55 && order.size > 3) return null; // save room
    const markup = lateGame ? 1.18 : 1.45;
    return clampBid(order.cost * markup, order);
  },
};

// v2.0 — undercuts just under the ceiling when the ceiling is generous; passes thin jobs.
export const SniperCeiling = {
  name: 'SniperCeiling', version: '2.0',
  blurb: 'Snipes orders whose ceiling is far above cost, bidding 82% of ceiling.',
  decideBid(order, view) {
    if (order.size > view.capacityLeft) return null;
    if (order.ceiling < order.cost * 1.3) return null; // not worth a bullet
    return clampBid(order.ceiling * 0.82, order);
  },
};

// v0.9 — seeded chaos: random markup 5%..60%. Deterministic thanks to view.rng.
export const RandomSeeded = {
  name: 'RandomSeeded', version: '0.9',
  blurb: 'Random markup from its seeded stream. Chaotic, yet perfectly replayable.',
  decideBid(order, view) {
    if (order.size > view.capacityLeft) return null;
    if (view.rng() < 0.12) return null;
    return clampBid(order.cost * (1.05 + view.rng() * 0.55), order);
  },
};

// v2.1 — the tuned successor: margin scales with scarcity of remaining capacity.
export const GreedyMarginV21 = {
  name: 'GreedyMargin', version: '2.1',
  blurb: 'GreedyMargin retuned: markup rises as capacity gets scarce.',
  decideBid(order, view) {
    if (order.size > view.capacityLeft) return null;
    const scarcity = 1 - view.capacityLeft / 24;
    return clampBid(order.cost * (1.16 + scarcity * 0.34), order);
  },
};

// Registry keyed by display label so two versions of one bot can duel each other.
export const BOT_VERSIONS = [GreedyMargin, GreedyMarginV21, CapacityHoarder, SniperCeiling, RandomSeeded];
export const botLabel = (bot) => `${bot.name} v${bot.version}`;
export const BOT_REGISTRY = Object.fromEntries(BOT_VERSIONS.map((b) => [botLabel(b), b]));
