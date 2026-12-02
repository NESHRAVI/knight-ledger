import { Card } from "@/components/ui/primitives";

export const metadata = { title: "Oath | Knight Ledger" };

export default function AboutPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 text-[15px] leading-relaxed">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Oath &amp; disclosures</h1>
      <Card className="border-warn/40 p-5">
        <h2 className="mb-2 font-semibold text-warn">Personal educational use only</h2>
        <ul className="list-disc space-y-1 pl-5 text-fg/85">
          <li>Data may be delayed, incomplete or wrong. Every price shows its timestamp and a Delayed badge.</li>
          <li>Options involve substantial risk, including the loss of the entire premium, and are not suitable for every investor.</li>
          <li>Nothing here is financial advice. Probabilities and simulations are model estimates, not predictions.</li>
          <li>No auto-trading, no order placement and no real money in v1. Tickets are paper records. No trade executes without your explicit approval, and the default is paper trading.</li>
        </ul>
      </Card>
      <section>
        <h2 className="mb-2 text-xl font-semibold">Data sources</h2>
        <ul className="list-disc space-y-1 pl-5 text-fg/85">
          <li>Yahoo Finance public chart, quote, options, quoteSummary and search endpoints, via this app&apos;s server routes (cached: quotes 60 seconds). Unofficial and free; they can rate-limit, lag or leave gaps in option chains.</li>
          <li>Stooq daily prices as a fallback for daily charts when Yahoo fails (best effort; Stooq sometimes blocks automated requests).</li>
          <li>No brokerage is connected. War-chest cash (and optional paper tickets) stay in this browser only. There is no investing portfolio to sync.</li>
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-semibold">How the probabilities are made</h2>
        <p className="text-fg/85">One engine: the trader-timemachine method from the open-source day-trader-skill, ported to TypeScript. It runs 10,000 seeded replays of your holding period. Every 5-minute bar is drawn from the stock&apos;s own last ~60 days of bars at the same time of day, and the history replay re-runs the same holding period from every past day. Same seed and same data give the same numbers. The equity-mode port matches the Python reference number-for-number on the skill&apos;s test fixture.</p>
      </section>
    </div>
  );
}
