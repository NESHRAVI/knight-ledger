/**
 * Callers: API routes (live/ticks, reddit, quote). Reads WAR_ROOM_DATA_DIR/runtime-secrets.json.
 * User: keys in keychain mirrored for the bundled Next sidecar after save without restart.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type SecretsFile = Record<string, string>;

let cache: { at: number; data: SecretsFile } | null = null;

/** Desktop sidecar passes WAR_ROOM_DATA_DIR; the browser build keeps its files in <project>/.data. */
export function dataDir(): string {
  return process.env.WAR_ROOM_DATA_DIR || join(process.cwd(), ".data");
}

function readFile(): SecretsFile {
  const dir = dataDir();
  const now = Date.now();
  if (cache && now - cache.at < 2000) return cache.data;
  try {
    const path = join(dir, "runtime-secrets.json");
    if (!existsSync(path)) {
      cache = { at: now, data: {} };
      return {};
    }
    const data = JSON.parse(readFileSync(path, "utf8")) as SecretsFile;
    cache = { at: now, data: data && typeof data === "object" ? data : {} };
    return cache.data;
  } catch {
    return {};
  }
}

const FILE_TO_ENV: Record<string, string> = {
  alpacaApiKey: "ALPACA_API_KEY",
  alpacaApiSecret: "ALPACA_API_SECRET",
  finnhubApiKey: "FINNHUB_API_KEY",
  redditClientId: "REDDIT_CLIENT_ID",
  redditClientSecret: "REDDIT_CLIENT_SECRET",
  redditUserAgent: "REDDIT_USER_AGENT",
  redditSubreddits: "REDDIT_SUBREDDITS",
  newsApiKey: "NEWS_API_KEY",
  yahooCookie: "YAHOO_COOKIE",
};

export function runtimeSecret(envKey: string): string {
  const fromEnv = (process.env[envKey] || "").trim();
  if (fromEnv) return fromEnv;
  const file = readFile();
  for (const [fk, ek] of Object.entries(FILE_TO_ENV)) {
    if (ek === envKey && typeof file[fk] === "string" && file[fk].trim()) {
      return file[fk].trim();
    }
  }
  return "";
}
