import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
const EM = "\u2014";
const EN = "\u2013";
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|jsx|js)$/.test(name)) out.push(p);
  }
  return out;
}
for (const file of walk("src")) {
  const raw = readFileSync(file, "utf8");
  const lines = raw.split(/\n/);
  let changed = false;
  const out = lines.map((line) => {
    if (/^\s*\/\//.test(line) || /^\s*\*/.test(line) || /^\s*\/\*/.test(line)) return line;
    if (!line.includes(EM) && !line.includes(EN)) return line;
    let n = line.split(EM).join(", ");
    n = n.replace(/(\d)\s*\u2013\s*(\d)/g, "$1 to $2");
    n = n.split(EN).join(" to ");
    n = n.replace(/=\s*"\s*,\s*"/g, '= "n/a"');
    n = n.replace(/\?\?\s*"\s*,\s*"/g, '?? "n/a"');
    n = n.replace(/:\s*"\s*,\s*"/g, ': "n/a"');
    n = n.replace(/\|\|\s*"\s*,\s*"/g, '|| "n/a"');
    if (n !== line) changed = true;
    return n;
  });
  if (changed) {
    writeFileSync(file, out.join("\n"));
    console.log("updated", file);
  }
}
