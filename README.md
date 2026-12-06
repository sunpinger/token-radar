# Token Launch Radar — Launch Ledger

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sunpinger/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sunpinger/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A static **launch ledger** for protocols that record no token yet: it ranks every pre-token protocol on
DefiLlama's snapshot by an **implied launch value**, then hands a reader the concrete steps to farm each one.
Built for make.fun's *token-radar-01* bounty. Node 22, standard library only, no framework, no network at
runtime, deterministic.

The board is an editorial broadsheet — paper, ink navy, launch orange — not another dark dashboard.

## What it does

`main.ts` reads the sealed snapshot at `/input/snapshot.json` and writes:

- `board.json` — the ranked ledger (200-odd rows: the 40-slug watchlist plus every early-stage pre-token
  protocol down to a $2M TVL floor), each row with an `implied_value_usd` and a 6–8 step `farm_steps` plan;
- `dashboard/` — the static page (board, per-protocol detail view, client-side filters), served with its
  `data.js` beside it;
- `screenshots/` — the board, a detail view and a filtered view;
- `dossier.json` — the judge bundle (`buildDossier` from `vendor/makefun-board.ts`).

## The value model

The snapshot's own live-token protocols are the comparable companies. For each, the market's revealed
`mcap_usd / tvl_usd` multiple is read (winsorised to `[0.02, 20]`); the median over all such protocols is the
global multiple, and category medians — shrunk toward the chain or global median when a category has fewer
than three comps — give every pre-token protocol its multiple. Then:

```
implied = tvl_usd × category multiple × momentum × patience
momentum = 1 + clamp(change_7d, −60, +60) / 300        (observed 7-day TVL change)
patience = 0.75 + 0.25 · min(age_days, 1095) / 1095     (days without a token, saturating at 3 years)
```

Every row shows **where its multiple came from** (`CAT` / `CHN` / `GLB`) and how many comps backed it, so the
board prints its own derivation. No protocol name appears in the model code — names are data only.

## Run it

```sh
# locally, standing in for /input and /output:
MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json
# in the grader: node main.ts  (reads /input/snapshot.json, writes /output)
```

Deterministic: no clock, no randomness; ties break on TVL then slug. A 758-protocol snapshot scores in well
under a second (the budget is 120 s at 1 CPU / 1 GB).

## Layout

```
main.ts                 orchestration: board.json, dashboard/data.js, dossier.json
lib/model.ts            parse + classify + calibrate + rank (pure functions)
dashboard/farm.js       the farm-plan generator, shared by the CLI and the page (one source of truth)
dashboard/index.html    page shell
dashboard/app.css       ledger design system
dashboard/app.js        masthead, model strip, sortable/filterable ledger, rail, detail receipt
dashboard/farm.js       (see above)
vendor/makefun-board.ts make.fun's dossier library (from the kit)
screenshots/            1-board.png · 2-detail.png · 3-filtered.png
```

## License

MIT — see [LICENSE](LICENSE).
