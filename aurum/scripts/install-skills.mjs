// Unpacks the project-scope Claude Code skills into .claude/skills.
// The skills are shipped as claude-skills.tar.gz because remote file sync cannot write to .claude.
// Uses the system tar (built into Windows 10+, macOS and Linux).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const archive = path.join(root, "claude-skills.tar.gz");
const dest = path.join(root, ".claude", "skills");
if (!existsSync(archive)) {
  console.error("claude-skills.tar.gz not found");
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
execFileSync("tar", ["-xzf", archive, "-C", dest], { stdio: "inherit" });
console.log("Skills unpacked into .claude/skills");
