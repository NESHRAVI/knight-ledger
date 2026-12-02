//! Callers: `lib.rs` invoke_handler; frontend `src/lib/desktop/persist.ts`.
//! No prior app-data module. Writes JSON under OS app data dir.
//! User: "Store all data (watchlist, war chest, paper trades, settings, cached news) in the app's data folder"

use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_autostart::ManagerExt;

pub struct AppPaths {
  pub data_dir: PathBuf,
}

pub fn ensure_data_dir(app: &AppHandle) -> Result<PathBuf, Box<dyn std::error::Error>> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("app_data_dir: {e}"))?;
  fs::create_dir_all(&dir)?;
  fs::create_dir_all(dir.join("cache"))?;
  app.manage(AppPaths {
    data_dir: dir.clone(),
  });
  Ok(dir)
}

fn safe_name(name: &str) -> Result<&str, String> {
  if name.is_empty()
    || name.contains("..")
    || name.contains('/')
    || name.contains('\\')
    || !name
      .chars()
      .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
  {
    return Err("Invalid file name".into());
  }
  Ok(name)
}

#[tauri::command]
pub fn data_dir_path(paths: State<'_, AppPaths>) -> String {
  paths.data_dir.display().to_string()
}

#[tauri::command]
pub fn read_json_file(paths: State<'_, AppPaths>, name: String) -> Result<Option<Value>, String> {
  let name = safe_name(&name)?;
  let path = paths.data_dir.join(name);
  if !path.exists() {
    return Ok(None);
  }
  let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
  let v: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
  Ok(Some(v))
}

#[tauri::command]
pub fn write_json_file(paths: State<'_, AppPaths>, name: String, value: Value) -> Result<(), String> {
  let name = safe_name(&name)?;
  let path = paths.data_dir.join(name);
  let raw = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
  atomic_write(&path, raw.as_bytes()).map_err(|e| e.to_string())
}

fn atomic_write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
  let tmp = path.with_extension("tmp");
  fs::write(&tmp, bytes)?;
  fs::rename(tmp, path)?;
  Ok(())
}

#[tauri::command]
pub fn get_launch_at_startup(app: AppHandle) -> Result<bool, String> {
  app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_launch_at_startup(app: AppHandle, enabled: bool) -> Result<(), String> {
  let launcher = app.autolaunch();
  if enabled {
    launcher.enable().map_err(|e| e.to_string())
  } else {
    launcher.disable().map_err(|e| e.to_string())
  }
}
