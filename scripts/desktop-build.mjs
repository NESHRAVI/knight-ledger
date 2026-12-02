const { spawnSync } = require("node:child_process");
const path = require("node:path");
const os = require("node:os");

const winlibs = path.join(
  os.homedir(),
  "AppData/Local/Microsoft/WinGet/Packages/BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe/mingw64/bin",
);
const targetDir = path.join(os.homedir(), "AppData/Local/kl-cargo-target");
const env = {
  ...process.env,
  CARGO_TARGET_DIR: targetDir,
  PATH: `${winlibs}${path.delimiter}${process.env.PATH || ""}`,
};
const r = spawnSync("npx", ["tauri", "build", ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
  shell: true,
  cwd: path.join(__dirname, ".."),
});
process.exit(r.status ?? 1);