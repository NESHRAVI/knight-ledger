/**
 * Callers: package.json scripts lint:copy / test:copy.
 * No prior em-dash lint. Scans src ts/tsx/js/jsx/mdx with comments stripped.
 * User: Add a lint check or test that fails if an em dash appears in UI copy.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(process.cwd(), "src");
const EM = "\u2014";
const EN = "\u2013";
const SKIP_DIRS = new Set(["node_modules", ".next"]);

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|jsx|js|mdx)$/.test(name)) out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const hits = [];

for (const file of files) {
  const text = stripComments(readFileSync(file, "utf8"));
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.includes(EM) || line.includes(EN)) {
      hits.push(`${relative(process.cwd(), file)}:${i + 1}: ${line.trim().slice(0, 120)}`);
    }
  });
}

if (hits.length) {
  console.error("Em/en dash found in UI source:\n");
  for (const h of hits) console.error(`  ${h}`);
  console.error(`\n${hits.length} hit(s). Rewrite with a period, comma, or "and"/"to". Use "n/a" for empty values.`);
  process.exit(1);
}

console.log("check-no-emdash: ok");
