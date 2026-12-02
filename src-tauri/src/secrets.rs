//! Callers: `lib.rs` invoke_handler + `server::start_sidecar` via `export_to_env`.
//! No prior keychain module. Schemas: named secret strings in OS keychain service `com.warroom.desk`.
//! User: "Save keys in the system keychain."

use keyring::Entry;
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

use crate::data::AppPaths;

const SERVICE: &str = "com.warroom.desk";

const ALLOWED: &[&str] = &[
  "alpacaApiKey",
  "alpacaApiSecret",
  "finnhubApiKey",
  "redditClientId",
  "redditClientSecret",
  "redditUserAgent",
  "redditSubreddits",
  "newsApiKey",
  "yahooCookie",
];

fn assert_allowed(key: &str) -> Result<(), String> {
  if ALLOWED.contains(&key) {
    Ok(())
  } else {
    Err(format!("Unknown secret key: {key}"))
  }
}

fn secrets_file(paths: &AppPaths) -> PathBuf {
  paths.data_dir.join("runtime-secrets.json")
}

fn sync_runtime_file(paths: &AppPaths) -> Result<(), String> {
  let mut map = Map::new();
  for key in ALLOWED {
    if let Ok(entry) = Entry::new(SERVICE, key) {
      if let Ok(v) = entry.get_password() {
        if !v.is_empty() {
          map.insert((*key).to_string(), Value::String(v));
        }
      }
    }
  }
  let path = secrets_file(paths);
  let raw = serde_json::to_string_pretty(&Value::Object(map)).map_err(|e| e.to_string())?;
  let tmp = path.with_extension("tmp");
  fs::write(&tmp, raw.as_bytes()).map_err(|e| e.to_string())?;
  fs::rename(tmp, path).map_err(|e| e.to_string())?;
  Ok(())
}

#[tauri::command]
pub fn get_secret(key: String) -> Result<Option<String>, String> {
  assert_allowed(&key)?;
  let entry = Entry::new(SERVICE, &key).map_err(|e| e.to_string())?;
  match entry.get_password() {
    Ok(v) => Ok(Some(v)),
    Err(keyring::Error::NoEntry) => Ok(None),
    Err(e) => Err(e.to_string()),
  }
}

#[tauri::command]
pub fn set_secret(paths: State<'_, AppPaths>, key: String, value: String) -> Result<(), String> {
  assert_allowed(&key)?;
  let entry = Entry::new(SERVICE, &key).map_err(|e| e.to_string())?;
  if value.is_empty() {
    match entry.delete_credential() {
      Ok(()) => {}
      Err(keyring::Error::NoEntry) => {}
      Err(e) => return Err(e.to_string()),
    }
  } else {
    entry.set_password(&value).map_err(|e| e.to_string())?;
  }
  sync_runtime_file(&paths)?;
  Ok(())
}

#[tauri::command]
pub fn delete_secret(paths: State<'_, AppPaths>, key: String) -> Result<(), String> {
  assert_allowed(&key)?;
  let entry = Entry::new(SERVICE, &key).map_err(|e| e.to_string())?;
  match entry.delete_credential() {
    Ok(()) => {}
    Err(keyring::Error::NoEntry) => {}
    Err(e) => return Err(e.to_string()),
  }
  sync_runtime_file(&paths)?;
  Ok(())
}

#[derive(Serialize)]
pub struct SecretPresence {
  pub key: String,
  pub set: bool,
}

#[tauri::command]
pub fn list_secret_keys() -> Result<Vec<SecretPresence>, String> {
  let mut out = Vec::new();
  for key in ALLOWED {
    let set = match Entry::new(SERVICE, key) {
      Ok(e) => e.get_password().is_ok(),
      Err(_) => false,
    };
    out.push(SecretPresence {
      key: (*key).to_string(),
      set,
    });
  }
  Ok(out)
}

/// Load all secrets into env for the Next sidecar (called before spawn).
pub fn export_to_env() {
  let map = [
    ("alpacaApiKey", "ALPACA_API_KEY"),
    ("alpacaApiSecret", "ALPACA_API_SECRET"),
    ("finnhubApiKey", "FINNHUB_API_KEY"),
    ("redditClientId", "REDDIT_CLIENT_ID"),
    ("redditClientSecret", "REDDIT_CLIENT_SECRET"),
    ("redditUserAgent", "REDDIT_USER_AGENT"),
    ("redditSubreddits", "REDDIT_SUBREDDITS"),
    ("newsApiKey", "NEWS_API_KEY"),
    ("yahooCookie", "YAHOO_COOKIE"),
  ];
  for (k, env) in map {
    if let Ok(entry) = Entry::new(SERVICE, k) {
      if let Ok(v) = entry.get_password() {
        if !v.is_empty() {
          std::env::set_var(env, v);
        }
      }
    }
  }
}

/// Write runtime-secrets.json once at boot so the sidecar can read keys without restart.
pub fn mirror_to_data_dir(app: &AppHandle) -> Result<(), String> {
  let paths = app.state::<AppPaths>();
  sync_runtime_file(&paths)?;
  let _ = json!({});
  Ok(())
}
