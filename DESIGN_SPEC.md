# DESIGN_SPEC — reference-app flow study

**Scope and method (read first).** The brief asked for REA (Reverse Engineer Anything) to analyze the Robinhood mobile and web apps. REA 6.7.0 is installed and registered for Claude Code and Cursor. It could not inspect Robinhood on this machine, for three reasons:

- No Robinhood mobile build (APK/IPA) is installed on this Windows PC.
- No native analysis engine (Ghidra, IDA, or JADX) is configured.
- The web app is behind a login.

Decompiling a proprietary app's code would also raise terms-of-service concerns. So this spec records **observable user-experience patterns only**: screens, flow, layout conventions, and interaction feel, written in our own words. No code, assets, logos, icons, or copy were taken from the reference app. Ledger's UI is original and only matches its *flow and polish*.

## 1. Screen inventory

| # | Screen | Purpose |
|---|--------|---------|
| 1 | Home / portfolio | Account value, day change, value chart with timeframes, buying power, holdings and watchlists, news |
| 2 | Search | Find a ticker or company; jump to lists and discovery |
| 3 | Stock detail | Price and chart, primary trade actions, key stats, analyst view, earnings, about, news |
| 4 | Options chain | Pick an expiration, call/put, and a strike row from a bid/ask table |
| 5 | Trade ticket (stock) | Quantity, order type, limit price, estimated cost, review |
| 6 | Trade ticket (option) | Contract count, limit price, estimated cost/credit, Greeks/risk preview, review |
| 7 | Review / confirm | Final summary; a deliberate "slide to submit"-style confirmation |
| 8 | Activity | History of orders and account events |
| 9 | Account / menu | Settings, documents, preferences, disclosures |
| 10 | Earnings / calendar | Upcoming reports and past surprises (Ledger groups this under Activity) |

Ledger adds three screens that the reference app does not have: **Simulator** (payoff, 10,000 replays, probability panel, backtest), **Idea screener**, and **Your rules** (settings for the probability panel).

## 2. Navigation map

```
Bottom tabs (mobile) / slim left rail (desktop): Home · Search · Activity · Menu

Home ──tap row──▶ Stock detail ──Options chain──▶ Options chain ──tap strike──▶ Option ticket (sheet)
  │                    │                                                      ├─▶ Review ─▶ Paper ticket saved (Activity)
  │                    ├─Buy / Sell──▶ Stock ticket (sheet) ─▶ Review ─▶ Paper fill recorded (positions)
  │                    └─Simulate──▶ Simulator (pre-filled)
  ├─Options simulator card──▶ Simulator
  └─Overview / Optimize segmented control (in place, no navigation)
Search ──result──▶ Stock detail ;  Search ──Idea screener──▶ Screener ──row──▶ Stock detail
Activity: Earnings · Market news · Paper tickets (segmented, in place)
Menu ──▶ Simulator · Screener · Earnings · Your rules · Layout variants · About
```

Back navigation is a top-left chevron on detail screens. Tickets open as **sheets** over the current screen, not as new routes, so dismissing a sheet returns you exactly where you were.

## 3. Component patterns per screen

- **Global:** near-black background; white primary text; gray secondary text. One accent that follows the day's direction (green when up, red-orange when down). Tabular numerals everywhere. Thin hairline dividers instead of heavy cards for lists.
- **Value header:** small label ("Investing" or the ticker), an oversized price/balance, and a colored change line (amount and percent, plus the period name). A data timestamp and Delayed badge sit under it in Ledger.
- **Line chart:** edge-to-edge, no axes or grid. A dotted previous-close baseline. Shaded pre-market and after-hours regions on 1D. A crosshair scrub that replaces the header value while you drag.
- **Timeframe pills:** a row of short labels (1D 1W 1M 3M 1Y ALL); the selected one is a filled accent pill.
- **Holding/watchlist rows:** ticker and secondary line on the left, a tiny sparkline, and on the right the price over a filled change chip.
- **Primary actions:** large full-width pill buttons; Buy is filled green, Sell is neutral.
- **Stats grid:** two to four columns of label/value pairs separated by hairlines.
- **Analyst block:** a big "% Buy" figure with three horizontal bars (Buy, Hold, Sell).
- **Earnings card:** the next date with a countdown, then a link to history.
- **News row:** headline, then source, relative time and ticker chips.
- **Options chain:** a horizontal expiration strip, a Call/Put segmented toggle, and a dense numeric table. A "share price" marker row sits between strikes, and the selected row is highlighted.
- **Ticket sheet:** a stepper for quantity, an order-type segmented control, a limit price field, a live estimate in large type, and a primary Review button. The confirm step is a full-width pill with a leading arrow knob (slide-to-submit styling).

## 4. Interaction details

- **Tap:** visual feedback starts on press-down (scale 0.97 within ~100 ms). Navigation happens on release.
- **Scrub:** press anywhere on the chart and the crosshair jumps to the finger, tracking it 1:1 with no easing. Lifting the finger restores the live value instantly. Vertical page scroll still works (`touch-action: pan-y`).
- **Swipe:** sheets drag down from the grabber, glued to the finger. On release they either snap back with the release velocity or dismiss past a distance or velocity threshold. You can grab a sheet again mid-animation.
- **Scroll:** headers scroll away with content. The desktop side column is sticky; long tables scroll inside their own container.
- **Segmented / pill selection:** the selection indicator moves with a critically damped spring, so a rapid re-tap retargets it mid-flight instead of queuing.
- **Number changes:** values update in place without layout shift (tabular numerals).
- **Reduced motion:** all transitions collapse to instant.
