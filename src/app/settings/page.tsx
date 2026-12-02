"use client";

/**
 * Callers: AppShell Armory match includes /settings.
 * Schema: store.rules + keychain/local secrets + launch-at-startup.
 * User: Reddit/Alpaca keys in keychain; Launch at startup toggle.
 */
import { useEffect, useState } from "react";
import { Button, Card, Field, NumberInput, inputClass } from "@/components/ui/primitives";
import { actions, useHydrated, useStore } from "@/hooks/useStore";
import { DEFAULT_RULES } from "@/lib/trader/rules";
import { money } from "@/lib/format";
import {
  getLaunchAtStartup,
  isTauriDesktop,
  setLaunchAtStartup,
} from "@/lib/desktop/persist";
import { loadSecretsAsync, saveSecretsAsync, type DeskSecrets } from "@/lib/desktop/secrets";

const EMPTY_SECRETS: DeskSecrets = {
  yahooCookie: "",
  newsApiKey: "",
  redditClientId: "",
  redditClientSecret: "",
  redditUserAgent: "",
  redditSubreddits: "wallstreetbets, options, stocks, investing, StockMarket, thetagang",
  alpacaApiKey: "",
  alpacaApiSecret: "",
  finnhubApiKey: "",
};

export default function SettingsPage() {
  const hydrated = useHydrated();
  const r = useStore((s) => s.rules);
  const [secrets, setSecrets] = useState<DeskSecrets>(EMPTY_SECRETS);
  const [secretMsg, setSecretMsg] = useState<string | null>(null);
  const [launchAtStartup, setLaunch] = useState(false);
  const [launchMsg, setLaunchMsg] = useState<string | null>(null);
  const desktop = isTauriDesktop();

  useEffect(() => {
    void loadSecretsAsync().then(setSecrets);
    if (desktop) void getLaunchAtStartup().then(setLaunch);
  }, [desktop]);

  if (!hydrated) return null;
  const pctField = (v: number) => Number((v * 100).toFixed(2));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <header>
        <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-gold">Settings</p>
        <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight">Risk rules and keys</h1>
        <p className="mt-1 text-sm text-muted">
          The probability panel checks every simulated trade against these rules and sizes contracts from your war chest.
          Desk data lives in the app data folder. API keys use the system keychain on the installed desktop app.
        </p>
      </header>

      {desktop ? (
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-lg font-semibold tracking-tight">Desktop</h2>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--gold)]"
              checked={launchAtStartup}
              onChange={(e) => {
                const next = e.target.checked;
                setLaunch(next);
                void setLaunchAtStartup(next)
                  .then(() => setLaunchMsg(next ? "Will open when you sign in." : "Startup launch off."))
                  .catch((err) => setLaunchMsg(err instanceof Error ? err.message : "Could not update startup."));
              }}
            />
            Launch Knight Ledger at startup
          </label>
          {launchMsg ? <p className="text-xs text-muted" role="status">{launchMsg}</p> : null}
        </Card>
      ) : null}

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Account size" htmlFor="r-acct">
          <NumberInput id="r-acct" value={r.accountSize} prefix="$" step={100} min={0} onChange={(v) => actions.setRules({ accountSize: Math.max(0, v || 0) })} />
        </Field>
        <Field label="Max risk per trade" htmlFor="r-risk" hint={`= ${money(r.accountSize * r.maxRiskPct, 0)} per trade`}>
          <NumberInput id="r-risk" value={pctField(r.maxRiskPct)} suffix="%" step={0.25} min={0} onChange={(v) => actions.setRules({ maxRiskPct: Math.max(0, (v || 0) / 100) })} />
        </Field>
        <Field label="Minimum probability of profit" htmlFor="r-pop">
          <NumberInput id="r-pop" value={pctField(r.minPop)} suffix="%" step={1} min={0} max={100} onChange={(v) => actions.setRules({ minPop: Math.min(1, Math.max(0, (v || 0) / 100)) })} />
        </Field>
        <Field label="Minimum expected value" htmlFor="r-ev">
          <NumberInput id="r-ev" value={r.minEv} prefix="$" step={5} onChange={(v) => actions.setRules({ minEv: Number.isFinite(v) ? v : 0 })} />
        </Field>
        <Field label="Minimum reward : risk" htmlFor="r-rr">
          <NumberInput id="r-rr" value={r.minRewardRisk} step={0.1} min={0} onChange={(v) => actions.setRules({ minRewardRisk: Math.max(0, v || 0) })} />
        </Field>
        <Field label="Max capital per position" htmlFor="r-pos" hint={`= ${money(r.accountSize * r.maxPositionPct, 0)}`}>
          <NumberInput id="r-pos" value={pctField(r.maxPositionPct)} suffix="%" step={1} min={0} max={100} onChange={(v) => actions.setRules({ maxPositionPct: Math.min(1, Math.max(0, (v || 0) / 100)) })} />
        </Field>
        <Field label="Cash buffer (never invested)" htmlFor="r-buf">
          <NumberInput id="r-buf" value={pctField(r.cashBufferPct)} suffix="%" step={1} min={0} max={100} onChange={(v) => actions.setRules({ cashBufferPct: Math.min(1, Math.max(0, (v || 0) / 100)) })} />
        </Field>
      </Card>
      <div>
        <Button variant="ghost" onClick={() => actions.setRules(DEFAULT_RULES)}>
          Reset rules to defaults
        </Button>
      </div>

      <section aria-labelledby="keys-h" className="flex flex-col gap-3">
        <h2 id="keys-h" className="font-display text-xl font-semibold tracking-tight">
          API keys
        </h2>
        <p className="text-sm text-muted">
          Optional. Live quotes and news still need the internet.
          {desktop
            ? " Keys are saved in the Windows Credential Manager / system keychain."
            : " Keys are saved in a file on this computer (the app's .data folder), so closing the browser keeps them."}{" "}
          Get Alpaca keys at{" "}
          <a className="text-gold underline-offset-2 hover:underline" href="https://alpaca.markets" target="_blank" rel="noopener noreferrer">
            alpaca.markets
          </a>
          .
        </p>
        <Card className="grid gap-4 p-5">
          <Field label="News API key (optional)" htmlFor="k-news">
            <input id="k-news" type="password" autoComplete="off" className={inputClass} value={secrets.newsApiKey} onChange={(e) => setSecrets((s) => ({ ...s, newsApiKey: e.target.value }))} placeholder="Leave blank to use built-in public feeds" />
          </Field>
          <Field label="Yahoo session cookie (optional)" htmlFor="k-yahoo">
            <input id="k-yahoo" type="password" autoComplete="off" className={inputClass} value={secrets.yahooCookie} onChange={(e) => setSecrets((s) => ({ ...s, yahooCookie: e.target.value }))} placeholder="Only if public Yahoo requests fail" />
          </Field>
          <Field label="Alpaca API key" htmlFor="k-alpaca-key" hint="Powers the LIVE ticker via the app backend (IEX).">
            <input id="k-alpaca-key" type="password" autoComplete="off" className={inputClass} value={secrets.alpacaApiKey} onChange={(e) => setSecrets((s) => ({ ...s, alpacaApiKey: e.target.value }))} placeholder="AK…" />
          </Field>
          <Field label="Alpaca API secret" htmlFor="k-alpaca-secret">
            <input id="k-alpaca-secret" type="password" autoComplete="off" className={inputClass} value={secrets.alpacaApiSecret} onChange={(e) => setSecrets((s) => ({ ...s, alpacaApiSecret: e.target.value }))} placeholder="Secret key" />
          </Field>
          <Field label="Finnhub API key (backup)" htmlFor="k-finnhub" hint="Used if Alpaca is missing. Free key from finnhub.io.">
            <input id="k-finnhub" type="password" autoComplete="off" className={inputClass} value={secrets.finnhubApiKey} onChange={(e) => setSecrets((s) => ({ ...s, finnhubApiKey: e.target.value }))} placeholder="Finnhub token" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              onClick={() => {
                saveSecretsAsync(secrets).then(
                  () => setSecretMsg(desktop ? "Saved to the system keychain." : "Saved on this computer."),
                  (e: unknown) => setSecretMsg(`Not saved: ${e instanceof Error ? e.message : "unknown error"}. Is Knight Ledger running?`),
                );
              }}
            >
              Save keys
            </Button>
            {secretMsg ? (
              <span className="text-xs text-muted" role="status">
                {secretMsg}
              </span>
            ) : null}
          </div>
        </Card>
      </section>
    </div>
  );
}
