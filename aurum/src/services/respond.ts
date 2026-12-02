import "server-only";
import { NextResponse } from "next/server";
import type { ApiResult, DataMode } from "@/types/market";
import { MissingKeyError, UpstreamError } from "./http";
import { TMError } from "@/lib/timemachine/engine";

export class BadRequest extends Error {}

interface Meta {
  source: string;
  mode: DataMode;
}

/** Wrap a loader into the ApiResult shape. Missing keys become a 200 with code "missing_key" so the UI can show a connect state. */
export async function respond<T>(meta: Meta, load: () => Promise<{ value: T; cached: boolean; storedAt: number }>) {
  try {
    const r = await load();
    const body: ApiResult<T> = { ok: true, data: r.value, provider: { source: meta.source, mode: meta.mode, fetchedAt: r.storedAt, cached: r.cached } };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    let body: ApiResult<T>;
    let status = 200;
    if (e instanceof MissingKeyError) body = { ok: false, error: { code: "missing_key", message: e.message, key: e.key } };
    else if (e instanceof BadRequest || e instanceof TMError) {
      body = { ok: false, error: { code: "bad_request", message: e.message } };
      status = 400;
    } else if (e instanceof UpstreamError) {
      body = { ok: false, error: { code: e.status === 404 ? "not_found" : "upstream", message: e.message } };
      status = 502;
    } else {
      console.error(e);
      body = { ok: false, error: { code: "upstream", message: "Something went wrong on the server." } };
      status = 500;
    }
    return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  }
}

export function symbolParam(v: string | null): string {
  const s = (v ?? "").trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(s)) throw new BadRequest("Give a ticker symbol like AAPL.");
  return s;
}

export function now<T>(value: T) {
  return { value, cached: false, storedAt: Date.now() };
}
