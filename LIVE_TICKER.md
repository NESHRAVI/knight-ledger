# Live ticker (Robinhood-style)

<!--
Supersedes: delayed-only Yahoo HeroChart price on stock detail (no prior LIVE_TICKER.md).
Linked from: repo root; implementers follow this then wire stock page + Settings.
User: "Step 1: create LIVE_TICKER.md in the repo root as the spec for a Robinhood-style
live price ticker" + Alpaca IEX / Finnhub / rolling digits / flash / LIVE / throttle / a11y.
-->

Spec for War Room real-time prices. No em dashes in any UI text.

## Reverse-engineered Robinhood behavior (product UX)

Observed / well-documented Robinhood stock detail patterns this desk copies:

1. **Hero price** is large, monospace-feeling numerals. When the last trade ticks, digits roll vertically (each column slides to the new glyph) instead of hard-swapping the whole string.
2. **Flash**: on each meaningful price change the price (and often the day change row) briefly tints green (uptick) or red (downtick) for roughly 300 to 500 ms, then returns to the day-direction color.
3. **Day P/L** sits under the price as `$change (pct%)` in the same green/red as the day.
4. **1D line chart** is a single stroke that lengthens as prints arrive; the stroke and fill use day-up green or day-down red for the whole series (not per-segment).
5. **LIVE** affordance: a small pulsing green dot + "LIVE" while the socket is healthy during regular hours.
6. Outside the regular session Robinhood still shows a last/extended price but drops the live pulse and labels the session (closed / after hours / pre-market).

War Room mirrors those six behaviors with Alpaca IEX (free real-time) as the print source.

## Goals

- Real-time last trade (and best bid/ask when useful) for on-screen + watchlist symbols.
- Robinhood-like motion and chart coloring.
- Keys never in source; Settings or env only.
- One shared socket; swappable provider (Alpaca primary, Finnhub backup).

## Data

### Primary: Alpaca IEX WebSocket (free)

- Endpoint: `wss://stream.data.alpaca.markets/v2/iex`
- Auth message: `{ "action": "auth", "key": "<ALPACA_API_KEY>", "secret": "<ALPACA_API_SECRET>" }`
- Subscribe trades + quotes for the active symbol set.
- Keys: `ALPACA_API_KEY` / `ALPACA_API_SECRET` from Settings > API keys (`war-room-secrets:v1` fields `alpacaApiKey` / `alpacaApiSecret`). Never commit secrets.

### Backup: Finnhub free WebSocket

- Endpoint: `wss://ws.finnhub.io?token=<FINNHUB_API_KEY>`
- Subscribe: `{ "type": "subscribe", "symbol": "AAPL" }`
- Used automatically when Alpaca keys are missing or Alpaca auth fails, if Finnhub key is present (`finnhubApiKey` in Settings).

### Seed data (not live)

- Previous close, company name, and initial 1D series still come from existing Yahoo `/api/quote` and `/api/chart` so day `$` / `%` and the chart baseline work before the first print.

### Provider module

- Interface: `LiveQuoteProvider` (`src/lib/live/types.ts`) with `connect`, `disconnect`, `setSymbols`, event callbacks (`trade`, `quote`, `status`, `error`).
- Implementations: `alpacaProvider.ts`, `finnhubProvider.ts`.
- `LiveFeed.ts` singleton picks provider, owns one socket, fans out throttled ticks to React.

## Connection

- One shared WebSocket for the whole app (`liveFeed` singleton).
- Subscribe only to: symbols currently retained by a LiveTicker / LiveWatchPrice **union** the watchlist (capped at 40).
- Auto-reconnect with exponential backoff (1s, 2s, 4s, … cap 30s); reset backoff on successful auth.
- Session labels (Eastern, existing `marketSession`):
  - `closed` → **"Market closed"**
  - `post` → **"After hours"**
  - `pre` → **"Pre-market"**
  - `regular` + connected → pulsing **"LIVE"**

## Look and feel

| Element | Behavior |
|--------|----------|
| Price | Large; digit-by-digit vertical roll on change (`RollingPrice`) |
| Flash | ~400ms green/red opacity flash on uptick/downtick |
| Day change | Today's `$` and `%` vs previous close |
| Chart | Live intraday polyline; appends each throttled trade; whole series green if day up, red if day down |
| LIVE | Pulsing green dot + LIVE while socket healthy in regular hours |

Motion: animate only `transform` and `opacity` (no layout thrash).

## Performance

- Throttle UI updates to **4 per second per ticker** (250ms) in `LiveFeed` even if the feed is hotter.
- Coalesce: keep latest trade price in the interval; drop intermediates.
- Chart append uses the same throttled samples.

## Accessibility

- `prefers-reduced-motion: reduce`: no digit roll, no flash, no LIVE pulse; price updates instantly; chart still updates.

## Edge cases

| Case | UI |
|------|-----|
| Offline / socket dead with last price | Show last price + **"Offline"** |
| Missing / bad Alpaca (and no Finnhub) | Notice + link to `/settings` |
| Auth rejected | Same Settings message; try Finnhub if key set |
| Halted | **"Halted"** badge; freeze flash; keep last print |
| No keys but Yahoo still works | Fall back to delayed Yahoo poll; show Delayed stamp, not LIVE |

## Integration surfaces

1. **Stock detail** (`/stock/[symbol]`): `LiveTicker` replaces `HeroChart` for the hero price + 1D live extension.
2. **Watchlist**: `LiveWatchPrice` compact live last + flash per row.
3. **Settings**: Alpaca key/secret + Finnhub API key fields.

## Test plan

1. With no keys: stock page still shows Yahoo price; no LIVE; Delayed stamp; Settings hint.
2. With valid Alpaca keys during regular hours: LIVE pulses; price rolls on prints; flash ~400ms; day `$`/`%` track previous close; 1D line grows and stays one day-color.
3. Kill network: Offline label; last price retained.
4. Wrong Alpaca secret: error copy with Settings link; Finnhub takes over if key set.
5. After 4:00 PM ET: "After hours" (or Market closed after 8 PM / weekend); no LIVE pulse.
6. `prefers-reduced-motion`: no roll/flash/pulse.
7. Open stock page + watchlist: still one socket; symbols subscribe/unsubscribe cleanly (ref-counted retain).
8. Em-dash lint: `npm run lint:copy` clean on touched UI strings.

## Implementation status

**Done (Step 2).** Shipped modules:

| Path | Role |
|------|------|
| `src/lib/live/types.ts` | Provider contract |
| `src/lib/live/alpacaProvider.ts` | Alpaca IEX WS |
| `src/lib/live/finnhubProvider.ts` | Finnhub backup WS |
| `src/lib/live/LiveFeed.ts` | Singleton socket, throttle, reconnect |
| `src/hooks/useLiveTicker.ts` | React bridge + watchlist bootstrap |
| `src/components/market/RollingPrice.tsx` | Digit roll |
| `src/components/market/LiveTicker.tsx` | Stock hero |
| `src/components/market/LiveWatchPrice.tsx` | Watchlist compact |

### As-built notes (vs draft)

- Keys are read from **Settings localStorage** (`alpacaApiKey`, `alpacaApiSecret`, `finnhubApiKey`) for the browser WebSocket. `.env.example` documents the same names for operators; the client feed does not read `process.env` (no server WS proxy in v1).
- Halt detection uses Alpaca status messages when present, plus Yahoo `marketState === "HALTED"`.
- `HeroChart` remains available for other pages (e.g. portfolio home); stock detail uses `LiveTicker` only.
- Flash tint uses a static `color` class plus opacity/transform animation (keyframes themselves only animate opacity + transform).
- `auth_error` / `no_keys` are terminal until credentials change (avoids reconnect storms on remount).
- Digit columns are keyed by index so the strip can roll without remounting.
