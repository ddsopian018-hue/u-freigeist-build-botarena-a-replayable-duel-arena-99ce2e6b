// BotArena UI: renders duels, steps replays, exports/imports match logs with hash
// verification, and shows the league leaderboard + version comparison.
import { runDuel, exportMatchLogJson, importAndVerifyMatchLog, CAPACITY_PER_PLAYING } from './duel-engine.js';
import { BOT_VERSIONS, BOT_REGISTRY, botLabel } from './bot-strategies.js';
import { runRoundRobinLeague, compareBotVersions } from './league-and-compare.js';

const $ = (id) => document.getElementById(id);
const money = (n) => `$${n.toFixed(2)}`;
const asSeatBot = (bot) => ({ ...bot, name: botLabel(bot) });
let currentLog = null;
let replayTimer = null;

function fillBotPickers() {
  for (const id of ['bot1', 'bot2', 'cmpX', 'cmpY']) {
    $(id).innerHTML = BOT_VERSIONS.map((b) => `<option>${botLabel(b)}</option>`).join('');
  }
  $('bot1').selectedIndex = 1; $('bot2').selectedIndex = 3; // GreedyMargin v2.1 vs SniperCeiling
  $('cmpX').selectedIndex = 0; $('cmpY').selectedIndex = 1; // GreedyMargin v1.0 vs v2.1
}

// Flatten both playings into one replay timeline of 24 rounds.
const timeline = (log) => log.playings.flatMap((p, pi) =>
  p.rounds.map((r) => ({ ...r, playing: pi + 1, seats: p.seats })));

function botCardHtml(seat, log, upto) {
  const rounds = timeline(log).slice(0, upto + 1);
  const last = rounds[rounds.length - 1];
  const name = last ? last.seats[seat] : log.bots[seat === 'A' ? 0 : 1];
  const bot = BOT_REGISTRY[name];
  const capacity = last ? last.capacityAfter[seat] : CAPACITY_PER_PLAYING;
  // Cumulative per BOT (not per seat — seats swap for playing 2).
  const profit = rounds.reduce((s, r) => s + (r.winnerBot === name ? r.profit : 0), 0);
  const won = rounds.filter((r) => r.winnerBot === name).length;
  return `<div class="seat">SEAT ${seat}${seat === 'A' ? ' · <b>★ TIE PRIORITY</b>' : ''}</div>
    <h2>${name}</h2><div class="blurb">${bot ? bot.blurb : ''}</div>
    <div class="bigprofit">${money(profit)}</div>
    <div>profit so far · ${won} orders won</div>
    <div class="capbar"><div class="capfill" style="width:${(capacity / CAPACITY_PER_PLAYING) * 100}%"></div></div>
    <div>Capacity <b>${capacity} / ${CAPACITY_PER_PLAYING}</b> units left this playing${capacity <= 4 ? ' <span style="color:#ffb020">⚠ nearly full — big orders will be invalid bids</span>' : ''}</div>`;
}

function renderDuel(upto) {
  const log = currentLog; if (!log) return;
  const rounds = timeline(log);
  $('seatA').innerHTML = botCardHtml('A', log, upto);
  $('seatB').innerHTML = botCardHtml('B', log, upto);
  const cur = rounds[upto];
  $('roundInfo').innerHTML = `Playing ${cur.playing} of 2<br>Order ${upto % 12 + 1} of 12<br>seed ${log.seed}`;
  $('replayInfo').textContent = `Round ${upto + 1} / ${rounds.length} — ${cur.order.id}: ` +
    (cur.winnerSeat ? `${cur.winnerBot} wins, +${money(cur.profit)} profit` : 'no valid bid, goes to nobody');
  $('orders').innerHTML = rounds.map((r, i) => {
    const bidRow = (seat) => {
      const b = r.bids[seat];
      const label = b.bid === null ? 'pass' : money(b.bid);
      const note = b.invalidReason ? `<span class="bad">✗ ${b.invalidReason}</span>`
        : (r.winnerSeat === seat ? '<span class="ok">✓ wins</span>' : '<span>valid</span>');
      return `<div class="bidrow ${r.winnerSeat === seat ? 'win' : ''}"><span>${seat}: ${r.seats[seat]}</span><span>${label} ${note}</span></div>`;
    };
    return `<div class="order ${i <= upto ? 'shown' : ''} ${i === upto ? 'current' : ''}">
      <h3>${r.order.id} · P${r.playing} · ${r.order.from} → ${r.order.to}</h3>
      <div class="meta">size ${r.order.size} units · ${r.order.distanceKm} km · cost ${money(r.order.cost)} · ceiling ${money(r.order.ceiling)}</div>
      ${bidRow('A')}${bidRow('B')}
      ${r.winnerSeat ? '' : '<div class="nobody">No valid bid — order goes to nobody.</div>'}
    </div>`;
  }).join('');
  const [n1, n2] = log.bots;
  $('verdict').textContent = upto >= rounds.length - 1
    ? (log.winner ? `🏆 ${log.winner} wins the match — ${money(log.totals[n1].profit)} vs ${money(log.totals[n2].profit)} total profit`
      : `🤝 Dead heat — ${money(log.totals[n1].profit)} each`)
    : 'Replaying… step to the end for the verdict';
}

function runCurrentDuel() {
  const bot1 = asSeatBot(BOT_REGISTRY[$('bot1').value]);
  const bot2 = asSeatBot(BOT_REGISTRY[$('bot2').value]);
  currentLog = runDuel(bot1, bot2, Number($('seed').value) || 0);
  $('hashBadge').textContent = `log hash ${currentLog.hash} · seed ${currentLog.seed} (same seed = same log)`;
  $('logText').value = exportMatchLogJson(currentLog);
  $('replayStep').max = timeline(currentLog).length - 1;
  $('replayStep').value = $('replayStep').max;
  renderDuel(Number($('replayStep').max));
}

// Export the match log as a downloadable JSON file.
function downloadMatchLog() {
  if (!currentLog) return;
  const url = URL.createObjectURL(new Blob([exportMatchLogJson(currentLog)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `botarena-seed${currentLog.seed}.json` });
  a.click(); URL.revokeObjectURL(url);
}

// Import a match log, re-simulate it, and hash-verify the replay matches.
function verifyImportedLog(jsonText) {
  try {
    const result = importAndVerifyMatchLog(jsonText, Object.fromEntries(
      Object.entries(BOT_REGISTRY).map(([k, b]) => [k, asSeatBot(b)])));
    $('verifyResult').textContent = result.verified
      ? `✅ Replay verified — imported hash ${result.importedHash} = replay hash ${result.replayHash}`
      : `❌ Hash mismatch — imported ${result.importedHash} ≠ replay ${result.replayHash}`;
    if (result.verified) {
      currentLog = result.replayed;
      $('hashBadge').textContent = `log hash ${currentLog.hash} · imported & verified`;
      $('replayStep').max = timeline(currentLog).length - 1;
      $('replayStep').value = 0; renderDuel(0);
    }
  } catch (err) { $('verifyResult').textContent = `❌ ${err.message}`; }
}

function renderLeague() {
  const { standings, fixtures, seeds } = runRoundRobinLeague(BOT_VERSIONS);
  $('leagueMeta').textContent = `${BOT_VERSIONS.length} bot versions · round-robin · seeds ${seeds.join(', ')} · ${fixtures.length} matches, all replayable`;
  const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
  $('standings').innerHTML = `<table><tr><th>#</th><th>Bot version</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Orders won</th><th>Total profit</th></tr>${
    standings.map((r, i) => `<tr class="${i === 0 ? 'champ' : ''}"><td class="medal">${medals[i] || ''}</td><td>${r.bot}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td>${r.ordersWon}</td><td>${money(r.profit)}</td></tr>`).join('')}</table>`;
  $('fixtures').innerHTML = `<table><tr><th>Seed</th><th>Fixture</th><th>Winner</th><th>Profit</th><th>Log hash</th></tr>${
    fixtures.map((f) => `<tr><td>${f.seed}</td><td>${f.bots.join(' vs ')}</td><td>${f.winner || 'draw'}</td><td>${f.bots.map((b) => money(f.totals[b].profit)).join(' : ')}</td><td><code>${f.hash}</code></td></tr>`).join('')}</table>`;
}

function renderCompare() {
  const x = BOT_REGISTRY[$('cmpX').value]; const y = BOT_REGISTRY[$('cmpY').value];
  const c = compareBotVersions(x, y);
  const card = (t, cls) => `<div class="card"><h2>${t.bot}</h2><div class="bigprofit" style="color:${cls}">${money(t.profit)}</div>
    <div>${t.wins} match wins · ${t.ordersWon} orders won over ${c.seeds.length} identical seeds</div></div>`;
  $('compareOut').innerHTML = `<div class="verdict">⚖ ${c.verdict}</div>
    <div class="cmp">${card(c.xTotal, '#2ea6ff')}${card(c.yTotal, '#ff5d7a')}</div>
    <table><tr><th>Seed</th><th>${c.xTotal.bot} profit</th><th>${c.yTotal.bot} profit</th><th>Winner</th><th>Log hash</th></tr>${
    c.rows.map((r) => `<tr><td>${r.seed}</td><td>${money(r.x.profit)} (${r.x.ordersWon} orders)</td><td>${money(r.y.profit)} (${r.y.ordersWon} orders)</td><td>${r.winner || 'draw'}</td><td><code>${r.hash}</code></td></tr>`).join('')}</table>`;
}

// Tabs + wiring. ?shot=duel|league|compare|dev deep-links a view (used for screenshots).
function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('on', s.id === `tab-${name}`));
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
$('run').addEventListener('click', runCurrentDuel);
$('exportLog').addEventListener('click', downloadMatchLog);
$('importLog').addEventListener('change', async (e) => { if (e.target.files[0]) verifyImportedLog(await e.target.files[0].text()); });
$('verifyPasted').addEventListener('click', () => verifyImportedLog($('logText').value));
$('replayStep').addEventListener('input', (e) => renderDuel(Number(e.target.value)));
$('prevRound').addEventListener('click', () => { $('replayStep').value = Math.max(0, Number($('replayStep').value) - 1); renderDuel(Number($('replayStep').value)); });
$('nextRound').addEventListener('click', () => { $('replayStep').value = Math.min(Number($('replayStep').max), Number($('replayStep').value) + 1); renderDuel(Number($('replayStep').value)); });
$('playReplay').addEventListener('click', () => {
  clearInterval(replayTimer); let step = 0;
  replayTimer = setInterval(() => {
    $('replayStep').value = step; renderDuel(step);
    if (step++ >= Number($('replayStep').max)) clearInterval(replayTimer);
  }, 650);
});
$('runLeague').addEventListener('click', renderLeague);
$('runCompare').addEventListener('click', renderCompare);

// Keyboard replay: ←/→ step one round, space plays/pauses the replay.
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === 'ArrowLeft') $('prevRound').click();
  else if (e.key === 'ArrowRight') $('nextRound').click();
  else if (e.key === ' ') { e.preventDefault(); $('playReplay').click(); }
});

fillBotPickers();
runCurrentDuel();
renderLeague();
renderCompare();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) showTab(shot);
if (shot === 'replay') { showTab('duel'); $('replayStep').value = 9; renderDuel(9); }
