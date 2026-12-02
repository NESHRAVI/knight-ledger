import { redirect } from "next/navigation";

/**
 * Callers: Next.js App Router matches /keep → this page only.
 * No prior /keep route file (glob found 0). Root / already redirects via src/app/page.tsx.
 * User: "route (/keep becomes /war-room, with a redirect from the old path)"
 */
export default function KeepRedirect() {
  redirect("/war-room");
}
