import type { NextRequest } from "next/server";
import { search } from "@/services/marketData";
import { handle } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 40).trim();
  return handle(async () => ({ results: q ? await search(q) : [] }));
}
