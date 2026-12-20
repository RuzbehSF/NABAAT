/// Normalizes Persian/Arabic text for offline full-text search.
///
/// Safe to copy verbatim into a Tauri v2 Android backend so query-time
/// normalization matches the indexed `search_text` column identically.
///
/// Rules:
/// - Unifies Arabic `ي` / `ى` -> `ی`, `ك` -> `ک`, `ة` -> `ه`, `أ` / `إ` / `آ` -> `ا`.
/// - Converts ZWNJ (`\u{200C}`) to a regular space so searches match with or without half-spaces.
/// - Strips Arabic diacritics (harakat), superscript alef, Quranic marks, and tatweel.
/// - Collapses all consecutive whitespace into single spaces and trims ends.
pub fn normalize_persian(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            // Unify Arabic variants to Persian
            '\u{064A}' | '\u{0649}' => out.push('ی'), // ي, ى -> ی
            '\u{0643}' => out.push('ک'),              // ك -> ک
            '\u{0629}' => out.push('ه'),              // ة -> ه
            '\u{0623}' | '\u{0625}' | '\u{0622}' => out.push('ا'), // أ, إ, آ -> ا
            // Normalize ZWNJ (half-space) to regular space
            '\u{200C}' => out.push(' '),
            // Strip Arabic diacritics (harakat), superscript alef, Quranic marks, tatweel
            '\u{064B}'..='\u{065F}' | '\u{0670}' | '\u{06D6}'..='\u{06ED}' | '\u{0640}' => {}
            _ => out.push(ch),
        }
    }
    let mut collapsed = String::with_capacity(out.len());
    for word in out.split_whitespace() {
        if !collapsed.is_empty() {
            collapsed.push(' ');
        }
        collapsed.push_str(word);
    }
    collapsed
}
