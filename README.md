# ROAIHOF

>[!NOTE]
> this site was partially vibecoded. don't look to much into it besides functionality and data.

Romanian AI Hall Of Fame

This is a mostly static site, made with React.
All data is generated with Go from the entries extracted from official sources.

## Commands

```bash
npm install
npm run data:generate
npm run dev -- --port 5173
npm run test
npm run build
npm run build:with-data
```

## Frontend

The palette button opens a menu with **New** (the Ledger directory) and **Classic** (the exact presentation from commit `f6ba424`, including its original olive dark and warm ivory light colors). New is the default. The `roaihof-design` cookie remembers the choice for one year and applies it before the first paint. Only the chosen layout is mounted, with one page title; switching does not change routes or data. Static pages include an inert Classic template selected before hydration to prevent layout flashes. Old experiment URLs do not override the cookie.

New uses the exact Catppuccin Mocha dark and Latte light palettes. Its links use normal text at rest and Lavender on hover or keyboard focus; profile usernames and underlines retain their muted label color. Passive dividers do not change color on hover. Medal counts retain subtle gold, silver and bronze dots in tables and colored values on profiles. In New, search the archive from any page using the header button, `/`, or Ctrl/Cmd+K.

Classic preserves the last commit’s own colors, typography, spacing and original page components, isolated under `src/classic` and `src/styles/classic.css`; only the theme/voting control is added. Both designs initially follow the OS color preference; the sun/moon button switches the selected design between its dark and light colors. The choices use icons with native radio keyboard behavior.

The favicon uses the Ledger `r.` wordmark. The sharing banner has an editable source in `public/og-ledger.svg`; render its 1200×630 PNG with `CHROMIUM_PATH=/usr/bin/chromium node scripts/render-brand-assets.mjs` after editing it. Open Graph and Twitter metadata point to that banner.

For frontend work against the existing generated dataset, start `npx vite --host 127.0.0.1 --port 5173` directly. `npm run dev` also regenerates data.

### Theme feedback

The theme menu asks whether visitors prefer New, with thumbs-up/down buttons. Vote totals are hidden from the website. Votes go to `GET/POST /api/theme-vote`, a Vercel Go function backed by Upstash Redis. A separate random anonymous HttpOnly cookie identifies the browser for 365 days; IP addresses are not used to identify votes. Repeating a vote does not increment the count, and changing a vote moves it between totals atomically. No name, email or IP address is stored. Clearing cookies or using another browser permits another vote, so these are browser votes, not verified unique people.

The linked Vercel project uses the free `roaihof-theme-votes` Upstash Redis database in Frankfurt, with paid auto-upgrades disabled, connected to production, preview and development. Deploying the current frontend and API activates public collection. To reproduce this setup elsewhere, connect Upstash Redis through the Vercel Marketplace. The API accepts the integration's server-only `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Use a write-capable token and never a `VITE_` variable. Totals live in `roaihof:{theme-vote}:counts`; anonymous choices live in `roaihof:{theme-vote}:voters`. Totals remain available in the GET API response and Upstash/Vercel database browser. The menu shows only the visitor’s own choice and save status. Stored vote records have no automatic expiry. The UI reports unavailable or unconfirmed saves honestly when storage cannot be reached.

For local voting, pull the linked project's development variables into the gitignored `.env.local` (`vercel env pull .env.local --environment development`), then run `npm run dev:api` alongside Vite. Vite and its production preview proxy `/api/theme-vote` to the local Go server on port 5174. Without credentials, theme switching still works and voting stays unavailable. Local development uses the connected database, so use a separate development database when submitting test votes. The browser regression suite intercepts voting requests; Go tests use isolated fake/local Redis stores and do not write to the connected database.

See the official [Upstash Vercel integration](https://upstash.com/docs/redis/howto/vercelintegration) and [REST API](https://upstash.com/docs/redis/features/restapi) documentation. Backend verification: `GOCACHE=/tmp/roaihof-gocache go test -race ./api/theme-vote` (the real-Lua test also uses local `redis-server` and `redis-cli` when available).

[Frontend review](artifacts/frontend-review/index.html) contains the original ten proposals and five judges' votes, the Ledger selection, browser review findings, screenshots, and verification results.

```bash
npm run build
npx playwright install chromium # once, if no Chromium installation is available
npm run test:visual
# Or use an installed Chromium:
CHROMIUM_PATH=/usr/bin/chromium npm run test:visual
```

The visual suite uses the production preview and covers New and Classic in both color schemes at 1440px and 390px, with edge-width checks down to 320px. It checks page layouts, browsing, search, filters, navigation, keyboard focus, preference cookies before first paint, cross-tab stability, exact palette values, and voting success/change/failure/retry states. Reviewed baselines are in `tests/visual/__screenshots__`. After an intentional visual change, review the output of `npm run test:visual:update`, then run `npm run test:visual` against the accepted baselines. Chromium/font differences can affect image comparisons.

## Data Pipeline

- Raw official ONIA JSON files live in `data/raw/onia/`.
- Manual provenance-preserving supplements live in `data/manual/`.
- `cmd/roaihof-data` normalizes names, schools, counties, contests, and results.
- Generated app data is written to `src/generated/app-data.json` and `public/data/app.json`.

The current dataset includes:

- ONIA 2026 national rankings + Lot IOAI+CEOAI
- ROAI 2026 national finals and Lot IAIO/CEOAI rankings
- ROAI 2025 national rankings and Lot IOAI/IAIO rankings
- 2024-2025 international results from the official ONIA Hall of Fame
- Official IOAI 2024 team scoreboard ranks/scores and IOAI 2025 individual scoreboard ranks/scores
- Official IAIO 2024/2026 and CEOAI 2026 international results

Result rows track `score`, `scoreMax`, `place`, `prize`, `medal`, and international `qualification`. Rankings are sorted by medal table, prizes, best place, selections, and international results by filter.

## TODO:

Mabye an elo system thingy?

## Deployment

vercel stuff go brrr

## License

This sofware provided under [The Unlicense](https://unlicense.org). If for whatever reason you prefer a different license, consider it under Zero Clause BSD.
