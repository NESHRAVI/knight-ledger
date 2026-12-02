# Knight Ledger: what it is and how each screen helps

Knight Ledger is a practice desk for options trading that runs on your own computer. You research a stock, read the news about it, and test an options trade on paper before risking real money. It checks every trade against risk rules you set yourself.

It is not connected to any brokerage and never places real orders. "Tickets" are paper records, and the "cash" is a practice number you choose. Data comes from Yahoo Finance (delayed), Alpaca (live), Finnhub (live backup) and Stooq (backup charts).

The left menu has three groups: **Markets** (War room, Scout), **Intel** (Duck, Activity) and **Tools** (Crucible, Armory).

---

## 1. War room (home screen)

This is your morning overview, the first thing you see when you click the knight icon.

- **War chest:** your practice cash, for example $10,000. Click **Set cash** to change it. This number drives how big a trade the app allows, because the risk rules are percentages of it.
- **Recent sorties:** your last 5 paper trades from the simulator, each with buy/sell, what it was and the estimated cost.
- **Field reports:** the latest market headlines as cards.
- **Watchlist (right side):** the tickers you follow, with live prices once your Alpaca key is working, and the day's change. You can add or remove tickers here.
- **Shortcut cards:** Duck briefing, Crucible and Scout list.

**How it helps:** in about 10 seconds you see what the market is doing, how your watchlist is moving, and what you've been practicing, before you decide whether there's a trade worth looking at.

---

## 2. Scout (finding stocks)

### Search

- Type a company name or ticker and click a result to open its page.
- Click the star to add it to your watchlist. That watchlist drives the War room, the Duck news and the default tickers elsewhere.
- Underneath are your watchlist and the major market ETFs: SPY (S&P 500), QQQ (Nasdaq), DIA (Dow) and IWM (small caps).

### Stock page (click any ticker)

- **Live chart:** 1-day through longer timeframes. It shows pre-market and after-hours prices when the market is closed, and the line is compared to yesterday's close so you can see at a glance whether the stock is up or down.
- **Key statistics:**
  - **Market cap:** company size.
  - **P/E ratio:** price compared to earnings. High means investors expect growth, or the stock is expensive.
  - **Dividend yield:** the yearly payout as a percentage of the price.
  - **52-week high/low:** where the price sits in its yearly range.
  - **Volume vs average volume:** unusual volume often means news or a big move.
  - **Beta:** how much it swings compared to the market. 1.5 means about 50% more volatile than the S&P.
- **About:** what the company does, its sector and its number of employees.
- **Analyst ratings and next earnings date:** includes a countdown. This matters a lot for options, because prices usually jump on earnings day and option prices are inflated going into it.
- **News:** the latest 8 headlines for this stock.
- **Paper Buy/Sell:** records a practice stock trade and tracks your shares and average cost.
- **Options chain** (Options button):
  - The full list of calls and puts for each expiration date.
  - A marked line shows where the current stock price is, so you can see which strikes are in or out of the money.
  - Click a contract to open a paper ticket.

### Scout list (screener)

This filters a set of stocks so you can find ideas instead of guessing.

- **Fundamental filters:** minimum market cap, maximum P/E, price range, sector, minimum dividend yield and analyst rating (1 = Strong Buy, 5 = Sell).
- **Setup scans:** chart patterns traders look for.
  - **20-day breakout:** the price broke above its 20-day high, so momentum is starting.
  - **Bull flag:** a strong run-up, then a tight pause. It often continues upward.
  - **Reclaimed 20-day average:** the price climbed back above its 1-month trend line.
  - **Oversold (RSI < 30):** sold off hard and may be due for a bounce.
  - **Oversold bounce:** it was oversold and is now turning up.
  - **Opening-range breakout:** broke above the first part of the day's trading range.
- Each result says **why it matched**, for example "Matched because P/E 18.2 ≤ 25". You aren't trusting a black box.

**How it helps:** you start from stocks that meet your criteria and are showing a pattern, instead of chasing whatever is trending.

---

## 3. Duck (news briefing)

- Headlines for **your watchlist tickers only** (up to 10), newest first. Each one is tagged positive, negative or neutral.
- Below that is **Broad market (SPY)** news, so you know the overall mood: Fed, inflation, economy.
- The app puts this step *before* the simulator on purpose: "Read the story before you size a crucible run."

**How it helps:**

- Options are very sensitive to news. A call bought just before bad news can lose most of its value in a day.
- Duck tells you *why* a stock is moving, and whether a big event like earnings, an FDA decision, a lawsuit or guidance is coming that could blow up the trade.

---

## 4. Activity

It has four tabs:

1. **Upcoming:** which companies report earnings soon. These are the days to avoid holding options, or to target if you're trading the earnings move on purpose.
2. **Earnings:** recent results, meaning whether companies beat or missed expectations.
3. **Market news:** a general Yahoo market news feed.
4. **Paper tickets:** the full history of your practice trades, up to the last 100.

**How it helps:** Upcoming is a calendar of risk. Paper tickets is your trading journal, so you can look back at what you tried.

---

## 5. Crucible (options simulator): the core of the app

You describe a trade the way you would on Robinhood, and the app shows you how it is likely to play out.

### What you enter (left side)

- **Ticker and strategy:**
  - **Call:** you profit if the stock goes up.
  - **Put:** you profit if the stock goes down.
  - **Vertical (spread):** buy one option and sell another. The max loss is lower and the max profit is capped.
    - **Call spread:** bullish.
    - **Put spread:** bearish.
- **Expiration:** shows "· N days" so you see the DTE (days to expiration).
- **Strike(s).**
- **Option price:** what you'd actually pay per share, as quoted on Robinhood. For spreads you enter the price paid for one leg and the price received for the other. The app shows the real cost: price × 100 × contracts.
- **Take profit / Stop loss:** your planned exits.
- **Model settings (optional, auto-filled):** current price, volatility, interest rate, seed and number of replays. You can ignore all of this. When you type an option price, the app works out the volatility from that price automatically.

### What it shows you (the analysis)

- **Payoff at expiry:** a chart of profit or loss at every stock price on expiration day. It marks your **breakeven (BE)**, where you stop losing and start making money.
- **Profit and loss for underlying moves:** what happens to your position if the stock moves +5%, −5%, +10% and so on, *before* expiration.
- **Simulated price cone:** the range of likely prices between now and expiration, narrow near today and wider later.
- **Profit distribution at expiry:** the results of **10,000 replays**.
  - Each replay rebuilds the stock's path using its own real 5-minute price moves from the last ~60 days, matched to the same time of day.
  - The result is a realistic spread of outcomes rather than a textbook guess.
- **Greeks (position):**
  - **Delta:** how much your position gains or loses per $1 move in the stock.
  - **Theta:** how much you lose each day from time decay. This is the silent killer for option buyers.
  - **Vega:** how much it changes if volatility rises or falls, which matters around earnings.
  - **Gamma:** how fast delta changes.
- **Bracket:** per-share exit levels for your take-profit and stop-loss plan.
- **Contract sizing:** how many contracts your rules allow given your war chest.
- **Backtest across past monthly expiries:** "If I'd made this same kind of trade every month in the past, how often would it have won?" That gives a **backtested win rate**.

### Trade probability panel

- **Probability of profit:** the chance you make *any* money by expiration.
- **Expires in the money:** the chance the option has value at expiration.
- **Touches 50% of max profit:** the chance it hits half your max profit at some point. This is a common take-profit target.
- **Expected value (EV):** the average profit or loss across all 10,000 replays.
  - Negative EV means that if you made this trade many times, you'd lose money on average, even if it sometimes wins big.
- **P50:** the middle outcome, the "typical" result.

### Your rules · trader-risk check

The trade gets a **score from 0 to 100** and a pass/fail check against each rule you set in Armory:

| Rule | Default | What it protects you from |
|---|---|---|
| Max loss vs account | 2% of war chest | One bad trade wiping you out |
| Probability of profit | ≥ 50% | Lottery-ticket trades |
| Expected value | ≥ $0 | Trades that lose money on average |
| Reward to risk | your minimum | Risking $500 to make $50 |
| Capital vs position cap | your % | Putting too much into one stock |

Each check explains why it passed or failed, in plain English.

Then **"Paper ticket"** saves the trade to your Activity history and Recent sorties.

**How it helps:** this is where you catch bad trades *before* they cost you. Common examples:

- A cheap far-out-of-the-money call can look exciting but have a 12% chance of profit and negative EV.
- A trade can risk 8% of your account when your rule says 2%.
- A weekly option can lose 15% per day to theta.

The simulator shows all of this in numbers before you place the real trade on Robinhood.

---

## 6. Armory (settings and info)

- **Risk rules and keys:**
  - **Account size:** matches your war chest.
  - **Max risk per trade:** for example 2% means $200 on $10k.
  - **Minimum probability of profit.**
  - **Minimum expected value.**
  - **Minimum reward : risk.**
  - **Max capital per position.**
  - **Cash buffer:** a percentage that is never invested.
  - **API keys:** Alpaca (live prices), Finnhub (backup) and optional news/Yahoo keys. They're saved in the `.data` folder on your PC, which is why they survive closing the browser.
- **Oath and disclosures:**
  - Data sources and their limits.
  - How the probabilities are calculated.
  - The reminder that this is educational and nothing here is financial advice.

**How it helps:** you set your discipline *once*, while you're calm. Then every trade in the Crucible is held to it, even when you're excited about a setup.

---

## The intended workflow

1. **War room:** how's the market and my watchlist today?
2. **Scout list / Search:** find a stock with a setup, or check one you're curious about.
3. **Stock page:** check the chart, the stats and when earnings are.
4. **Duck:** read the news. Is there a reason it's moving, or a landmine coming?
5. **Crucible:** enter the exact contract and price from Robinhood. Check the probability of profit, EV, theta and the rule score.
6. **Decide:** if it passes your rules, *you* place it on Robinhood yourself. Save a paper ticket either way, so Activity becomes your journal.

The main idea is that the app slows you down between "this looks good" and "I bought it." That gap is where most options losses happen.

One limit to keep in mind: the probabilities are model estimates built from the stock's last ~60 days of price behavior. They can't foresee surprise events, so a 70% probability of profit is not a promise.
