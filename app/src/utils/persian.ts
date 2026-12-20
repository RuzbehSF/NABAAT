import type { GhazalDetail } from "../types";

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function getTodaySeed(): number {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return y * 10000 + m * 100 + d;
}

export function formatPersianDateTime(unixSecs: number): string {
  const date = new Date(unixSecs * 1000);
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return toPersianDigits(date.toLocaleString());
  }
}

export function rhymeChipLabel(letter: string): string {
  return letter === "ا" ? "الف" : letter;
}

export function formatGhazalForShare(g: GhazalDetail): string {
  const lines: string[] = [`غزل ${toPersianDigits(g.id)} دیوان حافظ`, ""];
  for (const v of g.verses) {
    lines.push(v.hemistich_1);
    lines.push(v.hemistich_2);
    lines.push("");
  }
  if (g.final_result) {
    lines.push("نتیجه فال:");
    lines.push(g.final_result);
  }
  return lines.join("\n").trim();
}
