/**
 * Callers: package.json "desktop:prepare" / tauri beforeBuildCommand.
 * No prior desktop-runtime packager. Writes desktop-runtime/ (standalone + node).
 * User: "bundle that server inside the app… and start it automatically when the app opens."
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone");
const staticDir = join(root, ".next", "static");
const publicDir = join(root, "public");
const out = join(root, "desktop-runtime");

if (!existsSync(standalone)) {
  console.error("Missing .next/standalone. Run next build with output: 'standalone' first.");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

cpSync(standalone, out, { recursive: true });
mkdirSync(join(out, ".next"), { recursive: true });
if (existsSync(staticDir)) cpSync(staticDir, join(out, ".next", "static"), { recursive: true });
if (existsSync(publicDir)) cpSync(publicDir, join(out, "public"), { recursive: true });

const nodeSrc = process.execPath;
const nodeDest = join(out, process.platform === "win32" ? "node.exe" : "node");
copyFileSync(nodeSrc, nodeDest);

writeFileSync(
  join(out, "README.txt"),
  "Knight Ledger desktop runtime. Started by the Knight Ledger app. Do not run by hand unless debugging.\n",
);

console.log(`desktop-runtime ready (${nodeDest})`);
