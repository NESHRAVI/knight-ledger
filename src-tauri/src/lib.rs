/**
 * Knight Ledger desktop host: starts the bundled Next sidecar, keychain secrets,
 * app-data JSON files, and navigates the webview to the local server.
 * User: fully self-contained install; no npm/VS Code/dev server required.
 */
mod data;
mod secrets;
mod server;

use tauri::{Manager, Emitter};
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_window_state::Builder::default().build())
    .plugin(tauri_plugin_autostart::init(
      MacosLauncher::LaunchAgent,
      Some(vec!["--autostart"]),
    ))
    .invoke_handler(tauri::generate_handler![
      secrets::get_secret,
      secrets::set_secret,
      secrets::delete_secret,
      secrets::list_secret_keys,
      data::read_json_file,
      data::write_json_file,
      data::data_dir_path,
      data::get_launch_at_startup,
      data::set_launch_at_startup,
      server::get_server_base,
      server::is_desktop,
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      let handle = app.handle().clone();
      let data_dir = data::ensure_data_dir(&handle)?;
      log::info!("Knight Ledger data dir: {}", data_dir.display());
      let _ = secrets::mirror_to_data_dir(&handle);

      // In `tauri dev`, Next is already on :3000 via beforeDevCommand.
      #[cfg(debug_assertions)]
      {
        let base = "http://127.0.0.1:3000".to_string();
        handle.manage(server::SidecarState {
          base: base.clone(),
          child: std::sync::Mutex::new(None),
        });
        if let Some(win) = handle.get_webview_window("main") {
          let _ = win.navigate(base.parse().unwrap());
        }
        let _ = handle.emit("war-room://ready", &base);
        return Ok(());
      }

      #[cfg(not(debug_assertions))]
      {
        let base = server::start_sidecar(&handle, &data_dir)?;
        if let Some(win) = handle.get_webview_window("main") {
          let url = format!("{}/", base.trim_end_matches('/'));
          win.navigate(url.parse().unwrap())?;
        }
        let _ = handle.emit("war-room://ready", &base);
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building Knight Ledger");
}
