use std::sync::Mutex;

use tauri::State;

use crate::db::{DbState, GhazalDetail, GhazalSummary, HistoryEntry, UserPreferences};

#[tauri::command]
pub fn get_random_fal(
    state: State<'_, Mutex<DbState>>,
    record_history: bool,
) -> Result<GhazalDetail, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.get_random_fal(record_history)
}

#[tauri::command]
pub fn get_daily_ghazal(
    state: State<'_, Mutex<DbState>>,
    day_seed: u32,
) -> Result<GhazalSummary, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.get_daily_ghazal(day_seed)
}

#[tauri::command]
pub fn get_ghazal(state: State<'_, Mutex<DbState>>, id: u32) -> Result<GhazalDetail, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.get_ghazal(id)
}

#[tauri::command]
pub fn search_ghazals(
    state: State<'_, Mutex<DbState>>,
    query: String,
    rhyme_letter: Option<String>,
    only_bookmarked: bool,
    limit: u32,
    offset: u32,
) -> Result<Vec<GhazalSummary>, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.search_ghazals(&query, rhyme_letter.as_deref(), only_bookmarked, limit, offset)
}

#[tauri::command]
pub fn list_rhyme_letters(state: State<'_, Mutex<DbState>>) -> Result<Vec<String>, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.list_rhyme_letters()
}

#[tauri::command]
pub fn toggle_bookmark(
    state: State<'_, Mutex<DbState>>,
    ghazal_id: u32,
) -> Result<bool, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.toggle_bookmark(ghazal_id)
}

#[tauri::command]
pub fn get_history(
    state: State<'_, Mutex<DbState>>,
    limit: u32,
) -> Result<Vec<HistoryEntry>, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.get_history(limit)
}

#[tauri::command]
pub fn clear_history(state: State<'_, Mutex<DbState>>) -> Result<(), String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.clear_history()
}

#[tauri::command]
pub fn get_preferences(state: State<'_, Mutex<DbState>>) -> Result<UserPreferences, String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.get_preferences()
}

#[tauri::command]
pub fn set_preferences(
    state: State<'_, Mutex<DbState>>,
    prefs: UserPreferences,
) -> Result<(), String> {
    let db = state.lock().map_err(|_| "database lock poisoned".to_string())?;
    db.set_preferences(&prefs)
}
