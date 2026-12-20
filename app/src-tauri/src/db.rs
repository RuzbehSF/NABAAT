use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};

use crate::normalize::normalize_persian;

pub const TOTAL_GHAZALS: u32 = 495;
const FAL_COOLDOWN_WINDOW: u32 = 30;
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
    pub is_bookmarked: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matched_verse: Option<Verse>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GhazalDetail {
    pub id: u32,
    pub title: String,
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

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FalEntropy {
    pub interaction_mode: Option<String>,
    pub duration_ms: Option<u64>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub riffle_ticks: Option<u32>,
    pub client_ts_ns: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GhazalSpreadPreview {
    pub id: u32,
    pub title: String,
    pub verses: Vec<Verse>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FalSpread {
    pub right: GhazalSpreadPreview,
    pub left: GhazalSpreadPreview,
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

fn splitmix64(mut x: u64) -> u64 {
    x = x.wrapping_add(0x9E37_79B9_7F4A_7C15);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    x ^ (x >> 31)
}

fn entropy_seed(entropy: Option<&FalEntropy>) -> u64 {
    let now_nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let mut state = splitmix64(now_nanos as u64);
    state = splitmix64(state ^ ((now_nanos >> 64) as u64));
    if let Some(e) = entropy {
        if let Some(mode) = &e.interaction_mode {
            for chunk in mode.as_bytes().chunks(8) {
                let mut word = [0u8; 8];
                word[..chunk.len()].copy_from_slice(chunk);
                state = splitmix64(state ^ u64::from_le_bytes(word));
            }
        }
        state = splitmix64(state ^ e.duration_ms.unwrap_or(0));
        state = splitmix64(state ^ e.x.unwrap_or(0.0).to_bits());
        state = splitmix64(state ^ e.y.unwrap_or(0.0).to_bits());
        state = splitmix64(state ^ (e.riffle_ticks.unwrap_or(0) as u64));
        state = splitmix64(state ^ e.client_ts_ns.unwrap_or(0));
    }
    state
}

fn random_pool_index(pool_len: usize, entropy: Option<&FalEntropy>) -> Result<usize, String> {
    if pool_len <= 1 {
        return Ok(0);
    }
    let range = pool_len as u64;
    let limit = u64::MAX - (u64::MAX % range);
    let user_mix = entropy_seed(entropy);
    let mut buf = [0u8; 8];
    let mut attempt = 0u64;
    loop {
        // Always read fresh OS CSPRNG bytes and re-mix on every retry
        getrandom::getrandom(&mut buf).map_err(|e| format!("RNG error: {e}"))?;
        let os_rand = u64::from_le_bytes(buf);
        let mixed = os_rand ^ splitmix64(user_mix ^ attempt);
        if mixed < limit {
            return Ok((mixed % range) as usize);
        }
        attempt = attempt.wrapping_add(1);
    }
}

pub fn next_spread_id(id: u32) -> u32 {
    if id >= TOTAL_GHAZALS {
        1
    } else {
        id + 1
    }
}

fn find_matching_verse(conn: &Connection, ghazal_id: u32, tokens: &[String]) -> Option<Verse> {
    if tokens.is_empty() {
        return None;
    }
    let mut stmt = conn
        .prepare(
            "SELECT verse_number, hemistich_1, hemistich_2
             FROM verses WHERE ghazal_id = ?1 ORDER BY verse_number ASC",
        )
        .ok()?;
    let rows = stmt
        .query_map(params![ghazal_id], |row| {
            Ok(Verse {
                verse_number: row.get(0)?,
                hemistich_1: row.get(1)?,
                hemistich_2: row.get(2)?,
            })
        })
        .ok()?;

    let mut partial: Option<Verse> = None;
    for item in rows {
        let Ok(v) = item else { continue };
        let hay = normalize_persian(&format!("{} {}", v.hemistich_1, v.hemistich_2));
        if tokens.iter().all(|tok| hay.contains(tok.as_str())) {
            return Some(v);
        }
        if partial.is_none() && tokens.iter().any(|tok| hay.contains(tok.as_str())) {
            partial = Some(v);
        }
    }
    partial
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
                "SELECT id, title, rhyme FROM ghazals WHERE id = ?1",
                params![id],
                |row| {
                    let gid: u32 = row.get(0)?;
                    Ok(GhazalSummary {
                        id: gid,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        is_bookmarked: bookmarks.contains(&gid),
                        matched_verse: None,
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
                "SELECT id, title, rhyme, tafsir_summary, inspiring_verse,
                        inspiring_explanation, practical_guide, emotional_message,
                        spiritual_message, final_result
                 FROM ghazals WHERE id = ?1",
                params![id],
                |row| {
                    Ok(GhazalDetail {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        tafsir_summary: row.get(3)?,
                        inspiring_verse: row.get(4)?,
                        inspiring_explanation: row.get(5)?,
                        practical_guide: row.get(6)?,
                        emotional_message: row.get(7)?,
                        spiritual_message: row.get(8)?,
                        final_result: row.get(9)?,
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

    fn recent_fal_ids(&self, limit: u32) -> HashSet<u32> {
        let mut set = HashSet::new();
        let Ok(mut stmt) = self
            .user
            .prepare("SELECT ghazal_id FROM fal_history ORDER BY id DESC LIMIT ?1")
        else {
            return set;
        };
        let Ok(rows) = stmt.query_map(params![limit], |row| row.get::<_, u32>(0)) else {
            return set;
        };
        for id in rows.flatten() {
            set.insert(id);
        }
        set
    }

    fn eligible_fal_pool(&self) -> Vec<u32> {
        let recent = self.recent_fal_ids(FAL_COOLDOWN_WINDOW);
        let pool: Vec<u32> = (1..=TOTAL_GHAZALS)
            .filter(|id| !recent.contains(id))
            .collect();
        if pool.is_empty() {
            (1..=TOTAL_GHAZALS).collect()
        } else {
            pool
        }
    }

    fn get_spread_preview(&self, id: u32) -> Result<GhazalSpreadPreview, String> {
        let mut preview = self
            .content
            .query_row(
                "SELECT id, title FROM ghazals WHERE id = ?1",
                params![id],
                |row| {
                    Ok(GhazalSpreadPreview {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        verses: Vec::new(),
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
            preview.verses.push(v.map_err(|e| e.to_string())?);
        }
        Ok(preview)
    }

    pub fn open_fal_spread(&self, entropy: Option<&FalEntropy>) -> Result<FalSpread, String> {
        let pool = self.eligible_fal_pool();
        let idx = random_pool_index(pool.len(), entropy)?;
        let right_id = pool[idx];
        let left_id = next_spread_id(right_id);
        let right = self.get_spread_preview(right_id)?;
        let left = self.get_spread_preview(left_id)?;
        Ok(FalSpread { right, left })
    }

    pub fn commit_fal_choice(&self, chosen_id: u32) -> Result<GhazalDetail, String> {
        if !(1..=TOTAL_GHAZALS).contains(&chosen_id) {
            return Err(format!("invalid ghazal id: {chosen_id}"));
        }
        self.user
            .execute(
                "INSERT INTO fal_history (ghazal_id, created_at) VALUES (?1, ?2)",
                params![chosen_id, now_unix_secs()],
            )
            .map_err(|e| e.to_string())?;
        self.get_ghazal(chosen_id)
    }

    pub fn get_random_fal(
        &self,
        record_history: bool,
        entropy: Option<&FalEntropy>,
    ) -> Result<GhazalDetail, String> {
        let pool = self.eligible_fal_pool();
        let idx = random_pool_index(pool.len(), entropy)?;
        let id = pool[idx];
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
        if let Some(ref fts) = fts_query {
            let mut stmt = self
                .content
                .prepare(
                    "SELECT g.id, g.title, g.rhyme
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
                        is_bookmarked: bookmarks.contains(&gid),
                        matched_verse: None,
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
                .prepare("SELECT id, title, rhyme FROM ghazals ORDER BY id ASC")
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |row| {
                    let gid: u32 = row.get(0)?;
                    Ok(GhazalSummary {
                        id: gid,
                        title: row.get(1)?,
                        rhyme: row.get(2)?,
                        is_bookmarked: bookmarks.contains(&gid),
                        matched_verse: None,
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

        let mut page: Vec<GhazalSummary> = all_matches
            .into_iter()
            .skip(effective_offset)
            .take(effective_limit)
            .collect();

        if fts_query.is_some() {
            let norm_q = normalize_persian(query);
            let tokens: Vec<String> = norm_q
                .split_whitespace()
                .map(|raw| raw.chars().filter(|c| c.is_alphanumeric()).collect::<String>())
                .filter(|s| !s.is_empty())
                .filter(|s| !matches!(s.to_ascii_uppercase().as_str(), "AND" | "OR" | "NOT" | "NEAR"))
                .collect();
            if !tokens.is_empty() {
                for item in &mut page {
                    if exact_id == Some(item.id) {
                        continue;
                    }
                    item.matched_verse = find_matching_verse(&self.content, item.id, &tokens);
                }
            }
        }

        Ok(page)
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
        let _ = db.get_random_fal(true, None).unwrap();
        let _ = db.get_random_fal(true, None).unwrap();
        let _ = db.get_random_fal(false, None).unwrap();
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

    #[test]
    fn cooldown_30_prevents_repeats_across_30_commits() {
        let dir = temp_test_dir("cooldown30");
        let db = DbState::open_in_dir(&dir).unwrap();

        let mut seen = HashSet::new();
        for _ in 0..30 {
            let spread = db.open_fal_spread(None).unwrap();
            let detail = db.commit_fal_choice(spread.right.id).unwrap();
            assert!(
                seen.insert(detail.id),
                "ghazal {} repeated inside cooldown window of 30",
                detail.id
            );
        }

        assert_eq!(seen.len(), 30);
        assert_eq!(db.get_history(50).unwrap().len(), 30);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn open_fal_spread_parity_wrap_and_no_history() {
        let dir = temp_test_dir("spread");
        let db = DbState::open_in_dir(&dir).unwrap();

        for _ in 0..40 {
            let spread = db.open_fal_spread(None).unwrap();
            assert_eq!(spread.left.id, (spread.right.id % TOTAL_GHAZALS) + 1);
            assert!(!spread.right.verses.is_empty());
            assert!(!spread.left.verses.is_empty());
        }
        assert!(
            db.get_history(10).unwrap().is_empty(),
            "open_fal_spread must not record history before choice commit"
        );

        assert_eq!(next_spread_id(495), 1);
        let p495 = db.get_spread_preview(495).unwrap();
        let p1 = db.get_spread_preview(1).unwrap();
        assert_eq!(p495.id, 495);
        assert_eq!(p1.id, 1);
        assert!(!p495.verses.is_empty());
        assert!(!p1.verses.is_empty());

        let committed = db.commit_fal_choice(495).unwrap();
        assert_eq!(committed.id, 495);
        assert_eq!(db.get_history(10).unwrap().len(), 1);
        assert!(db.commit_fal_choice(0).is_err());
        assert!(db.commit_fal_choice(496).is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn entropy_mixing_handles_extreme_and_missing_values() {
        let dir = temp_test_dir("entropy");
        let db = DbState::open_in_dir(&dir).unwrap();

        let cases = vec![
            None,
            Some(FalEntropy::default()),
            Some(FalEntropy {
                interaction_mode: Some(String::new()),
                duration_ms: Some(0),
                x: Some(f64::NAN),
                y: Some(f64::INFINITY),
                riffle_ticks: Some(0),
                client_ts_ns: Some(0),
            }),
            Some(FalEntropy {
                interaction_mode: Some("riffle_long_mode_identifier_1234567890".repeat(3)),
                duration_ms: Some(u64::MAX),
                x: Some(f64::NEG_INFINITY),
                y: Some(f64::NAN),
                riffle_ticks: Some(u32::MAX),
                client_ts_ns: Some(u64::MAX),
            }),
        ];

        for ent in &cases {
            let spread = db.open_fal_spread(ent.as_ref()).unwrap();
            assert!((1..=TOTAL_GHAZALS).contains(&spread.right.id));
            assert!((1..=TOTAL_GHAZALS).contains(&spread.left.id));
            let random = db.get_random_fal(false, ent.as_ref()).unwrap();
            assert!((1..=TOTAL_GHAZALS).contains(&random.id));
        }

        let _ = std::fs::remove_dir_all(&dir);
    }
}
