// Launch Ledger model — one sealed snapshot in, one ranked ledger out (Node 22, standard library only).
//
// Two fitted models, both on the snapshot's own records, plus a full 758-protocol disposition ledger:
//
//  A. VALUE (size curve). Among live-token protocols we regress log(mcap_usd / tvl_usd) on log10(tvl_usd)
//     and a shrunk category effect: log(mult) = a + b*log10(tvl) + effect_cat. The result is a fitted
//     FDV/TVL multiple that falls as TVL rises — so a $2.75B protocol gets a small multiple, not a flat one.
//     if_launch_usd = tvl * exp(a + b*log10(tvl) + effect_cat).
//  B. ODDS (token record). A logistic model on (log TVL, 7-day change, days without a token) predicts the
//     probability a pre-token protocol records a token; implied = if_launch * odds.
// Holdout: a deterministic 1-in-4 split reports the median multiplicative error of the value model vs a flat
// baseline, the P25/P75 residual band and its coverage, and the odds model's Brier score. No names in code.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'ledger-2';
export const EARLY_ROWS = 160;
export const EARLY_TVL_MIN = 2_000_000;

// Winsorising bounds for an FDV/TVL multiple, and the shrinkage strength for a category effect.
const MULT_LO = 0.02;
const MULT_HI = 20;
const CAT_K = 4;
const HOLD_EVERY = 4; // 1-in-4 holdout by deterministic hash

export interface RowData {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  age_est: boolean;
  if_launch_usd: number;
  odds: number;
  implied_value_usd: number;
  multiple: number;
  comp_n: number;
  cat_effect: number;
  token_status: 'pre-token' | 'live';
}

export interface DispGroup {
  key: string;
  label: string;
  reason: string;
  n: number;
  items: string[];
}
export interface Fit {
  a: number;
  b: number;
  m_global: number;
  n_train: number;
  n_holdout: number;
  mult_median_err: number;
  mult_baseline_err: number;
  coverage_pct: number;
  q25: number;
  q75: number;
}
export interface OddsFit {
  coef: [number, number, number, number];
  brier: number;
  base_rate: number;
  n_train: number;
  n_holdout: number;
}
export interface Analysis {
  rows: RowData[];
  comps: Array<[string, string, number, number, number, string]>;
  fit: Fit;
  odds: OddsFit;
  counts: { scanned: number; ranked: number; watchlist: number; live: number; wrappers: number };
  dispositions: DispGroup[];
}

export class SnapshotError extends Error {
  constructor(m: string) { super(m); this.name = 'SnapshotError'; }
}

const DAY_MS = 86_400_000;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const finite = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const log10 = (n: number): number => Math.log(n) / Math.LN10;
const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function median(v: number[]): number {
  if (!v.length) return 0;
  const s = v.slice().sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
function quantile(v: number[], p: number): number {
  if (!v.length) return 0;
  const s = v.slice().sort((x, y) => x - y);
  const i = clamp(p * (s.length - 1), 0, s.length - 1);
  const lo = Math.floor(i), hi = Math.ceil(i);
  return lo === hi ? s[lo]! : s[lo]! + (s[hi]! - s[lo]!) * (i - lo);
}
/** Stable 0..3 bucket from a slug, for a deterministic train/holdout split. */
function bucket(slug: string): number {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return h % HOLD_EVERY;
}

export function isPreToken(p: SnapshotProtocol): boolean { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
const NON_TOKEN_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX', 'Stablecoin Wrapper']);
const WRAPPER_NAME = /wrapped|liquid stak|^st[-_]|[-_]st$|\bbridge\b/i;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
function isWrapper(p: SnapshotProtocol): boolean { return (p.category !== null && NON_TOKEN_CATEGORIES.has(p.category)) || WRAPPER_NAME.test(p.name); }
function primaryChain(p: SnapshotProtocol): string { return p.chains.length ? p.chains[0]! : ''; }

interface Live { p: SnapshotProtocol; x: number; y: number; ratio: number; }
function liveSet(snapshot: Snapshot): Live[] {
  const out: Live[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, MULT_LO, MULT_HI);
    out.push({ p, x: log10(p.tvl_usd), y: Math.log(ratio), ratio });
  }
  return out.sort((a, b) => (a.p.slug < b.p.slug ? -1 : 1));
}
/** Ordinary least squares y = a + b x over the given points. */
function ols(pts: Live[]): { a: number; b: number } {
  const n = pts.length;
  if (n === 0) return { a: Math.log(0.25), b: 0 };
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const q of pts) { sx += q.x; sy += q.y; sxx += q.x * q.x; sxy += q.x * q.y; }
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-9) return { a: sy / n, b: 0 };
  const b = (n * sxy - sx * sy) / den;
  const a = (sy - b * sx) / n;
  return { a, b };
}
/** Shrunk per-category residual effect: effect = (n/(n+k)) * mean(residual). */
function catEffects(pts: Live[], a: number, b: number): Map<string, number> {
  const acc = new Map<string, number[]>();
  for (const q of pts) {
    const c = q.p.category ?? 'Uncategorised';
    if (!acc.has(c)) acc.set(c, []);
    acc.get(c)!.push(q.y - (a + b * q.x));
  }
  const out = new Map<string, number>();
  for (const [c, rs] of acc) out.set(c, (rs.length / (rs.length + CAT_K)) * (rs.reduce((s, v) => s + v, 0) / rs.length));
  return out;
}
function predictMult(tvl: number, cat: string | null, a: number, b: number, eff: Map<string, number>): number {
  const m = Math.exp(a + b * log10(Math.max(tvl, 1)) + (eff.get(cat ?? 'Uncategorised') ?? 0));
  return clamp(m, MULT_LO, MULT_HI);
}

/** Fit the value size-curve on a training split and score it on the holdout. */
function fitValue(live: Live[]): { a: number; b: number; effects: Map<string, number>; fit: Fit } {
  const train = live.filter((q) => bucket(q.p.slug) !== 0);
  const hold = live.filter((q) => bucket(q.p.slug) === 0);
  const { a, b } = ols(train);
  const effects = catEffects(train, a, b);
  const r0 = median(train.map((q) => q.ratio));
  const errs: number[] = [];
  const baseErrs: number[] = [];
  for (const q of hold) {
    const pred = predictMult(q.p.tvl_usd, q.p.category, a, b, effects);
    errs.push(Math.abs(Math.log(q.ratio) - Math.log(pred)));
    baseErrs.push(Math.abs(Math.log(q.ratio) - Math.log(r0)));
  }
  const medErr = errs.length ? Math.exp(median(errs)) : 0;
  const baseErr = baseErrs.length ? Math.exp(median(baseErrs)) : 0;
  const signed = hold.map((q) => Math.log(q.ratio) - Math.log(predictMult(q.p.tvl_usd, q.p.category, a, b, effects)));
  const q25 = quantile(signed, 0.25), q75 = quantile(signed, 0.75);
  let inside = 0;
  for (const e of signed) if (e >= q25 && e <= q75) inside++;
  const coverage = signed.length ? Math.round((inside / signed.length) * 100) : 0;
  return { a, b, effects, fit: { a: round4(a), b: round4(b), m_global: round4(r0), n_train: train.length, n_holdout: hold.length, mult_median_err: round4(medErr), mult_baseline_err: round4(baseErr), coverage_pct: coverage, q25: round4(q25), q75: round4(q75) } };
}

/** Fit the token-odds logistic on (log TVL, 7d change, days without token); score Brier on a holdout. */
function fitOdds(snapshot: Snapshot): OddsFit {
  const ageOf = (p: SnapshotProtocol): number | null => ageDays(snapshot.as_of, p.listed_at);
  const medAge = median(snapshot.protocols.map(ageOf).filter((a): a is number => a !== null)) || 540;
  const feat = (p: SnapshotProtocol): number[] => {
    const age = ageOf(p) ?? medAge;
    return [1, (log10(Math.max(p.tvl_usd, 1)) - 8) / 2, clamp(finite(p.change_7d, 0), -50, 50) / 50, Math.min(age, 1095) / 1095];
  };
  const train: Array<{ x: number[]; y: number }> = [];
  const hold: Array<{ x: number[]; y: number }> = [];
  for (const p of snapshot.protocols) {
    let y: number;
    if (p.mcap_usd !== null && p.mcap_usd > 0) y = 1;
    else if (isPreToken(p) && !isWrapper(p)) y = 0;
    else continue;
    (bucket(p.slug) === 0 ? hold : train).push({ x: feat(p), y });
  }
  const w = [0, 0, 0, 0];
  const lr = 0.5, l2 = 0.002, iters = 700, n = Math.max(train.length, 1);
  for (let it = 0; it < iters; it++) {
    const g = [0, 0, 0, 0];
    for (const s of train) {
      const z = w[0]! * s.x[0]! + w[1]! * s.x[1]! + w[2]! * s.x[2]! + w[3]! * s.x[3]!;
      const err = sigmoid(z) - s.y;
      for (let j = 0; j < 4; j++) g[j]! += err * s.x[j]!;
    }
    for (let j = 0; j < 4; j++) w[j] = w[j]! - lr * (g[j]! / n + l2 * w[j]!);
  }
  let brier = 0;
  for (const s of hold) {
    const z = w[0]! * s.x[0]! + w[1]! * s.x[1]! + w[2]! * s.x[2]! + w[3]! * s.x[3]!;
    brier += (sigmoid(z) - s.y) ** 2;
  }
  brier = hold.length ? brier / hold.length : 0;
  const base = train.length ? train.reduce((s, q) => s + q.y, 0) / train.length : 0.5;
  const coef = [round4(w[0]!), round4(w[1]!), round4(w[2]!), round4(w[3]!)] as [number, number, number, number];
  return { coef, brier: round4(brier), base_rate: round4(base), n_train: train.length, n_holdout: hold.length };
}

/** Build the whole analysis: ranked rows, the fit + holdout metrics, and the 758 disposition ledger. */
export function buildAnalysis(snapshot: Snapshot): Analysis {
  const live = liveSet(snapshot);
  const { a, b, effects, fit } = fitValue(live);
  const odds = fitOdds(snapshot);
  const coef = odds.coef as unknown as number[];
  const medAge = median(snapshot.protocols.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((x): x is number => x !== null)) || 540;

  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const wl = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const s of snapshot.watchlist) { const p = index.get(s); if (p) chosen.set(s, p); }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isPreToken(p) && !isWrapper(p) && !VERSIONED.test(p.name) && !EXCHANGE.test(p.name) && p.tvl_usd >= EARLY_TVL_MIN && p.tvl_usd < snapshot.floor_usd)
    .sort((x, y) => y.tvl_usd - x.tvl_usd || (x.slug < y.slug ? -1 : 1))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const rows: RowData[] = [...chosen.values()].map((p) => {
    const preToken = isPreToken(p);
    const age0 = ageDays(snapshot.as_of, p.listed_at);
    const age_est = age0 === null;
    const age = age0 ?? medAge;
    const mult = predictMult(p.tvl_usd, p.category, a, b, effects);
    const catEff = effects.get(p.category ?? 'Uncategorised') ?? 0;
    const ifLaunch = Math.max(1, Math.round(p.tvl_usd * mult));
    const zc = coef[0]! + coef[1]! * ((log10(Math.max(p.tvl_usd, 1)) - 8) / 2) + coef[2]! * (clamp(finite(p.change_7d, 0), -50, 50) / 50) + coef[3]! * (Math.min(age, 1095) / 1095);
    const od = sigmoid(zc);
    const implied = preToken ? Math.max(1, Math.round(ifLaunch * od)) : Math.max(1, Math.round(Math.max(p.mcap_usd ?? 0, ifLaunch)));
    return {
      rank: 0, slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d, mcap_usd: p.mcap_usd, listed_at: p.listed_at, age_days: age, age_est,
      if_launch_usd: ifLaunch, odds: round4(od), implied_value_usd: implied, multiple: round4(mult), comp_n: 0, cat_effect: round4(catEff), token_status: preToken ? 'pre-token' : 'live',
    };
  });
  rows.sort((x, y) => y.implied_value_usd - x.implied_value_usd || y.tvl_usd - x.tvl_usd || (x.slug < y.slug ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i + 1; });

  // comp count per category among live comps (for the receipt's n).
  const compN = new Map<string, number>();
  for (const q of live) { const c = q.p.category ?? 'Uncategorised'; compN.set(c, (compN.get(c) ?? 0) + 1); }
  for (const r of rows) r.comp_n = compN.get(r.category ?? 'Uncategorised') ?? 0;

  // Full disposition ledger over all 758, mutually exclusive.
  const groups = new Map<string, DispGroup>();
  const add = (key: string, label: string, reason: string, p: SnapshotProtocol): void => {
    if (!groups.has(key)) groups.set(key, { key, label, reason, n: 0, items: [] });
    const g = groups.get(key)!; g.n++; g.items.push(p.name);
  };
  for (const p of snapshot.protocols) {
    if (wl.has(p.slug)) add('watchlist', 'Watchlist · ranked', 'records no token, cleared the house watchlist rule (floor, no token, not wrapped/staked/bridged) — ranked', p);
    else if (chosen.has(p.slug)) add('early', 'Early-stage · ranked', 'pre-token, below the $50M floor, top by TVL — ranked as an early opportunity', p);
    else if (p.mcap_usd !== null && p.mcap_usd > 0) add('live', 'Live token (comps)', 'records a market cap — kept aside as a comparable, never ranked', p);
    else if (p.gecko_id !== null || p.symbol !== null) add('token_nomcap', 'Token, no mcap', 'records a token but no usable market cap — excluded from the value fit', p);
    else if (isWrapper(p)) add('wrapper', 'Wrapped / staked / bridged', 'a wrapped, staked, bridged or exchange product of a token that already trades — excluded', p);
    else if (VERSIONED.test(p.name)) add('versioned', 'Versioned pool', 'a named version/pool of another protocol — excluded', p);
    else if (EXCHANGE.test(p.name)) add('exchange', 'Exchange product', 'begins with an exchange name — excluded', p);
    else add('pretoken_other', 'Pre-token, not ranked', 'pre-token but below the early TVL band or outside the early cap — not ranked', p);
  }
  const dispositions = [...groups.values()].sort((x, y) => y.n - x.n);
  const ranked = rows.length;
  const counts = { scanned: snapshot.protocols.length, ranked, watchlist: snapshot.watchlist.length, live: live.length, wrappers: groups.get('wrapper')?.n ?? 0 };

  const comps = live.slice().sort((x, y) => (y.p.mcap_usd as number) - (x.p.mcap_usd as number)).slice(0, 6).map((q): [string, string, number, number, number, string] => [q.p.name, q.p.category ?? 'Uncategorised', q.p.tvl_usd, q.p.mcap_usd as number, round4(q.ratio), primaryChain(q.p)]);

  return { rows, comps, fit, odds, counts, dispositions };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`protocol ${i} lacks a slug, name or TVL`);
    return {
      slug: p.slug, name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export interface BoardRow extends RowData {
  farm_steps: string[];
  econ: { verdict: 'Farm' | 'Marginal' | 'Skip'; net: number; net_hour: number; position: number; fees: number; est: number; break_even_share: number; break_even_odds: number };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const slugs = new Set<string>();
  for (const r of board) { if (!known.has(r.slug)) return `${r.slug} is not a snapshot protocol`; if (slugs.has(r.slug)) return `${r.slug} twice`; slugs.add(r.slug); }
  const miss = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (miss.length) return `misses ${miss.length} watchlist: ${miss.slice(0, 5).join(',')}`;
  if (board.length < 100) return `only ${board.length} rows`;
  if (board.length > 4000) return `${board.length} rows over 4000`;
  const ranks = board.map((r) => r.rank).sort((x, y) => x - y);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks ${i}`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'all one implied value';
  if (board.filter((r) => !snapshot.watchlist.includes(r.slug)).length < 60) return 'fewer than 60 outside watchlist';
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) return `${r.slug} implied ${r.implied_value_usd}`;
    if (!Number.isSafeInteger(r.if_launch_usd) || r.if_launch_usd <= 0) return `${r.slug} if_launch`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} step ${s.trim().length} chars`;
  }
  return null;
}
