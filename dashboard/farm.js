/* Launch Ledger farm plan — one UMD module shared by the CLI (require) and the page (window.Farm), so board.json, page and screenshot agree. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Farm = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RETRO = { dex: 0.08, lend: 0.07, cdp: 0.07, curator: 0.06, restaking: 0.06, chain: 0.05, payments: 0.05, rwa: 0.04 };
  var FEE_PCT = { dex: 0.01, lend: 0.005, cdp: 0.005, curator: 0.008, restaking: 0.004, chain: 0.006, payments: 0.01, rwa: 0.006 };
  var FIXED = { dex: 60, lend: 40, cdp: 40, curator: 90, restaking: 20, chain: 400, payments: 30, rwa: 120 };
  var GAS = { ethereum: 9, arbitrum: 0.4, base: 0.3, optimism: 0.4, polygon: 0.1, solana: 0.02, binance: 0.3, bsc: 0.3, avalanche: 0.4, sui: 0.05, monad: 0.1, tron: 0.6, plazma: 0.1, plasma: 0.1, flare: 0.2, ink: 0.2, bob: 0.2, sonic: 0.2, mantle: 0.2, linea: 0.3, scroll: 0.3, unichain: 0.2, katana: 0.2, berachain: 0.2, stellar: 0.01, algorand: 0.01, noble: 0.05, bittensor: 0.1 };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var a = Math.abs(n);
    if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(x) { var v = x * 100; if (v > 0 && v < 0.01) return v.toFixed(4) + '%'; return v.toFixed(2) + '%'; }
  function round2sig(n) {
    if (!(n > 0)) return 0;
    var d = Math.floor(Math.log10(n));
    var p = Math.pow(10, d - 1);
    return Math.round(n / p) * p;
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function cls(category) {
    var c = (category || '').toLowerCase();
    if (/restak|liquid stak|staking pool|staking/.test(c)) return 'restaking';
    if (/rwa|real world/.test(c)) return 'rwa';
    if (/lend/.test(c)) return 'lend';
    if (/cdp|collateral|stable/.test(c)) return 'cdp';
    if (/curator|allocator|liquidity manager|risk/.test(c)) return 'curator';
    if (/chain|payments|payment/.test(c)) return 'chain';
    if (/dex|yield|farm|basis|leveraged/.test(c)) return 'dex';
    return 'other';
  }
  function retroPct(category) { return RETRO[cls(category)] !== undefined ? RETRO[cls(category)] : 0.06; }
  function feePct(category) { return FEE_PCT[cls(category)] !== undefined ? FEE_PCT[cls(category)] : 0.008; }
  function fixedFee(category) { return FIXED[cls(category)] !== undefined ? FIXED[cls(category)] : 80; }
  function gasOf(chain) { var g = GAS[String(chain || '').toLowerCase()]; return g === undefined ? 2 : g; }

  function depositFor(tvl) { return round2sig(clamp(0.0005 * (tvl || 0), 1000, 50000)); }
  function holdDaysFor(age) { return Math.round(clamp(30 + (age === null || age === undefined ? 365 : age) / 10, 45, 120)); }
  function feesFor(row, deposit, hold) {
    var chain = row.chains && row.chains.length ? row.chains[0] : 'its chain';
    return Math.round(gasOf(chain) * 14 + feePct(row.category) * deposit * (hold / 365) + fixedFee(row.category));
  }

  // The category core action and the qualifying condition, in farmer's words. Category-level, never a name.
  function core(category, name, chain, deposit) {
    var k = cls(category);
    var cap = '$' + deposit.toLocaleString('en-US');
    if (k === 'curator') return 'Deposit ' + cap + ' into ' + name + '\u2019s managed vault/market cohort on ' + chain + '.';
    if (k === 'rwa') return 'Complete KYC, then subscribe ' + cap + ' to ' + name + '\u2019s allocation window on ' + chain + '.';
    if (k === 'lend') return 'Supply ' + cap + ' of USDC to ' + name + ' on ' + chain + ', then a borrow loop at \u226440% to compound points.';
    if (k === 'cdp') return 'Mint the stable against ' + cap + ' of collateral on ' + name + ' (' + chain + ') and keep the debt near 40%.';
    if (k === 'restaking') return 'Restake ' + cap + ' of ETH/LST into ' + name + '\u2019s operator set on ' + chain + ' and keep the receipt.';
    if (k === 'chain') return 'Bridge ' + cap + ' onto ' + chain + ' and seed real activity in ' + name + '\u2019s native app (node, channels or relaying).';
    return 'Provide ' + cap + ' of stable-heavy liquidity to ' + name + '\u2019s deepest pool on ' + chain + ' and hedge the delta.';
  }
  function bridgeLine(chain) {
    var c = String(chain || '').toLowerCase();
    if (c === 'solana') return 'Bridge or buy USDC onto Solana (Wormhole/Mayan), about $2';
    if (c === 'noble') return 'Route USDC over IBC to Noble through its native transfer, about $1';
    if (c === 'ethereum') return 'Bridge to Ethereum with Across or Relay, about $12';
    if (c === 'bitcoin' || c === 'bittensor') return 'Acquire the chain\u2019s asset on a CEX and withdraw to a self-custody wallet';
    return 'Bridge to ' + chain + ' with Across/Relay or the native bridge';
  }

  var CAP = 50000, HORIZON = 84, CAPCOST = 0.02;
  // Eight structured steps (Action/Venue, cash cost, active time, wait/hold) + the numbers. One holding period
  // (HORIZON) is used by both the plan and the verdict, so they never disagree.
  function planTable(row) {
    var tvl = row.tvl_usd || 0;
    var fdv = row.if_launch_usd || row.implied_value_usd || 1;
    var odds = row.odds == null ? 1 : row.odds;
    var chain = row.chains && row.chains.length ? row.chains[0] : 'its chain';
    var deposit = depositFor(tvl);
    var retro = retroPct(row.category);
    var pool = Math.round(fdv * retro);
    var share = tvl > 0 ? deposit / tvl : 0;
    var est = Math.round(odds * fdv * retro * share);
    var fees = feesFor(row, deposit, HORIZON);
    var hours = Math.max(3, Math.round(2 + HORIZON / 30));
    var wkGas = Math.round(gasOf(chain) * 2);
    var pct2 = function (x) { var v = x * 100; return (v > 0 && v < 1 ? v.toFixed(2) : v.toFixed(0)) + '%'; };
    var rows = [
      { a: 'Size the drop', v: 'a ' + Math.round(retro * 100) + '% retro pool on the ' + usd(fdv) + ' if-launch value is ' + usd(pool) + ' to depositors; a ' + usd(deposit) + ' position is ' + pct(share) + ' of TVL, so est. allocation ' + usd(est) + ' at ' + pct2(odds) + ' launch odds', cash: '$0', active: '30 min', wait: '—' },
      { a: 'Fund the wallet · ' + chain, v: bridgeLine(chain), cash: usd(gasOf(chain) * 2), active: '20 min', wait: '—' },
      { a: 'Enter position · ' + chain, v: core(row.category, row.name, chain, deposit), cash: usd(gasOf(chain) * 2) + ' gas', active: '25 min', wait: '—' },
      { a: 'Qualify / maintain', v: 'one qualifying action a week; no published eligibility rule is assumed', cash: usd(wkGas) + '/wk', active: '10 min/wk', wait: HORIZON + ' d' },
      { a: 'Hold', v: 'keep the position the full ' + HORIZON + ' days; expected carry offsets the gas', cash: '$0', active: '—', wait: HORIZON + ' d' },
      { a: 'Monitor', v: 'watch the token flag on DefiLlama and the official claims page weekly; keep a transaction log', cash: '$0', active: '15 min/wk', wait: HORIZON + ' d' },
      { a: 'Exit', v: 'claim, sell ~50% into strength (−30% dilution wk 1), vest or stake the rest, ~0.3% slippage', cash: usd(Math.round(deposit * 0.003)), active: '1-3 d', wait: '1-3 d' },
      { a: 'Tally', v: 'cash fees ' + usd(fees) + ' + capital cost + ' + hours + 'h active over ' + HORIZON + ' days; see the verdict line', cash: usd(fees), active: hours + ' h total', wait: HORIZON + ' d' }
    ];
    return rows;
  }
  function plan(row) { return planTable(row).map(function (r) { return r.a + ' — ' + r.v + ' (cash ' + r.cash + ' · active ' + r.active + ' · wait ' + r.wait + ')'; }); }
  // Farm verdict from the same numbers: expected allocation net of fees and capital cost, and per active hour.
  function econ(row) {
    var tvl = row.tvl_usd || 0;
    var fdv = row.if_launch_usd || row.implied_value_usd || 1;
    var odds = row.odds == null ? 1 : row.odds;
    var deposit = Math.min(CAP, Math.max(0, tvl * 0.05));
    var share = tvl > 0 ? deposit / tvl : 0;
    var retro = retroPct(row.category);
    var fees = feesFor(row, deposit, HORIZON);
    var capCost = deposit * CAPCOST * (HORIZON / 365);
    var pool = fdv * retro;
    var est = odds * pool * share;
    var net = est - fees - capCost;
    var hours = Math.max(3, Math.round(2 + HORIZON / 30));
    var netHour = net / hours;
    var vd = net >= 200 ? 'Farm' : net > 0 ? 'Marginal' : 'Skip';
    var beShare = odds * pool > 0 ? (fees + capCost) / (odds * pool) : 1;
    var beOdds = pool * share > 0 ? (fees + capCost) / (pool * share) : 1;
    return { verdict: vd, net: Math.round(net), net_hour: Math.round(netHour), position: Math.round(deposit), fees: Math.round(fees), est: Math.round(est), break_even_share: beShare, break_even_odds: beOdds, capCost: Math.round(capCost), hours: hours, horizon: HORIZON };
  }

  return { plan: plan, planTable: planTable, econ: econ, depositFor: depositFor, holdDaysFor: holdDaysFor, retroPct: retroPct, feesFor: feesFor, _cls: cls };
});
/* END farm.js */
