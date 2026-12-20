import { invoke } from "@tauri-apps/api/core";
import type {
  GhazalDetail,
  GhazalSummary,
  HistoryEntry,
  UserPreferences,
} from "./types";

export const api = {
  getRandomFal: (recordHistory = true) =>
    invoke<GhazalDetail>("get_random_fal", { recordHistory }),

  getDailyGhazal: (daySeed: number) =>
    invoke<GhazalSummary>("get_daily_ghazal", { daySeed }),

  getGhazal: (id: number) => invoke<GhazalDetail>("get_ghazal", { id }),

  searchGhazals: (
    query: string,
    rhymeLetter: string | null,
    onlyBookmarked: boolean,
    limit = 40,
    offset = 0
  ) =>
    invoke<GhazalSummary[]>("search_ghazals", {
      query,
      rhymeLetter,
      onlyBookmarked,
      limit,
      offset,
    }),

  listRhymeLetters: () => invoke<string[]>("list_rhyme_letters"),

  toggleBookmark: (ghazalId: number) =>
    invoke<boolean>("toggle_bookmark", { ghazalId }),

  getHistory: (limit = 100) => invoke<HistoryEntry[]>("get_history", { limit }),

  clearHistory: () => invoke<void>("clear_history"),

  getPreferences: () => invoke<UserPreferences>("get_preferences"),

  setPreferences: (prefs: UserPreferences) =>
    invoke<void>("set_preferences", { prefs }),
};
