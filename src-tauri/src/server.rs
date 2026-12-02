//! Callers: `lib.rs` setup (`start_sidecar`). No prior sidecar launcher.
//! Spawns bundled Node + Next `server.js`. Schemas: env PORT/HOSTNAME/WAR_ROOM_*.
//! User: "bundle that server inside the app… and start it automatically when the app opens."

use crate::secrets;
use std::fs;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};

const PREFERRED_PORT: u16 = 17834;

pub struct SidecarState {
  pub base: String,
  pub child: Mutex<Option<Child>>,
}

#[tauri::command]
pub fn get_server_base(state: State<'_, SidecarState>) -> String {
  state.base.clone()
}

#[tauri::command]
pub fn is_desktop() -> bool {
  true
}

fn pick_port() -> u16 {
  if TcpListener::bind(("127.0.0.1", PREFERRED_PORT)).is_ok() {
    return PREFERRED_PORT;
  }
  TcpListener::bind(("127.0.0.1", 0))
    .ok()
    .and_then(|l| l.local_addr().ok())
    .map(|a| a.port())
    .unwrap_or(PREFERRED_PORT)
}

fn runtime_dir(app: &AppHandle) -> Result<PathBuf, String> {
  let resource = app
    .path()
    .resource_dir()
    .map_err(|e| format!("resource_dir: {e}"))?;
  // Windows NSIS puts resources under `_up_`; never fall back to the
  // compile-time project tree in release or Skip/setup fixes never ship.
  let mut candidates = vec![
    resource.join("desktop-runtime"),
    resource.join("_up_").join("desktop-runtime"),
    resource.join("../desktop-runtime"),
    resource.join("../_up_/desktop-runtime"),
  ];
  if cfg!(debug_assertions) {
    candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../desktop-runtime"));
  }
  for c in candidates {
    if c.join("server.js").exists() {
      return Ok(c);
    }
  }
  Err(format!(
    "desktop-runtime not found under {}",
    resource.display()
  ))
}

fn node_bin(runtime: &Path) -> PathBuf {
  if cfg!(windows) {
    runtime.join("node.exe")
  } else {
    runtime.join("node")
  }
}

pub fn start_sidecar(app: &AppHandle, data_dir: &Path) -> Result<String, Box<dyn std::error::Error>> {
  secrets::export_to_env();

  let runtime = runtime_dir(app)?;
  let node = node_bin(&runtime);
  if !node.exists() {
    return Err(format!("Bundled Node missing at {}", node.display()).into());
  }
  let server_js = runtime.join("server.js");
  if !server_js.exists() {
    return Err(format!("server.js missing at {}", server_js.display()).into());
  }

  let port = pick_port();
  let base = format!("http://127.0.0.1:{port}");

  let log_path = data_dir.join("sidecar-start.log");
  let _ = fs::write(
    &log_path,
    format!(
      "runtime={}\nnode={}\nserver={}\nbase={}\n",
      runtime.display(),
      node.display(),
      server_js.display(),
      base
    ),
  );

  // Never pipe stderr without a reader — Next.js logs fill the pipe and deadlock.
  let stderr_file = fs::File::create(data_dir.join("sidecar-stderr.log")).ok();
  let stdout_file = fs::File::create(data_dir.join("sidecar-stdout.log")).ok();

  let mut cmd = Command::new(&node);
  cmd
    .arg("server.js")
    .current_dir(&runtime)
    .env("PORT", port.to_string())
    .env("HOSTNAME", "127.0.0.1")
    .env("WAR_ROOM_DESKTOP", "1")
    .env("WAR_ROOM_DATA_DIR", data_dir.display().to_string())
    .stdin(Stdio::null());

  if let Some(f) = stdout_file {
    cmd.stdout(Stdio::from(f));
  } else {
    cmd.stdout(Stdio::null());
  }
  if let Some(f) = stderr_file {
    cmd.stderr(Stdio::from(f));
  } else {
    cmd.stderr(Stdio::null());
  }

  // GUI host + console node.exe needs CREATE_NO_WINDOW on Windows.
  #[cfg(windows)]
  {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
  }

  secrets::export_to_env();
  for (k, v) in [
    ("ALPACA_API_KEY", std::env::var("ALPACA_API_KEY").ok()),
    ("ALPACA_API_SECRET", std::env::var("ALPACA_API_SECRET").ok()),
    ("FINNHUB_API_KEY", std::env::var("FINNHUB_API_KEY").ok()),
    ("REDDIT_CLIENT_ID", std::env::var("REDDIT_CLIENT_ID").ok()),
    ("REDDIT_CLIENT_SECRET", std::env::var("REDDIT_CLIENT_SECRET").ok()),
    ("REDDIT_USER_AGENT", std::env::var("REDDIT_USER_AGENT").ok()),
    ("REDDIT_SUBREDDITS", std::env::var("REDDIT_SUBREDDITS").ok()),
  ] {
    if let Some(val) = v {
      cmd.env(k, val);
    }
  }

  let mut child = cmd.spawn().map_err(|e| {
    let msg = format!("spawn sidecar: {e}");
    let _ = fs::write(&log_path, format!("{msg}\n"));
    msg
  })?;
  if let Err(e) = wait_for_ready(&base, Duration::from_secs(60)) {
    let _ = child.kill();
    let stderr = fs::read_to_string(data_dir.join("sidecar-stderr.log")).unwrap_or_default();
    let msg = format!("{e}\nstderr:\n{stderr}");
    let _ = fs::write(&log_path, &msg);
    return Err(msg.into());
  }

  let _ = fs::write(&log_path, format!("ready {}\n", base));
  app.manage(SidecarState {
    base: base.clone(),
    child: Mutex::new(Some(child)),
  });

  Ok(base)
}

fn wait_for_ready(base: &str, timeout: Duration) -> Result<(), String> {
  let start = Instant::now();
  let client = reqwest::blocking::Client::builder()
    .timeout(Duration::from_secs(2))
    .build()
    .map_err(|e| e.to_string())?;
  let health = format!("{}/api/health", base.trim_end_matches('/'));
  while start.elapsed() < timeout {
    if let Ok(res) = client.get(&health).send() {
      if res.status().is_success() {
        return Ok(());
      }
    }
    if let Ok(res) = client.get(base).send() {
      if res.status().as_u16() < 500 {
        return Ok(());
      }
    }
    thread::sleep(Duration::from_millis(250));
  }
  Err(format!("Sidecar did not become ready at {base}"))
}
