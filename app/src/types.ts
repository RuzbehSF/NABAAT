export interface Verse {
  verse_number: number;
  hemistich_1: string;
  hemistich_2: string;
}

export interface GhazalSummary {
  id: number;
  title: string;
  rhyme: string | null;
  is_bookmarked: boolean;
  matched_verse?: Verse | null;
}

export interface GhazalDetail {
  id: number;
  title: string;
  rhyme: string | null;
  tafsir_summary: string | null;
  inspiring_verse: string | null;
  inspiring_explanation: string | null;
  practical_guide: string | null;
  emotional_message: string | null;
  spiritual_message: string | null;
  final_result: string | null;
  verses: Verse[];
  is_bookmarked: boolean;
}

export interface HistoryEntry {
  id: number;
  ghazal_id: number;
  title: string;
  rhyme: string | null;
  created_at: number;
}

export interface UserPreferences {
  theme: "dark" | "light";
  font_scale: number;
}

export interface FalEntropy {
  interaction_mode?: "tap" | "hold" | "riffle" | "redraw";
  duration_ms?: number;
  x?: number;
  y?: number;
  riffle_ticks?: number;
  client_ts_ns?: number;
}

export interface GhazalSpreadPreview {
  id: number;
  title: string;
  verses: Verse[];
}

export interface FalSpread {
  right: GhazalSpreadPreview;
  left: GhazalSpreadPreview;
}

export type TabKey = "home" | "divan" | "bookmarks" | "search";

export type AppRoute =
  | { screen: "tab"; tab: TabKey }
  | { screen: "spread"; fromTab: TabKey }
  | {
      screen: "ghazal";
      ghazalId: number;
      fromTab: TabKey;
      oppositeGhazalId?: number;
      isOppositePeek?: boolean;
    }
  | { screen: "tafsir"; ghazal: GhazalDetail; fromTab: TabKey };

declare global {
  interface Window {
    __nabaatBack?: () => boolean;
    NabaatAndroid?: {
      setSystemBars: (isDark: boolean) => void;
      shareImage: (
        base64Png: string,
        fileName: string,
        title: string
      ) => boolean;
    };
  }
}
