/**
 * GET/PUT /api/store?name=app-state.json — the browser build's stand-in for the desktop app-data folder.
 * Callers: lib/desktop/persist.ts (readAppJson / writeAppJson). Files live in dataDir() (<project>/.data).
 * User: keys and app data must survive closing the browser (it clears site data on close).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { dataDir } from "@/lib/desktop/runtimeSecrets";

export const dynamic = "force-dynamic";

// Plain file names only, so a name can never point outside the data folder.
const NAME = /^[a-z0-9][a-z0-9-]{0,63}\.json$/;
// Holds API keys: answer only requests addressed to this machine (blocks DNS-rebinding pages).
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function check(req: NextRequest): { path: string } | Response {
  if (!LOCAL_HOST.test(req.headers.get("host") ?? "")) return Response.json({ error: "Local requests only" }, { status: 403 });
  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!NAME.test(name)) return Response.json({ error: "Invalid name" }, { status: 400 });
  return { path: join(dataDir(), name) };
}

export async function GET(req: NextRequest) {
  const c = check(req);
  if (c instanceof Response) return c;
  try {
    return new Response(await readFile(c.path, "utf8"), { headers: { "content-type": "application/json" } });
  } catch {
    return Response.json(null);
  }
}

export async function PUT(req: NextRequest) {
  const c = check(req);
  if (c instanceof Response) return c;
  let body: string;
  try {
    body = JSON.stringify(await req.json());
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  // Write then rename, so a crash mid-write never leaves a half-written file.
  await mkdir(dataDir(), { recursive: true });
  const tmp = `${c.path}.tmp`;
  await writeFile(tmp, body, "utf8");
  await rename(tmp, c.path);
  return Response.json({ ok: true });
}
