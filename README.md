# Knight Ledger

A black-and-gold **options war room**: paper cash (war chest), an options simulator, and a **Trade Probability Panel**. No investing portfolio — just cash to size sims. Probabilities come from the day-trader-skill **trader-timemachine** method (10,000 seeded replays), ported to TypeScript in the browser.

Design tokens and composition follow **UI/UX Pro Max** (OLED + luxury black/gold), with Cinzel + IBM Plex and heraldic nav icons (Keep / Scout / Annals / Armory). See `design-system/knight-ledger/MASTER.md`.

> **Personal educational use only.** Data can be delayed. Options involve substantial risk. Probabilities are model estimates, not predictions, and nothing here is financial advice. v1 places **no orders**: tickets are paper records only.

```bash
npm install
npm run dev          # http://localhost:3000
```

No API keys are needed. Node 20+ is required (built and tested on Node 24, Windows 11).

---

## Which APIs to use (and how "real-time" they are)

| Use | API | Key? | Freshness | Status in v1 |
|---|---|---|---|---|
| Stock quotes, charts, 5-min bars, option chains, fundamentals, earnings, news | **Yahoo Finance** public endpoints (`v8 chart`, `v7 quote`, `v7 options`, `v10 quoteSummary`, `v1 search`), proxied by `/api/*` | No | Stock quotes are often near real-time in market hours (the quote's source field read "Nasdaq Real Time Price" in testing). **Option quotes are typically ~15 min delayed.** Unofficial: may rate-limit or have gaps. | **Primary** |
| Daily price fallback | **Stooq** CSV | No | End of day | Fallback (Stooq returned HTTP 403 to automated requests during testing, so treat it as best effort) |
| Your real Robinhood positions (builder only) | **Robinhood MCP** (`.mcp.json`, OAuth) | OAuth | Live | Configured for Claude Code, not for the shipped app |
| Real-time option chains with Greeks | **Tradier** brokerage API | Account token | Real-time for account holders (sandbox is delayed) | Recommended v2 upgrade |
| Real-time equities + paper/live orders | **Alpaca** | Key | Free IEX real-time; full SIP and options data on paid plans | v2 path for `trader-broker` (its order files are already Alpaca-shaped) |
| Institutional-grade history and options | **Polygon.io** | Key (paid for options) | Real-time on higher tiers | Optional |

**Before you act on any number:** the simulator uses the option's *delayed* bid/ask/IV. During market hours, check the live quote in your broker. If the premium differs, type it into the simulator (premium and IV are editable) and re-run. The data provider is one file (`src/services/marketData.ts`), so swapping to Tradier or Alpaca means replacing that file's function bodies.

---

## How accurate is the probability engine?

1. **Exact port of `trader-timemachine/timemachine.py`.** It uses the same 60-day 5-minute Yahoo request, the same bar-pool construction, the same stop-before-target rule, and **the same random draws**: `src/lib/random/pythonRandom.ts` is a bit-exact port of CPython's Mersenne Twister (`random.Random(seed)`, `randint`, `choice`). `npm run test:parity` runs the port on the skill's own TSLA fixture and checks it against the numbers the Python tests assert. **Result: 17/17 identical** (p_target 0.2938, p_stop 0.2548, median 364.36, full histogram and fan bands, the history replay, avg R), in about 65 ms.
2. **Options mode** (`src/lib/timemachine/options.ts`) reuses that engine for multi-day option holds. Porting differences are listed below.
3. **Two honesty features I added after testing on live AAPL data:**
   - **Drift.** The replays inherit the stock's recent trend. For a 27-day AAPL call, the as-recorded pool gave a 60% probability of profit and +$940 expected value. With the trend removed, the same trade showed **30% and −$173**, close to the ~33% the Black-Scholes risk-neutral math gives for that strike. The panel shows the pool's drift per session and warns when it moves the median by 3% or more. A **"Replay pool: As recorded / Trend removed"** toggle lets you see both. As recorded is the skill's method, so it is the default. I'd look at both before acting.
   - **Earnings.** If an earnings date falls inside the holding period, the panel warns that the 60-session pool contains no earnings day, so the replays understate the move.
4. `npm run test:math` checks the rest of the math: put-call parity, the Hull textbook value, Greeks against finite differences, implied-vol round trip, spread max profit/loss/breakeven, simplex projection, risk-parity equal contributions, and options-engine reproducibility.

### Porting differences (timemachine.py → options mode)

| Python (equity day trade) | TypeScript options mode | Why |
|---|---|---|
| Replays the rest of one session | Replays **every 5-min bar from now to the expiry close**, across sessions | Options are held for days or weeks |
| Never crosses a night | Bar 0 of each new session is drawn from an **overnight pool** (day N open/high/low/close ÷ day N−1 close, from consecutive full sessions) | Gaps matter for options |
| Target/stop are share prices | Target/stop are **option P&L levels**, mapped to underlying price thresholds once per session with Black-Scholes at that session's close (constant IV), then checked per bar, stop first | Keeps the bar-level stop-first rule |
| History replay = the ORB rule on each past session | History = the **same holding period from every past day** in 2 years of daily bars (overlapping windows; the UI says so) | 60 days of 5-min bars hold too few multi-day windows |
| 2,000-path second run for the fan chart | Cone bands come from all replays at each session close | Cheaper, same information |
| — | Optional detrended pool | See "Drift" above |

The equity-mode port (`src/lib/timemachine/core.ts`) keeps the Python behavior exactly and is what the parity test exercises.

### What the panel reports

Probability of profit (replays finishing above breakeven at expiry), probability of expiring in the money, probability of touching 50% of max profit (or +50% of the debit for unlimited-upside single options), expected value, the 10/25/50/75/90th percentile P&L, target-first / stop-first / neither, and the backtested win rate. It also shows reward:risk, max loss as a percent of your account, IV vs 30-day historical volatility, and a trader-risk-style PASS/BLOCK for each of your five rules (Menu → Your rules). The **0–100 score** counts each passed rule fully and each missed rule at most half, depending on how close it came. The panel never says "buy", "sell", "take this trade" or "recommend".

---

## Features

- **Home:** "Investing" value, day change, scrubbable equity curve (1D 1W 1M 3M 1Y ALL, with pre-market and after-hours shading on 1D), buying power, holdings and watchlist rows with sparklines, news cards. Overview / Optimize toggle: allocation donut, position table (shares, avg cost, price, value, day P/L, total P/L, weight), manual position entry saved to localStorage.
- **Optimize** (skfolio formulas in TypeScript, cited in `src/lib/optimization/portfolio.ts`): efficient frontier, maximum Sharpe, and risk parity, each labeled as model output with its assumptions listed.
- **Stock detail:** price header, chart, green Buy / Sell (paper fills that update your tracked positions), stats grid (market cap, P/E, dividend yield, 52-week high/low, volume, average volume, beta), analyst Buy/Hold/Sell bars, earnings countdown, company profile, news with an informational tone tag.
- **Options chain:** expiry strip, Call/Put toggle, strike table (bid, ask, volume, open interest, IV), share-price marker, selected row highlight. The ticket sheet has a contract stepper, order type, limit price, live estimated cost, a Greeks preview, and a slide-to-submit-styled confirm that saves a **paper** ticket.
- **Simulator:** inputs (auto-filled price, IV and premium with manual overrides; 4.5% rate), Black-Scholes price and all Greeks, breakeven, max profit and loss, payoff diagram, P&L histogram, price cone, Greeks bars, ±5/10/20% scenario table, trader-budget contract sizing with an entry/stop/target bracket, and a Vibe-Trading-style backtest across past monthly expiries (win rate, average return, max drawdown, profit factor, equity curve). Supports single calls, single puts, and one vertical spread.
- **Activity:** earnings calendar with countdowns, a reported-vs-estimated surprise table (Yahoo's free feed returns up to 4 quarters; up to 8 are shown when available), a transcript empty state (no free source), market news, and paper tickets.
- **Idea screener:** your filters (market cap, P/E, price, sector, dividend yield, analyst rating) plus trader-scanner setups (20-day breakout, bull flag, reclaimed 20-day average, oversold, oversold bounce, and opening-range breakout during market hours). Every match says *why* it matched.
- Every price shows its timestamp and a **Delayed** badge. A disclaimer footer appears on every page, and there is an About page.

## Structure

```
src/
  app/                 routes (+ app/api/* server routes: quote, chart, bars, summary, options, news, search, spark, screener)
  components/          ui/ (primitives, Sheet, Icon), charts/, portfolio/, market/, trade/, simulator/, layout/
  services/            marketData.ts (the single swappable provider), cache.ts (60 s quote cache), universe.ts
  lib/                 options/ (Black-Scholes, strategies), optimization/ (skfolio formulas), timemachine/ (core + options),
                       backtest/, trader/ (rules = trader-risk + trader-budget, scanner, sentiment), random/, time/
  hooks/               useApi (polling, 60 s), useStore (localStorage), usePortfolio, useSimulator
  workers/             timemachine.worker.ts (10,000 replays off the main thread)
  types/
scripts/               parity-timemachine.ts, check-math.ts
```

Scripts: `npm run dev`, `npm run build`, `npm run typecheck`, `npm run test:parity`, `npm run test:math`. The two test scripts read the skill repo from `.vendor/` (gitignored):

```bash
git clone --depth 1 https://github.com/Jakeschincariol/day-trader-skill .vendor/Jakeschincariol__day-trader-skill
```

## Assumptions

- There is a single user and no auth. Positions, cash, watchlist, rules and paper tickets live in this browser's localStorage. Without a brokerage connection, the equity curve shows **today's holdings valued at past prices**, labeled as such on screen.
- Default rules: $10,000 account, 2% max risk per trade, 50% minimum probability of profit, $0 minimum EV, 1:1 minimum reward:risk, 10% position cap, 10% cash buffer. All are editable.
- Option expiry is treated as the 4:00 PM ET close. Black-Scholes assumes no dividends, constant IV, and European exercise. NYSE holidays are hard-coded for 2026–2027.
- The screener universe is about 60 liquid US large caps with a static sector map, to stay within the free endpoints' limits.
- Backtest entries are priced with Black-Scholes (30-day historical vol × today's IV/HV ratio) because free historical option quotes don't exist. The ratio is shown; an upcoming earnings date inflates it.
- "Max loss" for the rules check is the loss held to expiry (the defined risk), not the loss at the stop, because option stops can gap.

## Skills installed (project scope, `.claude/skills`)

| Skill | Install | How it was used |
|---|---|---|
| REA | `npx rea-agents@latest setup --yes --client claude_code --client cursor` (v6.7.0, skill copied to `.claude/skills/reverse-engineer-anything`) | Installed and registered. **Gap:** no Robinhood binary and no Ghidra/IDA/JADX on this PC, and the web app needs a login, so `DESIGN_SPEC.md` is a UX-observation spec, not code inspection |
| UI/UX Pro Max | cloned to `.claude/skills/ui-ux-pro-max` | Ran its Design System Generator with "fintech dashboard": **Dark Mode (OLED)** style, **Fira Sans / Fira Code**, 4 px spacing, visible focus, reduced motion. Its chart catalog guided chart choices (line, area cone, histogram, bullet-style bars, donut with a text legend). The brief's palette (#0E0E0E, #00C805, #FF5000) overrides its colors. **Note:** the repo clone keeps its own `SKILL.md` one level down (`src/ui-ux-pro-max`), so Claude Code may not auto-activate it from the root |
| emilkowalski/skills | `npx skills@latest add emilkowalski/skills` | `prototype` → `/variants` (3 divergent directions behind the standard picker). `apple-design` → audit and fix pass (below). `animate` / `improve-animations` → springs for pills and sheets, CSS transitions for chart color and bars, press-down scale, reduced motion |
| vercel-labs/skills | `npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices --skill web-design-guidelines` | React rules: heavy work in a Web Worker, derived state with `useMemo`, deduplicated fetches, no waterfalls on the simulator. Web-design-guidelines: labels, focus rings, semantic tables, `aria-live` values |
| day-trader-skill (11 `trader-*`) | `git clone` + copy to `.claude/skills` | trader-timemachine = the probability engine (ported); trader-risk = PASS/BLOCK; trader-budget = contract sizing; trader-exit = bracket display; trader-scanner = screener setups; trader-news / trader-analyst = news, tone tags, earnings. **trader-broker is dormant** (no orders). trader-alerts, trader-entry and trader-pelosi are installed but unused in v1 |
| Vibe-Trading | cloned for study (`.vendor/`) | Backtest metrics mirror `agent/backtest/metrics.py` (`calc_metrics`, `win_rate_and_stats`) |
| skfolio | cloned for study (`.vendor/`) | Formulas for MeanRisk (min variance / max Sharpe) and RiskBudgeting, ported and cited in code comments. No Python service |
| Kronos | not installed | v2 option (below) |

**MCP servers for the builder** (`.mcp.json`): `yfinance` (`uvx yfinance-market-mcp`), `robinhood` (HTTP, OAuth on first use, https://agent.robinhood.com/mcp/trading), and `open-stocks` (`uvx open-stocks-mcp`). **Gap:** `uv`/`uvx` is not installed on this PC, so the two Python servers will not start until you install uv (`pip install uv` or `winget install astral-sh.uv`). The Robinhood server needs an OAuth sign-in from Claude Code; its order placement only works in the separately funded Agentic account.

## DESIGN_SPEC summary

See `DESIGN_SPEC.md`. It contains a 10-screen inventory and the navigation map (bottom tabs Home / Search / Activity / Menu, a slim left rail on desktop, tickets as sheets over the current screen). It covers the component patterns: oversized value header, edge-to-edge line chart with scrub and extended-hours shading, timeframe pills, ticker rows with sparkline and change chip, stats grid, analyst bars, a dense options table with a share-price marker, and a ticket sheet with a slide-styled confirm. It also covers the interaction details: press-down feedback, a 1:1 scrub, sheets glued to the finger that hand off release velocity, and spring-driven selection that can be interrupted. All UI code here is original; no branding, assets or copy were reused.

## Design audit (apple-design), worst first, and the fixes

These fixes changed no layout.

1. **Press feedback dead on iOS.** Safari skips `:active` without a touch listener. *Fix:* a passive `touchstart` listener in `AppShell`.
2. **Mobile page wider than the screen (375 px).** An `sr-only` label escaped a non-positioned scroll container, and single-column grids had no `minmax(0,1fr)`. *Fix:* positioned scroll containers and `grid-cols-1` at the base breakpoint. All routes now measure exactly 375 / 768 px wide.
3. **Chart labels shrank to ~5 px in narrow cards** (SVG viewBox scaling). *Fix:* charts render at real pixel width (ResizeObserver).
4. **Small touch targets** (36 px pills and segments). *Fix:* invisible hit-area expansion to about 44 px.
5. **Selection indicators and sheets must be interruptible.** *Verified:* critically damped springs (`motion`) retarget mid-flight. The sheet drag stays glued to the finger and hands off release velocity. CSS transitions handle color and bar width (also interruptible). No keyframe animations sit on interactive elements.
6. **Scrub feel.** *Verified:* the crosshair jumps on pointer-down, tracks 1:1 with pointer capture, and clears on release. `touch-action: pan-y` keeps vertical scroll.

## Limitations

- Yahoo endpoints are unofficial: rate limits (HTTP 429) show as inline errors, and chains can have gaps. Stooq may refuse automated requests.
- Option prices in v1 are delayed, and the engine assumes constant IV (no volatility crush after earnings).
- The replay pool covers only ~60 sessions and can miss regimes, earnings and halts. Each replay draws bars independently (the skill's method), so volatility clustering across days is not modeled.
- The backtest is model-priced, not quote-priced. History windows overlap and are not independent trials.
- There is no brokerage connection, so P/L is computed from what you entered.
- Earnings call transcripts are not available (empty state). Analyst history is limited to Yahoo's free feed.

## v2 ideas

- **Kronos** (shiyu-coder/Kronos): a learned price-path generator as a second probability source next to the timemachine replays, compared side by side, not merged.
- **trader-broker activation:** connect Alpaca paper trading first, route every ticket through trader-risk PASS/BLOCK, and require explicit approval per order (the skill's contract). Live trading stays behind a separate switch.
- Brokerage positions (Robinhood MCP, Alpaca, or Tradier) to replace manual entry and give a true equity history.
- Real-time option chains (Tradier) with IV surface, skew-aware pricing, and an IV-crush scenario around earnings.
- More multi-leg strategies (iron condor, calendar), price alerts (trader-alerts), and SEC 8-K earnings release summaries.
