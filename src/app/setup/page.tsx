/**
 * Callers: AppShell first-launch redirect. Setup for Reddit + Alpaca keys.
 * User: "On first launch with no keys set, open a simple setup screen… Skip for now… keychain"
 * Reddit and Alpaca are optional; Skip must always leave this screen.
 */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, inputClass } from "@/components/ui/primitives";
import { isTauriDesktop, setSecret, writeAppJson } from "@/lib/desktop/persist";

const SETUP_DONE = "setup-complete.json";

function markSetupDone(skipped: boolean) {
  try {
    localStorage.setItem(SETUP_DONE, JSON.stringify({ at: Date.now(), skipped }));
  } catch {
    /* quota / private mode */
  }
}

export default function SetupPage() {
  const router = useRouter();
  const [alpacaKey, setAlpacaKey] = useState("");
  const [alpacaSecret, setAlpacaSecret] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const desktop = isTauriDesktop();

  useEffect(() => {
    document.title = "Knight Ledger setup";
  }, []);

  async function leaveSetup(skipped: boolean) {
    markSetupDone(skipped);
    try {
      await writeAppJson(SETUP_DONE, { at: Date.now(), skipped });
    } catch {
      /* localStorage already marked */
    }
    // Hard navigate so a flaky App Router replace cannot bounce back to /setup.
    try {
      router.replace("/war-room");
    } catch {
      /* ignore */
    }
    if (typeof window !== "undefined") {
      window.location.assign("/war-room");
    }
  }

  async function saveAndContinue() {
    setBusy(true);
    setMsg(null);
    try {
      if (desktop) {
        try {
          if (alpacaKey.trim()) await setSecret("alpacaApiKey", alpacaKey.trim());
          if (alpacaSecret.trim()) await setSecret("alpacaApiSecret", alpacaSecret.trim());
        } catch (e) {
          setMsg(e instanceof Error ? e.message : "Could not save keys to the keychain.");
          setBusy(false);
          return;
        }
      }
      await leaveSetup(false);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not finish setup.");
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    setBusy(true);
    setMsg(null);
    try {
      await leaveSetup(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not skip setup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 py-10">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">First launch</p>
        <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight">Set up live data</h1>
        <p className="mt-2 text-sm text-muted">
          Everything here is optional. Skip to open the desk now; add Alpaca later in Settings.
          Keys stay in the system keychain on this computer.
        </p>
      </header>
      <Card className="flex flex-col gap-4 p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Alpaca (optional)</p>
        <Field
          label="Alpaca API key"
          htmlFor="su-alpaca-key"
          hint={
            <span>
              Free IEX keys from{" "}
              <a
                className="text-gold underline-offset-2 hover:underline"
                href="https://alpaca.markets"
                target="_blank"
                rel="noopener noreferrer"
              >
                alpaca.markets
              </a>
            </span>
          }
        >
          <input
            id="su-alpaca-key"
            type="password"
            className={inputClass}
            value={alpacaKey}
            onChange={(e) => setAlpacaKey(e.target.value)}
            autoComplete="off"
            placeholder="Leave blank to skip"
          />
        </Field>
        <Field label="Alpaca API secret" htmlFor="su-alpaca-secret">
          <input
            id="su-alpaca-secret"
            type="password"
            className={inputClass}
            value={alpacaSecret}
            onChange={(e) => setAlpacaSecret(e.target.value)}
            autoComplete="off"
            placeholder="Leave blank to skip"
          />
        </Field>
      </Card>
      {msg ? <p className="text-sm text-loss">{msg}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button variant="ghost" disabled={busy} onClick={() => void skip()}>
          Skip for now
        </Button>
        <Button variant="primary" disabled={busy} onClick={() => void saveAndContinue()}>
          Save and open desk
        </Button>
      </div>
    </div>
  );
}
