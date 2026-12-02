/**
 * GET /api/news/reddit?symbols=AAPL,MSFT&hours=36&sort=hot|new|top
 * Credentials: request headers (from Settings) or env REDDIT_CLIENT_ID / SECRET / USER_AGENT.
 * Subreddits: x-war-room-reddit-subs header, REDDIT_SUBREDDITS env, or defaults.
 * Callers: RedditFeed / NewsBriefing. Replaces deleted /api/news/x.
 * User: Reddit OAuth script token + public JSON fallback; no keys in source.
 */
import type { NextRequest } from "next/server";
import { runtimeSecret } from "@/lib/desktop/runtimeSecrets";
import { getRedditNews, type RedditSort } from "@/services/redditNews";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function headerOrEnv(req: NextRequest, header: string, envKey: string): string {
  return (req.headers.get(header) || runtimeSecret(envKey) || process.env[envKey] || "").trim();
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const symbols = (sp.get("symbols") || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const hours = Math.min(168, Math.max(1, Number(sp.get("hours") || 36) || 36));
  const sortRaw = (sp.get("sort") || "new").toLowerCase();
  const sort: RedditSort = sortRaw === "hot" || sortRaw === "top" ? sortRaw : "new";

  const clientId = headerOrEnv(req, "x-war-room-reddit-id", "REDDIT_CLIENT_ID");
  const clientSecret = headerOrEnv(req, "x-war-room-reddit-secret", "REDDIT_CLIENT_SECRET");
  const userAgent = headerOrEnv(req, "x-war-room-reddit-ua", "REDDIT_USER_AGENT");
  const subreddits =
    headerOrEnv(req, "x-war-room-reddit-subs", "REDDIT_SUBREDDITS") || null;

  const creds =
    clientId && clientSecret && userAgent
      ? { clientId, clientSecret, userAgent }
      : null;

  try {
    const result = await getRedditNews({ symbols, hours, sort, creds, subreddits });
    return Response.json(result);
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Reddit fetch failed" },
      { status: 500 },
    );
  }
}

