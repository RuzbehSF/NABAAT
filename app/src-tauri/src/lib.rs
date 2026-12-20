mod commands;
mod db;
mod normalize;

use std::sync::Mutex;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_local_data_dir()
                .map_err(|e| format!("failed resolving app_local_data_dir: {e}"))?;
            let state = db::DbState::open_in_dir(&data_dir)?;
            app.manage(Mutex::new(state));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_random_fal,
            commands::open_fal_spread,
            commands::commit_fal_choice,
            commands::get_daily_ghazal,
            commands::get_ghazal,
            commands::search_ghazals,
            commands::list_rhyme_letters,
            commands::toggle_bookmark,
            commands::get_history,
            commands::clear_history,
            commands::get_preferences,
            commands::set_preferences,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
