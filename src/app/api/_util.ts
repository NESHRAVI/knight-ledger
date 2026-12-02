import { NextResponse } from "next/server";
import { ProviderError } from "@/services/marketData";

const SYMBOL_RE = /^[A-Za-z0-9.\-^=]{1,15}$/;

export function symbolParam(v: string | null): string {
  if (!v || !SYMBOL_RE.test(v)) throw new ProviderError("a valid ticker symbol is required", 400);
  return v.toUpperCase();
}

export function symbolsParam(v: string | null, max = 60): string[] {
  const list = (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!list.length || list.length > max || !list.every((s) => SYMBOL_RE.test(s))) throw new ProviderError(`1 to ${max} valid ticker symbols are required`, 400);
  return list.map((s) => s.toUpperCase());
}

export function oneOf<T extends string>(v: string | null, allowed: readonly T[], fallback: T): T {
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export async function handle<T>(fn: () => Promise<T>): Promise<NextResponse> {
  try {
    return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 500;
    const message = e instanceof Error ? e.message : "unexpected error";
    return NextResponse.json({ error: message }, { status });
  }
}
