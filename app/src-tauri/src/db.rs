use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};

use crate::normalize::normalize_persian;

pub const TOTAL_GHAZALS: u32 = 495;
const HAFEZ_DB_BYTES: &[u8] = include_bytes!("../assets/hafez.db");
const CONTENT_DB_NAME: &str = "hafez_v1.db";
const CONTENT_DB_TMP: &str = "hafez_v1.db.tmp";
const USER_DB_NAME: &str = "user_data.db";
const PERSIAN_ALPHABET: &str = "ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Verse {
    pub verse_number: u32,
    pub hemistich_1: String,
    pub hemistich_2: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GhazalSummary {
    pub id: u32,
    pub title: String,
    pub rhyme: Option<String>,
    pub metre: Option<String>,
    pub is_bookmarked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GhazalDetail {
    pub id: u32,
    pub title: String,
    pub metre: Option<String>,
    pub rhyme: Option<String>,
    pub tafsir_summary: Option<String>,
    pub inspiring_verse: Option<String>,
    pub inspiring_explanation: Option<String>,
    pub practical_guide: Option<String>,
    pub emotional_message: Option<String>,
    pub spiritual_message: Option<String>,
    pub final_result: Option<String>,
    pub verses: Vec<Verse>,
    pub is_bookmarked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct HistoryEntry {
    pub id: i64,
    pub ghazal_id: u32,
    pub title: String,
    pub rhyme: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct UserPreferences {
    pub theme: String,
    pub font_scale: f32,
}

impl Default for UserPreferences {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            font_scale: 1.0,
        }
    }
}

pub struct DbState {
    pub content: Connection,
    pub user: Connection,
}

fn now_unix_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

fn persian_rank(letter: &str) -> usize {
    let normalized = normalize_persian(letter);
    let ch = normalized.chars().next();
    match ch {
        Some(c) => PERSIAN_ALPHABET
            .chars()
            .position(|p| p == c)
            .unwrap_or(usize::MAX),
        None => usize::MAX,
    }
}

pub fn parse_ghazal_id_query(q: &str) -> Option<u32> {
    let trimmed = q.trim();
    if trimmed.is_empty() {
        return None;
    }
    let mut ascii = String::with_capacity(trimmed.len());
    for c in trimmed.chars() {
        match c {
            '0'..='9' => ascii.push(c),
            '۰'..='۹' => ascii.push(char::from_u32(('0' as u32) + (c as u32 - '۰' as u32))?),
            '٠'..='٩' => ascii.push(char::from_u32(('0' as u32) + (c as u32 - '٠' as u32))?),
            _ => return None,
        }
    }
    let id = ascii.parse::<u32>().ok()?;
    if (1..=TOTAL_GHAZALS).contains(&id) {
        Some(id)
    } else {
        None
    }
}

pub fn build_safe_fts_query(q: &str) -> Option<String> {
    let normalized = normalize_persian(q);
    let mut tokens = Vec::new();
    for raw in normalized.split_whitespace() {
        let cleaned: String = raw.chars().filter(|c| c.is_alphanumeric()).collect();
        if cleaned.is_empty() {
            continue;
        }
        let upper = cleaned.to_ascii_uppercase();
        if matches!(upper.as_str(), "AND" | "OR" | "NOT" | "NEAR") {
            continue;
        }
        tokens.push(format!("\"{cleaned}\"*"));
    }
    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" "))
    }
}

fn random_ghazal_id() -> Result<u32, String> {
    // Rejection sampling for uniform distribution across 1..=TOTAL_GHAZALS
    let range = TOTAL_GHAZALS;
    let limit = u32::MAX - (u32::MAX % range);
    let mut buf = [0u8; 4];
    loop {
        getrandom::getrandom(&mut buf).map_err(|e| format!("RNG error: {e}"))?;
        let val = u32::from_le_bytes(buf);
        if val < limit {
            return Ok((val % range) + 1);
        }
    }
}

fn final_rhyme_char(rhyme: Option<&str>) -> Option<String> {
    let trimmed = rhyme?.trim();
    let ch = trimmed.chars().next_back()?;
    Some(ch.to_string())
}

impl DbState {
    pub fn open_in_dir(dir: &Path) -> Result<Self, String> {
        std::fs::create_dir_all(dir)
            .map_err(|e| format!("failed creating app data dir {}: {e}", dir.display()))?;

        let content_path = dir.join(CONTENT_DB_NAME);
        let expected_len = HAFEZ_DB_BYTES.len() as u64;
        let needs_extract = match std::fs::metadata(&content_path) {
            Ok(meta) => meta.len() != expected_len,
            Err(_) => true,
        };

        if needs_extract {
            let tmp_path = dir.join(CONTENT_DB_TMP);
            std::fs::write(&tmp_path, HAFEZ_DB_BYTES)
                .map_err(|e| format!("failed writing temp db {}: {e}", tmp_path.display()))?;
            if content_path.exists() {
                let _ = std::fs::remove_file(&content_path);
            }
            std::fs::rename(&tmp_path, &content_path)
                .map_err(|e| format!("failed moving db into {}: {e}", content_path.display()))?;
        }

        let content = Connection::open_with_flags(&content_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| format!("failed opening content db read-only: {e}"))?;

        let user_path = dir.join(USER_DB_NAME);
        let user = Connection::open(&user_path)
            .map_err(|e| format!("failed opening user db {}: {e}", user_path.display()))?;

        user.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS bookmarks (
                 ghazal_id INTEGER PRIMARY KEY,
                 created_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS fal_history (
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 ghazal_id INTEGER NOT NULL,
                 created_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS preferences (
                 key TEXT PRIMARY KEY,
                 value TEXT NOT NULL
             );",
        )
        .map_err(|e| format!("failed initializing user db schema: {e}"))?;

        Ok(Self { content, user })
    }

    fn bookmarked_ids(&self) -> Result<HashSet<u32>, String> {
        let mut stmt = self
            .user
            .prepare("SELECT ghazal_id FROM bookmarks")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| row.get::<_, u32>(0))
            .map_err(|e| e.to_string())?;
        let mut set = HashSet::new();
        for item in rows {
            set.insert(item.map_err(|e| e.to_string())?);
        }
        Ok(set)
    }

    fn is_bookmarked(&self, ghazal_id: u32) -> Result<bool, String> {
        let count: i64 = self
            .user
            .query_row(
                "SELECT COUNT(*) FROM bookmarks WHERE ghazal_id = ?1",
                params![ghazal_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        Ok(count > 0)
    }

    fn get_summary(&self, id: u32, bookmarks: &HashSet<u32>) -> Result<GhazalSummary, String> {
        self.content
            .query_row(
                "SELECT id, title, rhyme, metre FROM ghazals WHERE id = ?1",
                params![id],
                |row| {
                    let gid: u32 = row.get(0)?;
                    Ok(GhazalSummary {
                        id: gid,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        metre: row.get(3)?,
                        is_bookmarked: bookmarks.contains(&gid),
                    })
                },
            )
            .map_err(|e| format!("ghazal {id} not found: {e}"))
    }

    pub fn get_ghazal(&self, id: u32) -> Result<GhazalDetail, String> {
        let is_bookmarked = self.is_bookmarked(id)?;
        let mut detail = self
            .content
            .query_row(
                "SELECT id, title, metre, rhyme, tafsir_summary, inspiring_verse,
                        inspiring_explanation, practical_guide, emotional_message,
                        spiritual_message, final_result
                 FROM ghazals WHERE id = ?1",
                params![id],
                |row| {
                    Ok(GhazalDetail {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        metre: row.get(2)?,
                        rhyme: row.get(3)?,
                        tafsir_summary: row.get(4)?,
                        inspiring_verse: row.get(5)?,
                        inspiring_explanation: row.get(6)?,
                        practical_guide: row.get(7)?,
                        emotional_message: row.get(8)?,
                        spiritual_message: row.get(9)?,
                        final_result: row.get(10)?,
                        verses: Vec::new(),
                        is_bookmarked,
                    })
                },
            )
            .map_err(|e| format!("ghazal {id} not found: {e}"))?;

        let mut stmt = self
            .content
            .prepare(
                "SELECT verse_number, hemistich_1, hemistich_2
                 FROM verses WHERE ghazal_id = ?1 ORDER BY verse_number ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![id], |row| {
                Ok(Verse {
                    verse_number: row.get(0)?,
                    hemistich_1: row.get(1)?,
                    hemistich_2: row.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;
        for v in rows {
            detail.verses.push(v.map_err(|e| e.to_string())?);
        }
        Ok(detail)
    }

    pub fn get_random_fal(&self, record_history: bool) -> Result<GhazalDetail, String> {
        let id = random_ghazal_id()?;
        if record_history {
            self.user
                .execute(
                    "INSERT INTO fal_history (ghazal_id, created_at) VALUES (?1, ?2)",
                    params![id, now_unix_secs()],
                )
                .map_err(|e| e.to_string())?;
        }
        self.get_ghazal(id)
    }

    pub fn get_daily_ghazal(&self, day_seed: u32) -> Result<GhazalSummary, String> {
        let id = (day_seed % TOTAL_GHAZALS) + 1;
        let bookmarks = self.bookmarked_ids()?;
        self.get_summary(id, &bookmarks)
    }

    pub fn search_ghazals(
        &self,
        query: &str,
        rhyme_letter: Option<&str>,
        only_bookmarked: bool,
        limit: u32,
        offset: u32,
    ) -> Result<Vec<GhazalSummary>, String> {
        let bookmarks = self.bookmarked_ids()?;
        if only_bookmarked && bookmarks.is_empty() {
            return Ok(Vec::new());
        }

        let rhyme_filter = rhyme_letter
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.chars().next_back().unwrap().to_string());

        let exact_id = parse_ghazal_id_query(query);
        let fts_query = build_safe_fts_query(query);
        let effective_limit = limit.clamp(1, 500) as usize;
        let effective_offset = offset as usize;

        let mut all_matches: Vec<GhazalSummary> = Vec::new();
        let mut seen: HashSet<u32> = HashSet::new();

        // 1. Prioritize exact numeric ID match if query parses as 1..=495
        if let Some(id) = exact_id {
            if let Ok(summary) = self.get_summary(id, &bookmarks) {
                let passes_rhyme = match &rhyme_filter {
                    Some(rf) => final_rhyme_char(summary.rhyme.as_deref()).as_deref() == Some(rf.as_str()),
                    None => true,
                };
                let passes_bm = !only_bookmarked || summary.is_bookmarked;
                if passes_rhyme && passes_bm {
                    seen.insert(id);
                    all_matches.push(summary);
                }
            }
        }

        // 2. Query content DB (FTS5 if query has search tokens, else browse ordered by ID)
        if let Some(fts) = fts_query {
            let mut stmt = self
                .content
                .prepare(
                    "SELECT g.id, g.title, g.rhyme, g.metre
                     FROM ghazals_fts f
                     JOIN ghazals g ON g.id = f.rowid
                     WHERE ghazals_fts MATCH ?1
                     ORDER BY bm25(ghazals_fts), g.id ASC",
                )
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map(params![fts], |row| {
                    let gid: u32 = row.get(0)?;
                    Ok(GhazalSummary {
                        id: gid,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        metre: row.get(3)?,
                        is_bookmarked: bookmarks.contains(&gid),
                    })
                })
                .map_err(|e| e.to_string())?;
            for item in rows {
                let s = item.map_err(|e| e.to_string())?;
                if seen.contains(&s.id) {
                    continue;
                }
                if let Some(rf) = &rhyme_filter {
                    if final_rhyme_char(s.rhyme.as_deref()).as_deref() != Some(rf.as_str()) {
                        continue;
                    }
                }
                if only_bookmarked && !s.is_bookmarked {
                    continue;
                }
                seen.insert(s.id);
                all_matches.push(s);
            }
        } else if exact_id.is_none() && query.trim().is_empty() {
            let mut stmt = self
                .content
                .prepare("SELECT id, title, rhyme, metre FROM ghazals ORDER BY id ASC")
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |row| {
                    let gid: u32 = row.get(0)?;
                    Ok(GhazalSummary {
                        id: gid,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        metre: row.get(3)?,
                        is_bookmarked: bookmarks.contains(&gid),
                    })
                })
                .map_err(|e| e.to_string())?;
            for item in rows {
                let s = item.map_err(|e| e.to_string())?;
                if let Some(rf) = &rhyme_filter {
                    if final_rhyme_char(s.rhyme.as_deref()).as_deref() != Some(rf.as_str()) {
                        continue;
                    }
                }
                if only_bookmarked && !s.is_bookmarked {
                    continue;
                }
                all_matches.push(s);
            }
        }

        Ok(all_matches
            .into_iter()
            .skip(effective_offset)
            .take(effective_limit)
            .collect())
    }

    pub fn list_rhyme_letters(&self) -> Result<Vec<String>, String> {
        let mut stmt = self
            .content
            .prepare(
                "SELECT DISTINCT substr(trim(rhyme), -1, 1) AS ch
                 FROM ghazals
                 WHERE rhyme IS NOT NULL AND trim(rhyme) != ''",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let mut letters = Vec::new();
        for item in rows {
            letters.push(item.map_err(|e| e.to_string())?);
        }
        letters.sort_by_key(|l| (persian_rank(l), l.clone()));
        Ok(letters)
    }

    pub fn toggle_bookmark(&self, ghazal_id: u32) -> Result<bool, String> {
        if !(1..=TOTAL_GHAZALS).contains(&ghazal_id) {
            return Err(format!("invalid ghazal id: {ghazal_id}"));
        }
        if self.is_bookmarked(ghazal_id)? {
            self.user
                .execute(
                    "DELETE FROM bookmarks WHERE ghazal_id = ?1",
                    params![ghazal_id],
                )
                .map_err(|e| e.to_string())?;
            Ok(false)
        } else {
            self.user
                .execute(
                    "INSERT INTO bookmarks (ghazal_id, created_at) VALUES (?1, ?2)",
                    params![ghazal_id, now_unix_secs()],
                )
                .map_err(|e| e.to_string())?;
            Ok(true)
        }
    }

    pub fn get_history(&self, limit: u32) -> Result<Vec<HistoryEntry>, String> {
        let effective_limit = limit.clamp(1, 500) as i64;
        let mut stmt = self
            .user
            .prepare(
                "SELECT id, ghazal_id, created_at
                 FROM fal_history
                 ORDER BY id DESC
                 LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let raw_entries: Vec<(i64, u32, i64)> = stmt
            .query_map(params![effective_limit], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        if raw_entries.is_empty() {
            return Ok(Vec::new());
        }

        let mut meta_cache: HashMap<u32, (String, Option<String>)> = HashMap::new();
        let mut out = Vec::with_capacity(raw_entries.len());
        for (id, ghazal_id, created_at) in raw_entries {
            let (title, rhyme) = if let Some(cached) = meta_cache.get(&ghazal_id) {
                cached.clone()
            } else {
                let row: (String, Option<String>) = self
                    .content
                    .query_row(
                        "SELECT title, rhyme FROM ghazals WHERE id = ?1",
                        params![ghazal_id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .map_err(|e| e.to_string())?;
                meta_cache.insert(ghazal_id, row.clone());
                row
            };
            out.push(HistoryEntry {
                id,
                ghazal_id,
                title,
                rhyme,
                created_at,
            });
        }
        Ok(out)
    }

    pub fn clear_history(&self) -> Result<(), String> {
        self.user
            .execute("DELETE FROM fal_history", [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_preferences(&self) -> Result<UserPreferences, String> {
        let mut prefs = UserPreferences::default();
        let mut stmt = self
            .user
            .prepare("SELECT key, value FROM preferences")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        for item in rows {
            let (key, value) = item.map_err(|e| e.to_string())?;
            match key.as_str() {
                "theme" if value == "dark" || value == "light" => prefs.theme = value,
                "font_scale" => {
                    if let Ok(scale) = value.parse::<f32>() {
                        prefs.font_scale = scale.clamp(0.85, 1.45);
                    }
                }
                _ => {}
            }
        }
        Ok(prefs)
    }

    pub fn set_preferences(&self, prefs: &UserPreferences) -> Result<(), String> {
        let theme = if prefs.theme == "light" { "light" } else { "dark" };
        let scale = prefs.font_scale.clamp(0.85, 1.45);
        self.user
            .execute(
                "INSERT INTO preferences (key, value) VALUES ('theme', ?1)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![theme],
            )
            .map_err(|e| e.to_string())?;
        self.user
            .execute(
                "INSERT INTO preferences (key, value) VALUES ('font_scale', ?1)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![format!("{scale:.2}")],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_test_dir(name: &str) -> PathBuf {
        let mut buf = [0u8; 4];
        getrandom::getrandom(&mut buf).unwrap();
        let rand = u32::from_le_bytes(buf);
        std::env::temp_dir().join(format!("hafez_fal_test_{name}_{rand}"))
    }

    #[test]
    fn extract_and_read_only_content_db() {
        let dir = temp_test_dir("readonly");
        let db = DbState::open_in_dir(&dir).expect("open_in_dir should succeed");

        let count: u32 = db
            .content
            .query_row("SELECT COUNT(*) FROM ghazals", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 495);

        let write_attempt = db
            .content
            .execute("UPDATE ghazals SET title = 'x' WHERE id = 1", []);
        assert!(write_attempt.is_err(), "content DB must be strictly read-only");

        let g147 = db.get_ghazal(147).unwrap();
        assert_eq!(g147.id, 147);
        assert!(!g147.verses.is_empty());
        assert!(g147.tafsir_summary.is_some());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn fts5_search_zwnj_and_sanitization() {
        let dir = temp_test_dir("fts");
        let db = DbState::open_in_dir(&dir).unwrap();

        let with_zwnj = db.search_ghazals("می‌آورد", None, false, 50, 0).unwrap();
        let without_zwnj = db.search_ghazals("می اورد", None, false, 50, 0).unwrap();
        assert!(!with_zwnj.is_empty());
        assert_eq!(with_zwnj.len(), without_zwnj.len());
        assert!(with_zwnj.iter().any(|g| g.id == 147));

        let mahak = db.search_ghazals("سنگ محک", None, false, 20, 0).unwrap();
        assert!(mahak.iter().any(|g| g.id == 301));

        // Hostile FTS5 syntax must never fail
        let hostile = db
            .search_ghazals("\"\"\"((AND OR NOT NEAR * -", None, false, 20, 0)
            .unwrap();
        assert!(hostile.is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn numeric_persian_id_lookup_and_daily_and_rhymes() {
        let dir = temp_test_dir("lookup");
        let db = DbState::open_in_dir(&dir).unwrap();

        let res = db.search_ghazals("۱۴۷", None, false, 10, 0).unwrap();
        assert!(!res.is_empty());
        assert_eq!(res[0].id, 147);

        let d1 = db.get_daily_ghazal(20261220).unwrap();
        let d2 = db.get_daily_ghazal(20261220).unwrap();
        assert_eq!(d1, d2);

        let rhymes = db.list_rhyme_letters().unwrap();
        assert_eq!(rhymes.len(), 23);
        assert_eq!(rhymes.first().map(String::as_str), Some("ا"));
        assert_eq!(rhymes.last().map(String::as_str), Some("ی"));

        let filtered = db.search_ghazals("", Some("د"), false, 500, 0).unwrap();
        assert_eq!(filtered.len(), 145);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn bookmarks_history_and_preferences_crud() {
        let dir = temp_test_dir("crud");
        let db = DbState::open_in_dir(&dir).unwrap();

        // Bookmarks
        assert!(!db.get_ghazal(1).unwrap().is_bookmarked);
        assert!(db.toggle_bookmark(1).unwrap());
        assert!(db.get_ghazal(1).unwrap().is_bookmarked);
        let bms = db.search_ghazals("", None, true, 50, 0).unwrap();
        assert_eq!(bms.len(), 1);
        assert_eq!(bms[0].id, 1);
        assert!(!db.toggle_bookmark(1).unwrap());
        assert!(db.search_ghazals("", None, true, 50, 0).unwrap().is_empty());

        // History
        let _ = db.get_random_fal(true).unwrap();
        let _ = db.get_random_fal(true).unwrap();
        let _ = db.get_random_fal(false).unwrap();
        let hist = db.get_history(10).unwrap();
        assert_eq!(hist.len(), 2);
        db.clear_history().unwrap();
        assert!(db.get_history(10).unwrap().is_empty());

        // Preferences
        let defaults = db.get_preferences().unwrap();
        assert_eq!(defaults.theme, "dark");
        assert!((defaults.font_scale - 1.0).abs() < 0.01);
        db.set_preferences(&UserPreferences {
            theme: "light".to_string(),
            font_scale: 1.25,
        })
        .unwrap();
        let updated = db.get_preferences().unwrap();
        assert_eq!(updated.theme, "light");
        assert!((updated.font_scale - 1.25).abs() < 0.01);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
