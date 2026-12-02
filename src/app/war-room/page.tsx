"use client";

import { useState } from "react";
import { IconTile, NavAnimatedIcon } from "@/components/brand/nav-icons";
import { WatchList } from "@/components/market/WatchList";
import { NewsList } from "@/components/market/NewsList";
import { MotionPage } from "@/components/motion/MotionPage";
import { Reveal } from "@/components/motion/Reveal";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Button, Card, NumberInput } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { actions, useHydrated, useStore } from "@/hooks/useStore";
import { money, timeAgo } from "@/lib/format";

function WarChest({ cash }: { cash: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(cash);
  return (
    <Card className="icon-host flex flex-wrap items-center justify-between gap-3 border-gold/25 px-5 py-4">
      <div className="flex items-start gap-3">
        <IconTile kind="warchest" className="mt-0.5" />
        <div>
          <div className="font-display text-sm font-semibold tracking-wide text-gold">War chest</div>
          {editing ? (
            <form
              className="mt-1 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                actions.setCash(draft || 0);
                setEditing(false);
              }}
            >
              <div className="w-40">
                <NumberInput id="cash" value={draft} onChange={setDraft} prefix="$" step={100} min={0} aria-label="War chest cash" />
              </div>
              <Button type="submit" variant="primary">
                Save
              </Button>
            </form>
          ) : (
            <div className="num mt-0.5 text-2xl font-semibold text-fg">{money(cash)}</div>
          )}
        </div>
      </div>
      {!editing && (
        <Button
          variant="ghost"
          onClick={() => {
            setDraft(cash);
            setEditing(true);
          }}
        >
          Set cash
        </Button>
      )}
      <p className="w-full text-[11px] text-faint">
        Paper cash for sizing option sims and risk rules. Nothing is connected to a brokerage.
      </p>
    </Card>
  );
}

export default function HomePage() {
  const hydrated = useHydrated();
  const cash = useStore((s) => s.cash);
  const watchlist = useStore((s) => s.watchlist);
  const tickets = useStore((s) => s.tickets);

  return (
    <MotionPage className="flex flex-col gap-10">
      <section
        aria-label="War Room"
        className="knight-atmosphere relative -mx-4 overflow-hidden border-b border-line px-4 pb-10 pt-6 sm:-mx-6 sm:px-6 md:rounded-3xl md:border md:pt-8"
      >
        <div className="relative z-10 flex max-w-2xl flex-col gap-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">War Room</p>
          <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-fg sm:text-5xl md:text-[56px]">
            Your options<br />
            <span className="text-gold">war room.</span>
          </h1>
          <p className="max-w-md text-[17px] leading-relaxed text-muted">
            War chest, Duck briefing, then Crucible. Read the news, run 10,000 replays, and size with your rules. Educational desk, not a broker.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <TransitionLink
              href="/simulator"
              className="icon-host press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gold px-6 text-[15px] font-semibold text-on-gold hover:brightness-110"
            >
              <NavAnimatedIcon kind="crucible" className="nav-glyph text-on-gold" />
              Enter the crucible
            </TransitionLink>
            <TransitionLink
              href="/news"
              className="icon-host press inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 text-[15px] font-semibold text-fg hover:bg-surface-2"
            >
              <NavAnimatedIcon kind="duck" className="nav-glyph text-gold" />
              Duck news
            </TransitionLink>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-8">
          <WarChest cash={hydrated ? cash : 0} />

          <Reveal>
            <section aria-labelledby="sortie-h" className="flex flex-col gap-3">
              <h2 id="sortie-h" className="font-display text-xl font-semibold tracking-tight">
                Recent sorties
              </h2>
              {!hydrated || tickets.length === 0 ? (
                <p className="text-sm text-muted">Paper tickets from the simulator land here. Run a trade to fill your activity.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {tickets.slice(0, 5).map((t) => (
                    <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
                      <span
                        className={`w-12 rounded-md py-0.5 text-center text-[11px] font-bold uppercase ${
                          t.side === "buy" ? "bg-gold/15 text-gold" : "bg-loss/15 text-loss"
                        }`}
                      >
                        {t.side}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{t.description}</span>
                        <span className="text-[11px] text-faint">{timeAgo(t.createdAt)}</span>
                      </span>
                      <span className="num text-sm text-muted">{money(t.estimate)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <TransitionLink href="/activity" className="press inline-flex items-center gap-1 text-sm font-semibold text-gold">
                Open activity <Icon name="chevron-right" size={16} />
              </TransitionLink>
            </section>
          </Reveal>

          <Reveal>
            <NewsList title="Field reports" layout="cards" limit={5} />
          </Reveal>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
          <TransitionLink href="/news" className="icon-host press market-card flex items-center gap-3 rounded-2xl p-4">
            <IconTile kind="duck" />
            <span className="flex-1">
              <span className="block font-semibold text-gold">Duck briefing</span>
              <span className="text-xs text-muted">Watchlist news before you size</span>
            </span>
            <Icon name="chevron-right" className="text-muted" />
          </TransitionLink>
          <TransitionLink href="/simulator" className="icon-host press market-card flex items-center gap-3 rounded-2xl p-4">
            <IconTile kind="crucible" />
            <span className="flex-1">
              <span className="block font-semibold">Crucible</span>
              <span className="text-xs text-muted">10,000 replays · payoff · probabilities</span>
            </span>
            <Icon name="chevron-right" className="text-muted" />
          </TransitionLink>
          <TransitionLink href="/screener" className="icon-host press market-card flex items-center gap-3 rounded-2xl p-4">
            <IconTile kind="scoutlist" />
            <span className="flex-1">
              <span className="block font-semibold">Scout list</span>
              <span className="text-xs text-muted">Filters and setup scans</span>
            </span>
            <Icon name="chevron-right" className="text-muted" />
          </TransitionLink>
          <Reveal>
            <WatchList title="Watchlist" symbols={hydrated ? watchlist : []} editable />
          </Reveal>
        </aside>
      </div>
    </MotionPage>
  );
}
