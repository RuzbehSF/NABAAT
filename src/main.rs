use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use clap::Parser;
use futures::stream::{self, StreamExt};
use regex::Regex;
use reqwest::{Client, StatusCode};
use rusqlite::{Connection, params};
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, Semaphore};
use tokio::time::sleep;

mod normalize;

use normalize::normalize_persian;

const BASE_URL: &str = "https://hafez.taktemp.com";
const DEFAULT_START_ID: u32 = 1;
const DEFAULT_END_ID: u32 = 300;
const MAX_CONCURRENCY: usize = 4;
const MAX_RETRIES: u32 = 3;
const DB_PATH: &str = "data/hafez.db";
const JSON_PATH: &str = "data/hafez.json";
const AUDIO_DIR: &str = "data/audio";

#[derive(Parser, Debug)]
#[command(name = "hafez-crawler", about = "Resumable crawler for Divan of Hafez")]
struct Cli {
    /// Fetch, parse, and pretty-print JSON for a single ghazal without modifying data files
    #[arg(long)]
    inspect: Option<u32>,

    /// Crawl the ghazal range and populate SQLite and JSON outputs
    #[arg(long)]
    crawl: bool,

    /// Audit the database for missing verses, empty tafsir fields, or missing audio URLs
    #[arg(long)]
    verify: bool,

    /// Download audio files into data/audio/{id:03}.mp3 with resume support
    #[arg(long)]
    download_audio: bool,

    /// Starting ghazal ID (inclusive)
    #[arg(long, default_value_t = DEFAULT_START_ID)]
    start: u32,

    /// Ending ghazal ID (inclusive)
    #[arg(long, default_value_t = DEFAULT_END_ID)]
    end: u32,

    /// Re-fetch and overwrite existing entries / audio files
    #[arg(long)]
    force: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Verse {
    verse_number: u32,
    hemistich_1: String,
    hemistich_2: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Ghazal {
    id: u32,
    url: String,
    title: String,
    audio_url: String,
    verses: Vec<Verse>,
    tafsir_summary: String,
    inspiring_verse: String,
    inspiring_explanation: String,
    practical_guide: String,
    emotional_message: String,
    spiritual_message: String,
    final_result: String,
    search_text: String,
}

fn ws_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\s+").expect("valid whitespace regex"))
}

fn clean_text(input: &str) -> String {
    ws_regex().replace_all(input.trim(), " ").into_owned()
}

/// Extracts text from an element while turning `<br>` into spaces so adjacent
/// words separated only by line breaks are never concatenated.
fn extract_p_text(el: scraper::ElementRef<'_>) -> String {
    let mut buf = String::new();
    for node in el.descendants() {
        match node.value() {
            scraper::Node::Text(t) => buf.push_str(t),
            scraper::Node::Element(e) if e.name().eq_ignore_ascii_case("br") => {
                buf.push(' ');
            }
            _ => {}
        }
    }
    clean_text(&buf)
}

/// Extracts an inspiring verse fallback when `<blockquote class="gz-quote">` is absent.
/// Supports:
/// - Double-quoted block separated by `<br>` (e.g., ghazals 68, 69)
/// - Full verse quoted with Persian guillemets `«... / ...»` (e.g., ghazals 80..=90)
fn extract_inline_inspiring_verse(p_el: scraper::ElementRef<'_>) -> String {
    let mut buf = String::new();
    for node in p_el.descendants() {
        match node.value() {
            scraper::Node::Text(t) => buf.push_str(t),
            scraper::Node::Element(e) if e.name().eq_ignore_ascii_case("br") => {
                buf.push('\n');
            }
            _ => {}
        }
    }

    if let Some(start) = buf.find('"') {
        let rest = &buf[start + 1..];
        if let Some(end) = rest.find('"') {
            let quoted = rest[..end]
                .split('\n')
                .map(clean_text)
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(" / ");
            if !quoted.is_empty() {
                return quoted;
            }
        }
    }

    let flat = clean_text(&buf.replace('\n', " "));
    let mut search = flat.as_str();
    while let Some(open) = search.find('«') {
        let rest = &search[open + '«'.len_utf8()..];
        if let Some(close) = rest.find('»') {
            let candidate = clean_text(&rest[..close]);
            if candidate.contains('/') {
                return candidate;
            }
            search = &rest[close + '»'.len_utf8()..];
        } else {
            break;
        }
    }

    String::new()
}

fn parse_persian_number(s: &str) -> Option<u32> {
    let ascii: String = s
        .chars()
        .filter_map(|c| match c {
            '0'..='9' => Some(c),
            '۰'..='۹' => char::from_u32(('0' as u32) + (c as u32 - '۰' as u32)),
            '٠'..='٩' => char::from_u32(('0' as u32) + (c as u32 - '٠' as u32)),
            _ => None,
        })
        .collect();
    ascii.parse::<u32>().ok()
}

fn resolve_url(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else if trimmed.starts_with('/') {
        format!("{BASE_URL}{trimmed}")
    } else {
        format!("{BASE_URL}/{trimmed}")
    }
}

fn parse_ghazal_html(id: u32, url: &str, html: &str) -> Result<Ghazal, String> {
    let doc = Html::parse_document(html);

    let sel_body = Selector::parse("body").unwrap();
    let sel_title = Selector::parse(".gz-h1-matla").unwrap();
    let sel_beyt = Selector::parse(".gz-poem .gz-beyt").unwrap();
    let sel_beyt_num = Selector::parse(".gz-beyt-num").unwrap();
    let sel_hemistich = Selector::parse(".gz-m").unwrap();
    let sel_audio_section = Selector::parse("section.gz-audio").unwrap();
    let sel_audio_tag = Selector::parse("section.gz-audio audio").unwrap();
    let sel_audio_source = Selector::parse("section.gz-audio audio source").unwrap();
    let sel_lead = Selector::parse(".gz-taavil .gz-taavil-lead").unwrap();
    let sel_sec = Selector::parse(".gz-taavil section.gz-taavil-sec").unwrap();
    let sel_h3 = Selector::parse("h3").unwrap();
    let sel_quote = Selector::parse("blockquote.gz-quote").unwrap();
    let sel_p = Selector::parse("p").unwrap();

    let parsed_id = doc
        .select(&sel_body)
        .next()
        .and_then(|el| el.value().attr("data-ghazal"))
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(id);

    let title = doc
        .select(&sel_title)
        .next()
        .map(|el| clean_text(&el.text().collect::<String>()))
        .unwrap_or_default();

    let mut verses = Vec::new();
    for (idx, beyt) in doc.select(&sel_beyt).enumerate() {
        let verse_number = beyt
            .select(&sel_beyt_num)
            .next()
            .and_then(|el| parse_persian_number(&el.text().collect::<String>()))
            .unwrap_or((idx + 1) as u32);

        let mut parts = beyt
            .select(&sel_hemistich)
            .map(|el| clean_text(&el.text().collect::<String>()));
        let hemistich_1 = parts.next().unwrap_or_default();
        let hemistich_2 = parts.next().unwrap_or_default();

        if !hemistich_1.is_empty() || !hemistich_2.is_empty() {
            verses.push(Verse {
                verse_number,
                hemistich_1,
                hemistich_2,
            });
        }
    }

    let raw_audio = doc
        .select(&sel_audio_section)
        .next()
        .and_then(|el| el.value().attr("data-src"))
        .or_else(|| {
            doc.select(&sel_audio_tag)
                .next()
                .and_then(|el| el.value().attr("src"))
        })
        .or_else(|| {
            doc.select(&sel_audio_source)
                .next()
                .and_then(|el| el.value().attr("src"))
        })
        .unwrap_or_default();
    let audio_url = resolve_url(raw_audio);

    let tafsir_summary = doc
        .select(&sel_lead)
        .next()
        .map(|el| clean_text(&el.text().collect::<String>()))
        .unwrap_or_default();

    let mut inspiring_verse = String::new();
    let mut inspiring_explanation = String::new();
    let mut practical_guide = String::new();
    let mut emotional_message = String::new();
    let mut spiritual_message = String::new();
    let mut final_result = String::new();

    for sec in doc.select(&sel_sec) {
        let heading = sec
            .select(&sel_h3)
            .next()
            .map(|el| clean_text(&el.text().collect::<String>()))
            .unwrap_or_default();

        let p_text = sec
            .select(&sel_p)
            .map(extract_p_text)
            .filter(|t| !t.is_empty())
            .collect::<Vec<_>>()
            .join(" ");

        let is_final = sec
            .value()
            .attr("class")
            .is_some_and(|c| c.contains("gz-taavil-sec--final"));

        if heading.contains("بیت الهام") {
            inspiring_verse = sec
                .select(&sel_quote)
                .next()
                .map(|el| clean_text(&el.text().collect::<String>()))
                .filter(|s| !s.is_empty())
                .or_else(|| {
                    sec.select(&sel_p)
                        .next()
                        .map(extract_inline_inspiring_verse)
                        .filter(|s| !s.is_empty())
                })
                .unwrap_or_default();
            inspiring_explanation = p_text;
        } else if heading.contains("راهنمایی عملی") {
            practical_guide = p_text;
        } else if heading.contains("احساسی") || heading.contains("عاطفی") {
            emotional_message = p_text;
        } else if heading.contains("معنوی") {
            spiritual_message = p_text;
        } else if heading.contains("نتیجه نهایی") || is_final {
            final_result = p_text;
        }
    }

    let mut search_buf = String::new();
    search_buf.push_str(&title);
    for v in &verses {
        search_buf.push(' ');
        search_buf.push_str(&v.hemistich_1);
        search_buf.push(' ');
        search_buf.push_str(&v.hemistich_2);
    }
    search_buf.push(' ');
    search_buf.push_str(&tafsir_summary);
    search_buf.push(' ');
    search_buf.push_str(&inspiring_verse);
    search_buf.push(' ');
    search_buf.push_str(&inspiring_explanation);
    search_buf.push(' ');
    search_buf.push_str(&practical_guide);
    search_buf.push(' ');
    search_buf.push_str(&emotional_message);
    search_buf.push(' ');
    search_buf.push_str(&spiritual_message);
    search_buf.push(' ');
    search_buf.push_str(&final_result);
    let search_text = normalize_persian(&search_buf);

    Ok(Ghazal {
        id: parsed_id,
        url: url.to_string(),
        title,
        audio_url,
        verses,
        tafsir_summary,
        inspiring_verse,
        inspiring_explanation,
        practical_guide,
        emotional_message,
        spiritual_message,
        final_result,
        search_text,
    })
}

fn jitter_ms(seed: u32) -> u64 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos() as u64;
    300 + ((nanos ^ (seed as u64 * 2654435761)) % 201)
}

fn build_client() -> Result<Client, reqwest::Error> {
    Client::builder()
        .user_agent("HafezCrawler/1.0 (offline Divan archival; polite rate limit)")
        .timeout(Duration::from_secs(20))
        .build()
}

async fn fetch_html(client: &Client, url: &str) -> Result<Option<String>, String> {
    let mut attempt = 0;
    loop {
        match client.get(url).send().await {
            Ok(resp) => {
                let status = resp.status();
                if status == StatusCode::NOT_FOUND {
                    return Ok(None);
                }
                if status.is_success() {
                    return resp
                        .text()
                        .await
                        .map(Some)
                        .map_err(|e| format!("failed reading body from {url}: {e}"));
                }
                let retryable =
                    status == StatusCode::TOO_MANY_REQUESTS || status.is_server_error();
                if !retryable || attempt >= MAX_RETRIES {
                    return Err(format!("HTTP {status} for {url}"));
                }
                let backoff = Duration::from_millis(500 * 2u64.pow(attempt));
                attempt += 1;
                eprintln!("Retry {attempt}/{MAX_RETRIES} for {url} (HTTP {status})");
                sleep(backoff).await;
            }
            Err(err) => {
                if attempt >= MAX_RETRIES {
                    return Err(format!("request error for {url}: {err}"));
                }
                let backoff = Duration::from_millis(500 * 2u64.pow(attempt));
                attempt += 1;
                eprintln!("Retry {attempt}/{MAX_RETRIES} for {url} ({err})");
                sleep(backoff).await;
            }
        }
    }
}

fn init_db(path: &str) -> Result<Connection, rusqlite::Error> {
    if let Some(parent) = Path::new(path).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS ghazals (
            id INTEGER PRIMARY KEY,
            url TEXT NOT NULL,
            title TEXT NOT NULL,
            audio_url TEXT NOT NULL,
            tafsir_summary TEXT NOT NULL,
            inspiring_verse TEXT NOT NULL,
            inspiring_explanation TEXT NOT NULL,
            practical_guide TEXT NOT NULL,
            emotional_message TEXT NOT NULL,
            spiritual_message TEXT NOT NULL,
            final_result TEXT NOT NULL,
            search_text TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS verses (
            ghazal_id INTEGER NOT NULL,
            verse_number INTEGER NOT NULL,
            hemistich_1 TEXT NOT NULL,
            hemistich_2 TEXT NOT NULL,
            PRIMARY KEY (ghazal_id, verse_number),
            FOREIGN KEY (ghazal_id) REFERENCES ghazals(id) ON DELETE CASCADE
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS ghazals_fts USING fts5(
            title,
            search_text,
            tafsir_summary,
            content='ghazals',
            content_rowid='id'
        );",
    )?;
    Ok(conn)
}

fn upsert_ghazal(conn: &mut Connection, g: &Ghazal) -> Result<(), rusqlite::Error> {
    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO ghazals (
            id, url, title, audio_url, tafsir_summary,
            inspiring_verse, inspiring_explanation, practical_guide,
            emotional_message, spiritual_message, final_result, search_text
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
        ON CONFLICT(id) DO UPDATE SET
            url = excluded.url,
            title = excluded.title,
            audio_url = excluded.audio_url,
            tafsir_summary = excluded.tafsir_summary,
            inspiring_verse = excluded.inspiring_verse,
            inspiring_explanation = excluded.inspiring_explanation,
            practical_guide = excluded.practical_guide,
            emotional_message = excluded.emotional_message,
            spiritual_message = excluded.spiritual_message,
            final_result = excluded.final_result,
            search_text = excluded.search_text",
        params![
            g.id,
            g.url,
            g.title,
            g.audio_url,
            g.tafsir_summary,
            g.inspiring_verse,
            g.inspiring_explanation,
            g.practical_guide,
            g.emotional_message,
            g.spiritual_message,
            g.final_result,
            g.search_text,
        ],
    )?;

    tx.execute("DELETE FROM verses WHERE ghazal_id = ?1", params![g.id])?;
    {
        let mut stmt = tx.prepare(
            "INSERT INTO verses (ghazal_id, verse_number, hemistich_1, hemistich_2)
             VALUES (?1, ?2, ?3, ?4)",
        )?;
        for v in &g.verses {
            stmt.execute(params![g.id, v.verse_number, v.hemistich_1, v.hemistich_2])?;
        }
    }
    tx.commit()?;
    Ok(())
}

fn load_existing_ids(conn: &Connection) -> Result<HashSet<u32>, rusqlite::Error> {
    let mut stmt = conn.prepare("SELECT id FROM ghazals")?;
    let rows = stmt.query_map([], |row| row.get::<_, u32>(0))?;
    let mut ids = HashSet::new();
    for id in rows {
        ids.insert(id?);
    }
    Ok(ids)
}

fn rebuild_fts_and_optimize(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "INSERT INTO ghazals_fts(ghazals_fts) VALUES('rebuild');
        PRAGMA journal_mode = DELETE;
        VACUUM;
        ANALYZE;",
    )
}

fn load_all_ghazals(conn: &Connection) -> Result<Vec<Ghazal>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, url, title, audio_url, tafsir_summary,
                inspiring_verse, inspiring_explanation, practical_guide,
                emotional_message, spiritual_message, final_result, search_text
         FROM ghazals ORDER BY id ASC",
    )?;
    let mut verse_stmt = conn.prepare(
        "SELECT verse_number, hemistich_1, hemistich_2
         FROM verses WHERE ghazal_id = ?1 ORDER BY verse_number ASC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(Ghazal {
            id: row.get(0)?,
            url: row.get(1)?,
            title: row.get(2)?,
            audio_url: row.get(3)?,
            verses: Vec::new(),
            tafsir_summary: row.get(4)?,
            inspiring_verse: row.get(5)?,
            inspiring_explanation: row.get(6)?,
            practical_guide: row.get(7)?,
            emotional_message: row.get(8)?,
            spiritual_message: row.get(9)?,
            final_result: row.get(10)?,
            search_text: row.get(11)?,
        })
    })?;

    let mut ghazals = Vec::new();
    for row in rows {
        let mut g = row?;
        let vrows = verse_stmt.query_map(params![g.id], |vr| {
            Ok(Verse {
                verse_number: vr.get(0)?,
                hemistich_1: vr.get(1)?,
                hemistich_2: vr.get(2)?,
            })
        })?;
        for vr in vrows {
            g.verses.push(vr?);
        }
        ghazals.push(g);
    }
    Ok(ghazals)
}

fn export_json(conn: &Connection, path: &str) -> Result<usize, Box<dyn std::error::Error>> {
    let ghazals = load_all_ghazals(conn)?;
    if let Some(parent) = Path::new(path).parent() {
        std::fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(&ghazals)?;
    std::fs::write(path, json)?;
    Ok(ghazals.len())
}

fn run_verify(conn: &Connection) -> Result<(), rusqlite::Error> {
    let ghazals = load_all_ghazals(conn)?;
    let total = ghazals.len();
    let mut missing_verses = Vec::new();
    let mut missing_audio = Vec::new();
    let mut empty_tafsir = Vec::new();

    for g in &ghazals {
        if g.verses.is_empty()
            || g.verses
                .iter()
                .any(|v| v.hemistich_1.is_empty() || v.hemistich_2.is_empty())
        {
            missing_verses.push(g.id);
        }
        if g.audio_url.is_empty() {
            missing_audio.push(g.id);
        }
        let mut empty_fields = Vec::new();
        if g.tafsir_summary.is_empty() {
            empty_fields.push("tafsir_summary");
        }
        if g.inspiring_verse.is_empty() {
            empty_fields.push("inspiring_verse");
        }
        if g.inspiring_explanation.is_empty() {
            empty_fields.push("inspiring_explanation");
        }
        if g.practical_guide.is_empty() {
            empty_fields.push("practical_guide");
        }
        if g.emotional_message.is_empty() {
            empty_fields.push("emotional_message");
        }
        if g.spiritual_message.is_empty() {
            empty_fields.push("spiritual_message");
        }
        if g.final_result.is_empty() {
            empty_fields.push("final_result");
        }
        if !empty_fields.is_empty() {
            empty_tafsir.push((g.id, empty_fields));
        }
    }

    let fts_count: u64 =
        conn.query_row("SELECT COUNT(*) FROM ghazals_fts", [], |r| r.get(0))?;

    println!("Verification Report ({DB_PATH})");
    println!("  Total ghazals:   {total}");
    println!("  FTS5 rows:       {fts_count}");
    println!("  Missing verses:  {} {:?}", missing_verses.len(), missing_verses);
    println!("  Missing audio:   {} {:?}", missing_audio.len(), missing_audio);
    println!("  Empty tafsir:    {}", empty_tafsir.len());
    for (id, fields) in empty_tafsir.iter().take(20) {
        println!("    - ghazal {id}: {}", fields.join(", "));
    }
    Ok(())
}

async fn download_audio_files(
    client: &Client,
    conn: &Connection,
    force: bool,
) -> Result<(), Box<dyn std::error::Error>> {
    let mut stmt = conn.prepare("SELECT id, audio_url FROM ghazals ORDER BY id ASC")?;
    let items: Vec<(u32, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    tokio::fs::create_dir_all(AUDIO_DIR).await?;
    let sem = Arc::new(Semaphore::new(MAX_CONCURRENCY));
    let mut ok = 0usize;
    let mut skipped = 0usize;
    let mut failed = 0usize;

    let results = stream::iter(items)
        .map(|(id, url)| {
            let client = client.clone();
            let sem = Arc::clone(&sem);
            async move {
                if url.is_empty() {
                    return (id, Err("empty audio_url".to_string()));
                }
                let dest = PathBuf::from(format!("{AUDIO_DIR}/{id:03}.mp3"));
                if !force
                    && let Ok(meta) = tokio::fs::metadata(&dest).await
                    && meta.len() > 0
                {
                    return (id, Ok(false));
                }
                let _permit = sem.acquire().await.expect("semaphore open");
                sleep(Duration::from_millis(jitter_ms(id))).await;
                let resp = match client.get(&url).send().await {
                    Ok(r) if r.status().is_success() => r,
                    Ok(r) => return (id, Err(format!("HTTP {} for {url}", r.status()))),
                    Err(e) => return (id, Err(format!("{e}"))),
                };
                let bytes = match resp.bytes().await {
                    Ok(b) => b,
                    Err(e) => return (id, Err(format!("{e}"))),
                };
                if let Err(e) = tokio::fs::write(&dest, &bytes).await {
                    return (id, Err(format!("write failed: {e}")));
                }
                (id, Ok(true))
            }
        })
        .buffer_unordered(MAX_CONCURRENCY)
        .collect::<Vec<_>>()
        .await;

    for (id, res) in results {
        match res {
            Ok(true) => ok += 1,
            Ok(false) => skipped += 1,
            Err(e) => {
                failed += 1;
                eprintln!("Audio failed for ghazal {id}: {e}");
            }
        }
    }
    println!("Audio download complete: downloaded={ok}, skipped={skipped}, failed={failed}");
    Ok(())
}

async fn run_crawl(
    client: &Client,
    conn: Arc<Mutex<Connection>>,
    start: u32,
    end: u32,
    force: bool,
) -> Result<(), Box<dyn std::error::Error>> {
    let existing = {
        let guard = conn.lock().await;
        if force {
            HashSet::new()
        } else {
            load_existing_ids(&guard)?
        }
    };

    let targets: Vec<u32> = (start..=end).filter(|id| !existing.contains(id)).collect();
    let skipped = (end.saturating_sub(start) + 1) as usize - targets.len();
    println!(
        "Crawling ghazals {start}..={end} (to fetch: {}, skipped existing: {skipped})",
        targets.len()
    );

    let sem = Arc::new(Semaphore::new(MAX_CONCURRENCY));
    let mut saved = 0usize;
    let mut not_found = 0usize;
    let mut failed = 0usize;

    let mut tasks = stream::iter(targets)
        .map(|id| {
            let client = client.clone();
            let sem = Arc::clone(&sem);
            let conn = Arc::clone(&conn);
            async move {
                let _permit = sem.acquire().await.expect("semaphore open");
                sleep(Duration::from_millis(jitter_ms(id))).await;
                let url = format!("{BASE_URL}/fal-{id}.html");
                let html = match fetch_html(&client, &url).await {
                    Ok(Some(h)) => h,
                    Ok(None) => return (id, Ok(None)),
                    Err(e) => return (id, Err(e)),
                };
                let ghazal = match parse_ghazal_html(id, &url, &html) {
                    Ok(g) => g,
                    Err(e) => return (id, Err(e)),
                };
                let mut guard = conn.lock().await;
                if let Err(e) = upsert_ghazal(&mut guard, &ghazal) {
                    return (id, Err(format!("db error: {e}")));
                }
                (id, Ok(Some(ghazal.verses.len())))
            }
        })
        .buffer_unordered(MAX_CONCURRENCY);

    while let Some((id, res)) = tasks.next().await {
        match res {
            Ok(Some(vcount)) => {
                saved += 1;
                println!("Saved ghazal {id} ({vcount} verses)");
            }
            Ok(None) => {
                not_found += 1;
                println!("Not found: ghazal {id} (HTTP 404)");
            }
            Err(e) => {
                failed += 1;
                eprintln!("Failed ghazal {id}: {e}");
            }
        }
    }

    let guard = conn.lock().await;
    rebuild_fts_and_optimize(&guard)?;
    let exported = export_json(&guard, JSON_PATH)?;
    println!(
        "Crawl done: saved={saved}, skipped={skipped}, not_found={not_found}, failed={failed} | exported={exported} to {JSON_PATH}"
    );
    Ok(())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cli = Cli::parse();
    let client = build_client()?;

    if let Some(id) = cli.inspect {
        let url = format!("{BASE_URL}/fal-{id}.html");
        match fetch_html(&client, &url).await? {
            Some(html) => {
                let ghazal = parse_ghazal_html(id, &url, &html)?;
                println!("{}", serde_json::to_string_pretty(&ghazal)?);
            }
            None => {
                eprintln!("Ghazal {id} not found (HTTP 404): {url}");
                std::process::exit(1);
            }
        }
        return Ok(());
    }

    if !cli.crawl && !cli.verify && !cli.download_audio {
        eprintln!("No mode specified. Use --inspect <id>, --crawl, --verify, or --download-audio.");
        std::process::exit(1);
    }

    let conn = Arc::new(Mutex::new(init_db(DB_PATH)?));

    if cli.crawl {
        if cli.start == 0 || cli.start > cli.end {
            return Err(format!("invalid range {}..={}", cli.start, cli.end).into());
        }
        run_crawl(&client, Arc::clone(&conn), cli.start, cli.end, cli.force).await?;
    }

    if cli.download_audio {
        let guard = conn.lock().await;
        download_audio_files(&client, &guard, cli.force).await?;
    }

    if cli.verify {
        let guard = conn.lock().await;
        run_verify(&guard)?;
    }

    Ok(())
}
