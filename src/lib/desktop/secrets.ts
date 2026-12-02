/**
 * Callers: settings/page.tsx, RedditFeed, useLiveTicker, setup/page.tsx.
 * Tauri: OS keychain via persist.ts. Browser: <project>/.data/runtime-secrets.json via readAppJson/writeAppJson
 * (the browser clears site data on close); the server reads the same file in runtimeSecrets.ts.
 * User: Save keys in the system keychain; first-launch setup.
 */
import {
  deleteSecret,
  getSecret,
  isTauriDesktop,
  readAppJson,
  setSecret,
  writeAppJson,
} from "@/lib/desktop/persist";

export type DeskSecrets = {
  yahooCookie: string;
  newsApiKey: string;
  redditClientId: string;
  redditClientSecret: string;
  redditUserAgent: string;
  /** Comma-separated subreddit names without r/ */
  redditSubreddits: string;
  alpacaApiKey: string;
  alpacaApiSecret: string;
  finnhubApiKey: string;
};

/** Pre-.data browser storage; read only as a fallback. */
const KEY = "war-room-secrets:v1";
/** Same file name runtimeSecrets.ts reads on the server. */
const FILE = "runtime-secrets.json";
const DEFAULT_SUBS = "wallstreetbets, options, stocks, investing, StockMarket, thetagang";

const EMPTY: DeskSecrets = {
  yahooCookie: "",
  newsApiKey: "",
  redditClientId: "",
  redditClientSecret: "",
  redditUserAgent: "",
  redditSubreddits: DEFAULT_SUBS,
  alpacaApiKey: "",
  alpacaApiSecret: "",
  finnhubApiKey: "",
};

const SECRET_FIELDS = [
  "yahooCookie",
  "newsApiKey",
  "redditClientId",
  "redditClientSecret",
  "redditUserAgent",
  "redditSubreddits",
  "alpacaApiKey",
  "alpacaApiSecret",
  "finnhubApiKey",
] as const;

function fromPartial(parsed: Partial<DeskSecrets>): DeskSecrets {
  return {
    yahooCookie: typeof parsed.yahooCookie === "string" ? parsed.yahooCookie : "",
    newsApiKey: typeof parsed.newsApiKey === "string" ? parsed.newsApiKey : "",
    redditClientId: typeof parsed.redditClientId === "string" ? parsed.redditClientId : "",
    redditClientSecret: typeof parsed.redditClientSecret === "string" ? parsed.redditClientSecret : "",
    redditUserAgent: typeof parsed.redditUserAgent === "string" ? parsed.redditUserAgent : "",
    redditSubreddits:
      typeof parsed.redditSubreddits === "string" && parsed.redditSubreddits.trim()
        ? parsed.redditSubreddits
        : DEFAULT_SUBS,
    alpacaApiKey: typeof parsed.alpacaApiKey === "string" ? parsed.alpacaApiKey : "",
    alpacaApiSecret: typeof parsed.alpacaApiSecret === "string" ? parsed.alpacaApiSecret : "",
    finnhubApiKey: typeof parsed.finnhubApiKey === "string" ? parsed.finnhubApiKey : "",
  };
}

/** Sync snapshot for hooks that cannot await (last loaded value, else old localStorage). */
let cached: DeskSecrets = { ...EMPTY };
let loaded = false;

export function loadSecrets(): DeskSecrets {
  if (typeof window === "undefined") return { ...EMPTY };
  if (loaded || isTauriDesktop()) return { ...cached };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    return fromPartial(JSON.parse(raw) as Partial<DeskSecrets>);
  } catch {
    return { ...EMPTY };
  }
}

export async function loadSecretsAsync(): Promise<DeskSecrets> {
  if (typeof window === "undefined") return { ...EMPTY };
  if (isTauriDesktop()) {
    const out: Partial<DeskSecrets> = {};
    for (const field of SECRET_FIELDS) {
      const v = await getSecret(field);
      if (v != null) (out as Record<string, string>)[field] = v;
    }
    cached = fromPartial(out);
    return { ...cached };
  }
  const fromDisk = await readAppJson<Partial<DeskSecrets>>(FILE);
  cached = fromDisk ? fromPartial(fromDisk) : loadSecrets();
  loaded = true;
  return { ...cached };
}

export async function saveSecretsAsync(secrets: DeskSecrets): Promise<void> {
  if (typeof window === "undefined") return;
  const next = fromPartial(secrets);
  cached = next;
  if (isTauriDesktop()) {
    for (const field of SECRET_FIELDS) {
      const val = next[field].trim();
      if (field === "redditSubreddits") {
        await setSecret(field, val || DEFAULT_SUBS);
      } else if (val) {
        await setSecret(field, val);
      } else {
        await deleteSecret(field);
      }
    }
    return;
  }
  loaded = true;
  await writeAppJson(FILE, {
    yahooCookie: next.yahooCookie.trim(),
    newsApiKey: next.newsApiKey.trim(),
    redditClientId: next.redditClientId.trim(),
    redditClientSecret: next.redditClientSecret.trim(),
    redditUserAgent: next.redditUserAgent.trim(),
    redditSubreddits: next.redditSubreddits.trim() || DEFAULT_SUBS,
    alpacaApiKey: next.alpacaApiKey.trim(),
    alpacaApiSecret: next.alpacaApiSecret.trim(),
    finnhubApiKey: next.finnhubApiKey.trim(),
  });
}

/** @deprecated Prefer saveSecretsAsync in desktop builds. */
export function saveSecrets(secrets: DeskSecrets): void {
  void saveSecretsAsync(secrets);
}
