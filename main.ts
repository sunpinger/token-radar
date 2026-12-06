// Launch Ledger entry point (Node 22, standard library only).
//
// Reads the sealed snapshot at /input/snapshot.json (or --input), calibrates the value model against the
// snapshot's own live-token protocols (lib/model.ts), writes the ranked ledger to /output/board.json, emits
// the page's compact data to /output/dashboard/data.js, copies dashboard/ and screenshots/ into /output, and
// writes /output/dossier.json with buildDossier from vendor/makefun-board.ts. The farm plans come from
// dashboard/farm.js — the same module the page loads — so board.json, the page and the screenshots cannot
// disagree. Deterministic: no clock, no randomness; ties break on tvl then slug.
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
const Farm = require(join(here, 'dashboard', 'farm.js')) as { plan: (row: unknown) => string[] };

const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const analysis = buildAnalysis(snapshot);
const board: BoardRow[] = analysis.rows.map((r) => ({ ...r, farm_steps: Farm.plan(r) }));
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ model: MODEL_VERSION, as_of: snapshot.as_of, counts: analysis.counts, rows: board })}\n`);

/** Copy one directory's regular files into `to`, skipping dot-names. */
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

// Dashboard assets first, then the generated data beside them (index.html loads data.js in the same dir).
copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
writeFileSync(join(out, 'dashboard', 'data.js'), dataScript(analysis, snapshot));

const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} scanned · ${analysis.counts.live} live comps · ${analysis.counts.wrappers} wrappers · ${board.length} ranked (${board.length - snapshot.watchlist.length} early) · ${snapshot.watchlist.length} watchlist\n` +
    `token radar: wrote board.json, dashboard/ (with data.js), screenshots (${shots.length}) and dossier.json to ${out}\n`,
);

/** The page's compact dataset: dictionary-encoded rows as arrays, calibration chips, comps, counts, model meta. */
function dataScript(a: Analysis, snap: import('./lib/model.ts').Snapshot): string {
  const wl = new Set(snap.watchlist);
  const catd = [...new Set(a.rows.map((r) => r.category ?? 'Uncategorised'))].sort();
  const chd = [...new Set(a.rows.map((r) => (r.chains.length ? r.chains[0] : '')))].sort();
  const catIdx = new Map(catd.map((c, i) => [c, i]));
  const chIdx = new Map(chd.map((c, i) => [c, i]));
  const srcIdx: Record<string, number> = { CAT: 0, CHN: 1, GLB: 2 };
  const rows = a.rows.map((r) => [
    r.rank, r.slug, r.name, catIdx.get(r.category ?? 'Uncategorised'), r.tvl_usd, r.change_7d, r.age_days, r.age_est ? 1 : 0,
    r.implied_value_usd, Math.round(r.multiple * 100) / 100, srcIdx[r.mult_source], r.comp_n, Math.round(r.parent_m * 100) / 100, chIdx.get(r.chains.length ? r.chains[0] : ''), wl.has(r.slug) ? 1 : 0,
  ]);
  const doc = { v: MODEL_VERSION, as_of: snap.as_of, floor: snap.floor_usd, model: { m_global: a.calib.m_global, n_live: a.calib.n_live }, counts: a.counts, catd, chd, cats: a.calib.chips.map((c) => [c.c, c.m, c.n, c.src, c.raw, c.parent, c.w]), comps: a.comps, rows };
  return `window.RADAR=${JSON.stringify(doc)};/* END data.js */\n`;
}
