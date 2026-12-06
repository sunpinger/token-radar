// Launch Ledger model — one sealed snapshot in, one ranked ledger out (Node 22, standard library only).
//
// The value model is a calibration, not a guess: the snapshot's own live-token protocols are the comparable
// companies. For each live protocol we read the market's revealed FDV/TVL multiple (mcap_usd / tvl_usd,
// winsorized to [0.02, 20]); the median of those is our global multiple, and category medians (with
// hierarchical shrinkage toward the chain or global median) give each pre-token protocol its multiple. The
// implied launch value is then  tvl x multiple x momentum x patience, where momentum is the snapshot's 7-day
// TVL change (clamped) and patience is days-without-token (saturating at 3 years). No protocol name appears
// in the model: names exist only as data. Every row records where its multiple came from (CAT / CHN / GLB)
// and how many comps backed it, so the board can print its own derivation.
//
// Rows are sorted once (implied desc, tvl desc, slug asc) and ranks assigned 1..N; nothing is reordered after,
// so implied_value_usd is non-increasing with rank by construction.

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

export interface ModelConstants {
  mult_floor: number;
  mult_cap: number;
  momentum_range: number;
  momentum_cap: number;
  patience_floor: number;
  patience_range: number;
  patience_days: number;
  live_tvl_floor: number;
  live_mcap_floor: number;
  chain_min_n: number;
  cat_shrink_k: number;
  unknown_age_days: number;
}
export const MODEL: ModelConstants = {
  mult_floor: 0.02,
  mult_cap: 20,
  momentum_range: 300,
  momentum_cap: 60,
  patience_floor: 0.75,
  patience_range: 0.25,
  patience_days: 1095,
  live_tvl_floor: 10_000_000,
  live_mcap_floor: 1_000_000,
  chain_min_n: 5,
  cat_shrink_k: 3,
  unknown_age_days: 540,
};
export const MODEL_VERSION = 'ledger-1';

/** How many early (below-floor) pre-token protocols the ledger carries, by TVL, and the TVL band. */
export const EARLY_ROWS = 160;
export const EARLY_TVL_MIN = 2_000_000;
export const EARLY_TVL_MIN_FLOOR = 500_000;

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
  implied_value_usd: number;
  multiple: number;
  mult_source: 'CAT' | 'CHN' | 'GLB';
  comp_n: number;
  parent_m: number;
  momentum: number;
  patience: number;
  token_status: 'pre-token' | 'live';
}

export interface CalibChip {
  c: string;
  m: number;
  n: number;
  src: 'CAT' | 'CHN' | 'GLB';
  raw: number;
  parent: number;
  w: number;
}
export interface Analysis {
  rows: RowData[];
  comps: Array<[string, string, number, number, number, string]>;
  calib: { m_global: number; n_live: number; chips: CalibChip[] };
  counts: { scanned: number; live: number; wrappers: number; ranked: number; watchlist: number };
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const finite = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
const NON_TOKEN_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX', 'Stablecoin Wrapper']);
const WRAPPER_NAME = /wrapped|liquid stak|^st[-_]|[-_]st$|\bbridge\b/i;
/** A wrapped, staked or bridged product of a token that already trades — never a candidate (watchlist excepted). */
export function isWrapper(p: SnapshotProtocol): boolean {
  if (p.category !== null && NON_TOKEN_CATEGORIES.has(p.category)) return true;
  return WRAPPER_NAME.test(p.name);
}
function primaryChain(p: SnapshotProtocol): string {
  return p.chains.length ? p.chains[0]! : '';
}

/** The calibration set and every multiple it implies, computed once from the snapshot's live tokens. */
function calibrate(snapshot: Snapshot, model: ModelConstants) {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd >= model.live_tvl_floor && p.mcap_usd >= model.live_mcap_floor);
  const multOf = (p: SnapshotProtocol): number => clamp((p.mcap_usd as number) / p.tvl_usd, model.mult_floor, model.mult_cap);
  const global = median(live.map(multOf).filter((x) => Number.isFinite(x)));
  const byCat = new Map<string, number[]>();
  const byChain = new Map<string, number[]>();
  for (const p of live) {
    const m = multOf(p);
    const c = p.category ?? 'Uncategorised';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c)!.push(m);
    const ch = primaryChain(p).toLowerCase();
    if (ch) { if (!byChain.has(ch)) byChain.set(ch, []); byChain.get(ch)!.push(m); }
  }
  const chainMedian = (chain: string): number | null => {
    const arr = byChain.get(chain.toLowerCase());
    return arr && arr.length >= model.chain_min_n ? median(arr) : null;
  };
  return { live, multOf, global: global > 0 ? global : 0.25, byCat, chainMedian, mcapSorted: live.slice().sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number)) };
}

/** The category multiple a pre-token protocol earns, its source tag, and the comp count behind it. */
function categoryMultiple(p: SnapshotProtocol, cal: ReturnType<typeof calibrate>, model: ModelConstants): { m: number; src: 'CAT' | 'CHN' | 'GLB'; n: number; parent: number; w: number } {
  const comps = cal.byCat.get(p.category ?? 'Uncategorised') ?? [];
  const n = comps.length;
  const parentChain = cal.chainMedian(primaryChain(p));
  const parent = parentChain !== null ? parentChain : cal.global;
  if (n >= model.cat_shrink_k) return { m: clamp(median(comps), model.mult_floor, model.mult_cap), src: 'CAT', n, parent, w: 1 };
  if (n >= 1) {
    const w = n / (n + model.cat_shrink_k);
    return { m: clamp(w * median(comps) + (1 - w) * parent, model.mult_floor, model.mult_cap), src: 'CAT', n, parent, w };
  }
  return { m: clamp(parent, model.mult_floor, model.mult_cap), src: parentChain !== null ? 'CHN' : 'GLB', n: 0, parent, w: 0 };
}

/** Median age for a category, for the two protocols whose listed_at is null. */
function categoryMedianAge(snapshot: Snapshot): Map<string, number> {
  const byCat = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    const a = ageDays(snapshot.as_of, p.listed_at);
    if (a === null) continue;
    const c = p.category ?? 'Uncategorised';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c)!.push(a);
  }
  const out = new Map<string, number>();
  for (const [c, arr] of byCat) out.set(c, median(arr));
  return out;
}

/** Build the whole analysis: rows (no farm steps yet), comps, calibration chips and counts. */
export function buildAnalysis(snapshot: Snapshot, model: ModelConstants = MODEL): Analysis {
  const cal = calibrate(snapshot, model);
  const medAge = categoryMedianAge(snapshot);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Early stage: pre-token, not a wrapper, TVL in [floor, band); widen down if the pool is thin.
  const pickEarly = (tvlMin: number): SnapshotProtocol[] =>
    snapshot.protocols
      .filter((p) => !chosen.has(p.slug) && isPreToken(p) && !isWrapper(p) && p.tvl_usd >= tvlMin && p.tvl_usd < snapshot.floor_usd)
      .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
      .slice(0, EARLY_ROWS);
  let early = pickEarly(EARLY_TVL_MIN);
  if (early.length < EARLY_ROWS) early = pickEarly(EARLY_TVL_MIN_FLOOR);
  for (const p of early) chosen.set(p.slug, p);

  const rows: RowData[] = [...chosen.values()].map((p) => {
    const preToken = isPreToken(p);
    const age0 = ageDays(snapshot.as_of, p.listed_at);
    const age_est = age0 === null;
    const age = age0 ?? (medAge.get(p.category ?? 'Uncategorised') ?? model.unknown_age_days);
    const mult = categoryMultiple(p, cal, model);
    const momentum = 1 + clamp(finite(p.change_7d, 0), -model.momentum_cap, model.momentum_cap) / model.momentum_range;
    const patience = model.patience_floor + model.patience_range * (Math.min(age, model.patience_days) / model.patience_days);
    const modelValue = Math.max(1, Math.round(p.tvl_usd * mult.m * momentum * patience));
    const implied = preToken ? modelValue : Math.max(1, Math.round(Math.max(p.mcap_usd ?? 0, modelValue)));
    return {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      age_days: age,
      age_est,
      implied_value_usd: implied,
      multiple: round4(mult.m),
      mult_source: mult.src,
      comp_n: mult.n,
      parent_m: round4(mult.parent),
      momentum: round4(momentum),
      patience: round4(patience),
      token_status: preToken ? 'pre-token' : 'live',
    };
  });

  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  rows.forEach((r, i) => { r.rank = i + 1; });

  // Calibration chips: per category, the raw comp median, the parent it shrinks toward, the weight, and the
  // effective multiple — so the detail receipt can show exactly how n=1 became the multiple it used.
  const byCatRows = new Map<string, RowData[]>();
  for (const r of rows) { const c = r.category ?? 'Uncategorised'; if (!byCatRows.has(c)) byCatRows.set(c, []); byCatRows.get(c)!.push(r); }
  const repByCat = new Map<string, SnapshotProtocol>();
  for (const p of chosen.values()) { const c = p.category ?? 'Uncategorised'; if (!repByCat.has(c)) repByCat.set(c, p); }
  const chipFor = (c: string): CalibChip => {
    const p = repByCat.get(c);
    const comps = cal.byCat.get(c) ?? [];
    const n = comps.length;
    const parentChain = p ? cal.chainMedian(primaryChain(p)) : null;
    const parent = parentChain !== null ? parentChain : cal.global;
    const raw = n > 0 ? median(comps) : 0;
    const w = n >= model.cat_shrink_k ? 1 : n > 0 ? n / (n + model.cat_shrink_k) : 0;
    const m = n >= model.cat_shrink_k ? raw : n >= 1 ? w * raw + (1 - w) * parent : parent;
    return { c, m: round4(clamp(m, model.mult_floor, model.mult_cap)), n, src: n > 0 ? 'CAT' : parentChain !== null ? 'CHN' : 'GLB', raw: round4(raw), parent: round4(parent), w: round4(w) };
  };
  const chips: CalibChip[] = [...byCatRows.keys()].map(chipFor).sort((a, b) => b.n - a.n || (a.c < b.c ? -1 : 1));

  const comps = cal.mcapSorted.slice(0, 6).map((p): [string, string, number, number, number, string] => [p.name, p.category ?? 'Uncategorised', p.tvl_usd, p.mcap_usd as number, round4(cal.multOf(p)), primaryChain(p)]);
  const wrappers = snapshot.protocols.filter((p) => isPreToken(p) && isWrapper(p)).length;

  return {
    rows,
    comps,
    calib: { m_global: round4(cal.global), n_live: cal.live.length, chips },
    counts: { scanned: snapshot.protocols.length, live: cal.live.length, wrappers, ranked: rows.length, watchlist: snapshot.watchlist.length },
  };
}

/** Parse a snapshot's text, refusing anything the model cannot score. */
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
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return {
      slug: p.slug,
      name: p.name,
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

/** A finished board row (what board.json carries): the model row plus its farm steps. */
export interface BoardRow extends RowData {
  farm_steps: string[];
}

/** Why a board is not one the gate will take, or null (mirrors the gate's board rows). */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const slugs = new Set<string>();
  for (const r of board) {
    if (!known.has(r.slug)) return `${r.slug} is not a snapshot protocol`;
    if (slugs.has(r.slug)) return `${r.slug} appears twice`;
    slugs.add(r.slug);
  }
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `only ${board.length} rows, the gate wants 100`;
  if (board.length > 4000) return `${board.length} rows, over the gate's 4000`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return `all ${board.length} rows share one implied value`;
  const outside = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  if (outside < 60) return `only ${outside} rows outside the watchlist, the gate wants 60`;
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  return null;
}
