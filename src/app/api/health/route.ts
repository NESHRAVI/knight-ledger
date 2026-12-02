/** Callers: Tauri sidecar wait_for_ready (server.rs). User: self-contained desktop boot. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    ok: true,
    desktop: process.env.WAR_ROOM_DESKTOP === "1",
    asOf: Date.now(),
  });
}
