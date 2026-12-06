// Launch Ledger entry point (Node 22, standard library only).
//
// Reads /input/snapshot.json, fits the value size-curve and the token-odds model (lib/model.ts), assigns a
// disposition to all 758 protocols, scores each ranked row with the shared farm module, writes board.json,
// emits the page's data to /output/data.js (beside dashboard/), copies dashboard/ and screenshots/ into
// /output, and writes /output/dossier.json with buildDossier. Deterministic: no clock, no randomness.
//
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildAnalysis, MODEL_VERSION, parseSnapshot, type Analysis, type BoardRow } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const Farm = require(join(here, 'dashboard', 'farm.js')) as { plan: (r: unknown) => string[]; econ: (r: unknown) => BoardRow['econ'] };

const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const VD: Record<string, number> = { Farm: 0, Marginal: 1, Skip: 2 };

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) { process.stderr.write(`token radar: no snapshot at ${inputFile}\n`); process.exit(2); }
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const analysis = buildAnalysis(snapshot);
const board: BoardRow[] = analysis.rows.map((r) => ({ ...r, farm_steps: Farm.plan(r), econ: Farm.econ(r) }));
const issue = boardIssue(board, snapshot);
if (issue !== null) { process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`); process.exit(1); }

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ model: MODEL_VERSION, as_of: snapshot.as_of, counts: analysis.counts, fit: analysis.fit, odds: analysis.odds, rows: board })}\n`);

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
// data.js lives beside dashboard/ (the page loads ../data.js), so the dossier's source text stays small.
writeFileSync(join(out, 'data.js'), dataScript(analysis, snapshot, board));

const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) { process.stderr.write(`token radar: screenshots/ holds ${shots.length} image(s): hand in 3\n`); process.exit(1); }
for (const name of shots) if (!IMAGE_NAME.test(name)) { process.stderr.write(`token radar: screenshots/${name}: bad name\n`); process.exit(1); }

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} scanned · ${analysis.counts.live} live comps · fit(median miss ×${analysis.fit.mult_median_err}, base ×${analysis.fit.mult_baseline_err}, Brier ${analysis.odds.brier}) · ${board.length} ranked · ${snapshot.watchlist.length} watchlist\n` +
    `token radar: wrote board.json, data.js, dashboard/, screenshots (${shots.length}) and dossier.json to ${out}\n`,
);

function dataScript(a: Analysis, snap: import('./lib/model.ts').Snapshot, rows: BoardRow[]): string {
  const wl = new Set(snap.watchlist);
  const catd = [...new Set(a.rows.map((r) => r.category ?? 'Uncategorised'))].sort();
  const chd = [...new Set(a.rows.map((r) => (r.chains.length ? r.chains[0] : '')))].sort();
  const ci = new Map(catd.map((c, i) => [c, i])); const hi = new Map(chd.map((c, i) => [c, i]));
  const rw = rows.map((r) => [
    r.rank, r.slug, r.name, ci.get(r.category ?? 'Uncategorised'), r.tvl_usd, r.change_7d, r.age_days, r.age_est ? 1 : 0,
    r.if_launch_usd, r.odds, r.implied_value_usd, r.multiple, r.comp_n, r.cat_effect,
    hi.get(r.chains.length ? r.chains[0] : ''), r.econ.net, r.econ.net_hour, VD[r.econ.verdict] ?? 2, wl.has(r.slug) ? 1 : 0,
  ]);
  const doc = {
    v: MODEL_VERSION, as_of: snap.as_of, floor: snap.floor_usd,
    counts: a.counts, catd, chd, fit: a.fit, odds: a.odds,
    disp: a.dispositions.map((g) => ({ k: g.key, label: g.label, reason: g.reason, n: g.n, items: g.items })),
    comps: a.comps, rows: rw,
  };
  return `window.RADAR=${JSON.stringify(doc)};/* END data.js */\n`;
}
