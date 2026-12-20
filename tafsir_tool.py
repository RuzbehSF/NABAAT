#!/usr/bin/env python3
"""Resumable CLI for authoring, validating, backfilling, and finalizing Hafez tafsirs."""

import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path

DEFAULT_DB = Path("data/hafez.db")
DEFAULT_JSON = Path("data/hafez.json")

TAFSIR_COLS = (
    "tafsir_summary",
    "inspiring_verse",
    "inspiring_explanation",
    "practical_guide",
    "emotional_message",
    "spiritual_message",
    "final_result",
)

TEXT_MIN_LENGTHS = {
    "tafsir_summary": 140,
    "inspiring_explanation": 70,
    "practical_guide": 90,
    "emotional_message": 90,
    "spiritual_message": 90,
    "final_result": 80,
}

MARKDOWN_RE = re.compile(r"(\*\*|__|#|`)")
LATIN_RE = re.compile(r"[A-Za-z]")


def normalize_persian(text: str) -> str:
    """Exact mirror of src/normalize.rs."""
    out = []
    for ch in text:
        cp = ord(ch)
        if ch in ("\u064A", "\u0649"):
            out.append("ی")
        elif ch == "\u0643":
            out.append("ک")
        elif ch == "\u0629":
            out.append("ه")
        elif ch in ("\u0623", "\u0625", "\u0622"):
            out.append("ا")
        elif ch == "\u200C":
            out.append(" ")
        elif (
            0x064B <= cp <= 0x065F
            or cp == 0x0670
            or 0x06D6 <= cp <= 0x06ED
            or cp == 0x0640
        ):
            continue
        else:
            out.append(ch)
    return " ".join("".join(out).split())


def compute_search_text(title: str, verses: list[tuple[int, str, str]], tafsir_fields: dict[str, str | None]) -> str:
    parts = [title]
    for _, h1, h2 in verses:
        parts.append(h1)
        parts.append(h2)
    for col in TAFSIR_COLS:
        val = tafsir_fields.get(col)
        if val:
            parts.append(val)
    return normalize_persian(" ".join(parts))


def get_verses(cur: sqlite3.Cursor, ghazal_id: int) -> list[tuple[int, str, str]]:
    return cur.execute(
        "SELECT verse_number, hemistich_1, hemistich_2 FROM verses WHERE ghazal_id = ? ORDER BY verse_number ASC",
        (ghazal_id,),
    ).fetchall()


def connect_db(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def cmd_status(args: argparse.Namespace) -> int:
    conn = connect_db(args.db)
    cur = conn.cursor()

    total = cur.execute("SELECT COUNT(*) FROM ghazals").fetchone()[0]
    completed = cur.execute("SELECT COUNT(*) FROM ghazals WHERE tafsir_summary IS NOT NULL").fetchone()[0]
    pending = cur.execute("SELECT COUNT(*) FROM ghazals WHERE tafsir_summary IS NULL").fetchone()[0]
    sources = cur.execute(
        "SELECT COALESCE(tafsir_source, 'NULL') AS src, COUNT(*) AS cnt FROM ghazals GROUP BY src ORDER BY src"
    ).fetchall()
    missing_inspiring = [
        r[0]
        for r in cur.execute("SELECT id FROM ghazals WHERE inspiring_verse IS NULL ORDER BY id ASC").fetchall()
    ]

    print(f"DB: {args.db}")
    print(f"Total ghazals:     {total}")
    print(f"Completed tafsirs: {completed}")
    print(f"Pending tafsirs:   {pending}")
    print("By tafsir_source:")
    for r in sources:
        print(f"  {r['src']}: {r['cnt']}")
    print(f"inspiring_verse IS NULL: {len(missing_inspiring)}")
    if missing_inspiring:
        if len(missing_inspiring) <= 20:
            print(f"  IDs: {missing_inspiring}")
        else:
            print(f"  IDs: {missing_inspiring[0]}..={missing_inspiring[-1]} (first 10: {missing_inspiring[:10]})")

    conn.close()
    return 0


def cmd_next(args: argparse.Namespace) -> int:
    conn = connect_db(args.db)
    cur = conn.cursor()

    rows = cur.execute(
        "SELECT id, title FROM ghazals WHERE tafsir_summary IS NULL ORDER BY id ASC LIMIT ?",
        (args.size,),
    ).fetchall()

    if not rows:
        print("No pending ghazals remaining.")
        conn.close()
        return 0

    for row in rows:
        print(f"=== Ghazal {row['id']}: {row['title']} ===")
        for vnum, h1, h2 in get_verses(cur, row["id"]):
            print(f"  {vnum}: {h1} / {h2}")
        print()

    conn.close()
    return 0


def validate_batch_item(cur: sqlite3.Cursor, item: object, idx: int) -> tuple[list[str], dict | None]:
    errors: list[str] = []
    if not isinstance(item, dict):
        return [f"item[{idx}]: expected JSON object"], None

    gid = item.get("id")
    if not isinstance(gid, int) or isinstance(gid, bool):
        return [f"item[{idx}]: 'id' must be an integer"], None

    row = cur.execute("SELECT id, title FROM ghazals WHERE id = ?", (gid,)).fetchone()
    if row is None:
        return [f"ghazal {gid}: id not found in database"], None

    verses = get_verses(cur, gid)
    verse_map = {vnum: (h1, h2) for vnum, h1, h2 in verses}

    v_idx = item.get("inspiring_verse_index")
    if not isinstance(v_idx, int) or isinstance(v_idx, bool) or v_idx not in verse_map:
        errors.append(
            f"ghazal {gid}: 'inspiring_verse_index' ({v_idx!r}) out of range 1..={len(verses)}"
        )

    cleaned_fields: dict[str, str] = {}
    for field, min_len in TEXT_MIN_LENGTHS.items():
        val = item.get(field)
        if not isinstance(val, str):
            errors.append(f"ghazal {gid}: '{field}' is missing or not a string")
            continue
        stripped = val.strip()
        if len(stripped) < min_len:
            errors.append(f"ghazal {gid}: '{field}' length {len(stripped)} < minimum {min_len}")
        if MARKDOWN_RE.search(stripped):
            errors.append(f"ghazal {gid}: '{field}' contains forbidden markdown syntax")
        if LATIN_RE.search(stripped):
            errors.append(f"ghazal {gid}: '{field}' contains forbidden Latin characters")
        if field == "tafsir_summary":
            paragraphs = [p.strip() for p in stripped.split("\n\n") if p.strip()]
            if len(paragraphs) != 2:
                errors.append(
                    f"ghazal {gid}: 'tafsir_summary' must have exactly 2 non-empty paragraphs separated by \\n\\n (got {len(paragraphs)})"
                )
        cleaned_fields[field] = stripped

    if errors:
        return errors, None

    h1, h2 = verse_map[v_idx]
    cleaned_fields["inspiring_verse"] = f"{h1} / {h2}"
    return [], {
        "id": gid,
        "title": row["title"],
        "verses": verses,
        "fields": cleaned_fields,
    }


def cmd_apply(args: argparse.Namespace) -> int:
    batch_path = Path(args.batch_json)
    data = json.loads(batch_path.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        print(f"Error: {batch_path} must contain a non-empty JSON array.", file=sys.stderr)
        return 1

    conn = connect_db(args.db)
    cur = conn.cursor()

    all_errors: list[str] = []
    validated: list[dict] = []
    for idx, item in enumerate(data):
        errs, parsed = validate_batch_item(cur, item, idx)
        all_errors.extend(errs)
        if parsed is not None:
            validated.append(parsed)

    if all_errors:
        print("Validation failed:", file=sys.stderr)
        for err in all_errors:
            print(f"  - {err}", file=sys.stderr)
        conn.close()
        return 1

    applied_ids: list[int] = []
    with conn:
        for entry in validated:
            gid = entry["id"]
            f = entry["fields"]
            search_text = compute_search_text(entry["title"], entry["verses"], f)
            cur.execute(
                """
                UPDATE ghazals
                SET tafsir_source = 'authored',
                    tafsir_summary = ?,
                    inspiring_verse = ?,
                    inspiring_explanation = ?,
                    practical_guide = ?,
                    emotional_message = ?,
                    spiritual_message = ?,
                    final_result = ?,
                    search_text = ?
                WHERE id = ?
                """,
                (
                    f["tafsir_summary"],
                    f["inspiring_verse"],
                    f["inspiring_explanation"],
                    f["practical_guide"],
                    f["emotional_message"],
                    f["spiritual_message"],
                    f["final_result"],
                    search_text,
                    gid,
                ),
            )
            applied_ids.append(gid)
        cur.execute("INSERT INTO ghazals_fts(ghazals_fts) VALUES('rebuild');")

    print(f"Applied {len(applied_ids)} ghazals: {applied_ids}")
    conn.close()
    return 0


def cmd_backfill_inspiring(args: argparse.Namespace) -> int:
    map_path = Path(args.map_json)
    mapping = json.loads(map_path.read_text(encoding="utf-8"))
    if not isinstance(mapping, dict) or not mapping:
        print(f"Error: {map_path} must contain a non-empty JSON object.", file=sys.stderr)
        return 1

    conn = connect_db(args.db)
    cur = conn.cursor()

    errors: list[str] = []
    updates: list[tuple[int, str, str, list[tuple[int, str, str]], dict[str, str | None]]] = []

    for raw_id, v_idx in mapping.items():
        try:
            gid = int(raw_id)
        except (TypeError, ValueError):
            errors.append(f"invalid ghazal id key: {raw_id!r}")
            continue
        row = cur.execute("SELECT * FROM ghazals WHERE id = ?", (gid,)).fetchone()
        if row is None:
            errors.append(f"ghazal {gid}: id not found in database")
            continue
        verses = get_verses(cur, gid)
        verse_map = {vnum: (h1, h2) for vnum, h1, h2 in verses}
        if not isinstance(v_idx, int) or isinstance(v_idx, bool) or v_idx not in verse_map:
            errors.append(f"ghazal {gid}: verse index {v_idx!r} out of range 1..={len(verses)}")
            continue
        h1, h2 = verse_map[v_idx]
        inspiring_verse = f"{h1} / {h2}"
        tafsir_fields = {col: row[col] for col in TAFSIR_COLS}
        tafsir_fields["inspiring_verse"] = inspiring_verse
        updates.append((gid, inspiring_verse, row["title"], verses, tafsir_fields))

    if errors:
        print("Validation failed:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        conn.close()
        return 1

    with conn:
        for gid, inspiring_verse, title, verses, tafsir_fields in updates:
            search_text = compute_search_text(title, verses, tafsir_fields)
            cur.execute(
                "UPDATE ghazals SET inspiring_verse = ?, search_text = ? WHERE id = ?",
                (inspiring_verse, search_text, gid),
            )
        cur.execute("INSERT INTO ghazals_fts(ghazals_fts) VALUES('rebuild');")

    print(f"Backfilled inspiring_verse for {len(updates)} ghazals:")
    for gid, inspiring_verse, _, _, _ in sorted(updates, key=lambda x: x[0]):
        print(f"  {gid}: {inspiring_verse}")

    conn.close()
    return 0


def cmd_finalize(args: argparse.Namespace) -> int:
    conn = connect_db(args.db)
    cur = conn.cursor()

    cur.execute("INSERT INTO ghazals_fts(ghazals_fts) VALUES('rebuild');")
    conn.commit()

    total_ghazals = cur.execute("SELECT COUNT(*) FROM ghazals").fetchone()[0]
    fts_rows = cur.execute("SELECT COUNT(*) FROM ghazals_fts").fetchone()[0]
    if total_ghazals != 495 or fts_rows != 495:
        print(
            f"Finalize failed: expected 495 ghazals and 495 FTS5 rows, got {total_ghazals} and {fts_rows}.",
            file=sys.stderr,
        )
        conn.close()
        return 1

    null_issues: dict[str, int] = {}
    for col in TAFSIR_COLS:
        cnt = cur.execute(
            f"SELECT COUNT(*) FROM ghazals WHERE {col} IS NULL OR TRIM({col}) = ''"
        ).fetchone()[0]
        if cnt > 0:
            null_issues[col] = cnt

    if null_issues:
        print("Finalize failed: incomplete tafsir columns detected:", file=sys.stderr)
        for col, cnt in null_issues.items():
            print(f"  - {col}: {cnt} NULL/empty", file=sys.stderr)
        conn.close()
        return 1

    export_rows = []
    for row in cur.execute("SELECT * FROM ghazals ORDER BY id ASC").fetchall():
        verses = [
            {
                "verse_number": vnum,
                "hemistich_1": h1,
                "hemistich_2": h2,
            }
            for vnum, h1, h2 in get_verses(cur, row["id"])
        ]
        export_rows.append(
            {
                "id": row["id"],
                "url": row["url"],
                "title": row["title"],
                "metre": row["metre"],
                "rhyme": row["rhyme"],
                "tafsir_source": row["tafsir_source"],
                "verses": verses,
                "tafsir_summary": row["tafsir_summary"],
                "inspiring_verse": row["inspiring_verse"],
                "inspiring_explanation": row["inspiring_explanation"],
                "practical_guide": row["practical_guide"],
                "emotional_message": row["emotional_message"],
                "spiritual_message": row["spiritual_message"],
                "final_result": row["final_result"],
                "search_text": row["search_text"],
            }
        )

    args.json_out.parent.mkdir(parents=True, exist_ok=True)
    args.json_out.write_text(
        json.dumps(export_rows, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    cur.execute("PRAGMA journal_mode = DELETE;")
    cur.execute("VACUUM;")
    cur.execute("ANALYZE;")
    conn.commit()

    fk_issues = cur.execute("PRAGMA foreign_key_check;").fetchall()
    total_verses = cur.execute("SELECT COUNT(*) FROM verses").fetchone()[0]
    conn.close()

    db_bytes = args.db.stat().st_size
    json_bytes = args.json_out.stat().st_size
    print("=== FINALIZE COMPLETE ===")
    print(f"Total ghazals:      {total_ghazals}")
    print(f"Total verses:       {total_verses}")
    print(f"FTS5 rows:          {fts_rows}")
    print(f"Foreign key issues: {len(fk_issues)}")
    print(f"{args.db}:  {db_bytes / 1048576:.2f} MB ({db_bytes:,} bytes)")
    print(f"{args.json_out}: {json_bytes / 1048576:.2f} MB ({json_bytes:,} bytes)")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Hafez tafsir authoring and QA CLI")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="Path to SQLite database")

    sub = parser.add_subparsers(dest="command", required=True)

    p_status = sub.add_parser("status", help="Show completed vs pending tafsir counts")
    p_status.set_defaults(func=cmd_status)

    p_next = sub.add_parser("next", help="Output next N pending ghazals")
    p_next.add_argument("--size", type=int, default=10, help="Number of ghazals to display")
    p_next.set_defaults(func=cmd_next)

    p_apply = sub.add_parser("apply", help="Validate and upsert a tafsir batch JSON file")
    p_apply.add_argument("batch_json", help="Path to JSON array of authored tafsir items")
    p_apply.set_defaults(func=cmd_apply)

    p_bf = sub.add_parser("backfill-inspiring", help="Backfill inspiring_verse from verse indices")
    p_bf.add_argument("map_json", help="Path to JSON object mapping ghazal id to verse index")
    p_bf.set_defaults(func=cmd_backfill_inspiring)

    p_fin = sub.add_parser("finalize", help="Rebuild FTS5, verify completeness, export JSON, and optimize DB")
    p_fin.add_argument("--json-out", type=Path, default=DEFAULT_JSON, help="Output JSON export path")
    p_fin.set_defaults(func=cmd_finalize)

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
