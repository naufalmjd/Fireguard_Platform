import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/lib/i18n";
import type { SoundMode } from "@/lib/sound";

export type Theme = "light" | "dark" | "system";
export type BaseMap = "auto" | "light" | "dark" | "satellite" | "terrain";
export interface Thresholds { bare: number; sparse: number; moderate: number }
export const DEFAULT_THRESHOLDS: Thresholds = { bare: 0.2, sparse: 0.4, moderate: 0.6 };

export interface RecentSearch {
  key: string;
  title: string;
  note: string;
  to: string;
  focus?: { latitude: number; longitude: number; zoom?: number; hotspot?: number };
}

interface UiState {
  theme: Theme;
  dark: boolean;
  setTheme: (t: Theme) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  collapsed: boolean;
  toggleSidebar: () => void;
  baseMap: BaseMap;
  setBaseMap: (b: BaseMap) => void;
  thresholds: Thresholds;
  setThresholds: (t: Thresholds) => void;
  range: { from: string | null; to: string | null };
  setRange: (from: string | null, to: string | null) => void;
  seenLog: number;
  markSeen: (id: number) => void;
  soundAlerts: SoundMode;
  setSoundAlerts: (m: SoundMode) => void;
  recentSearches: RecentSearch[];
  addRecentSearch: (item: RecentSearch) => void;
  clearRecentSearches: () => void;
  search: boolean;
  setSearch: (open: boolean) => void;
  focus: { latitude: number; longitude: number; zoom?: number; hotspot?: number; key: number } | null;
  setFocus: (f: { latitude: number; longitude: number; zoom?: number; hotspot?: number } | null) => void;
}
const media = matchMedia("(prefers-color-scheme: dark)");
const isDark = (t: Theme) => t === "dark" || (t === "system" && media.matches);

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: "dark",
      dark: true,
      setTheme: (theme) => set({ theme, dark: isDark(theme) }),
      lang: "en",
      setLang: (lang) => set({ lang }),
      collapsed: false,
      toggleSidebar: () => set((s) => ({ collapsed: !s.collapsed })),
      baseMap: "auto",
      setBaseMap: (baseMap) => set({ baseMap }),
      thresholds: DEFAULT_THRESHOLDS,
      setThresholds: (thresholds) => set({ thresholds }),
      range: { from: null, to: null },
      setRange: (from, to) => set({ range: { from, to } }),
      seenLog: 0,
      markSeen: (seenLog) => set({ seenLog }),
      soundAlerts: "off",
      setSoundAlerts: (soundAlerts) => set({ soundAlerts }),
      recentSearches: [],
      addRecentSearch: (item) =>
        set((s) => ({
          recentSearches: [item, ...s.recentSearches.filter((r) => r.key !== item.key)].slice(0, 4),
        })),
      clearRecentSearches: () => set({ recentSearches: [] }),
      search: false,
      setSearch: (search) => set({ search }),
      focus: null,
      setFocus: (f) => set({ focus: f && { ...f, key: Date.now() } }),
    }),
    {
      name: "fireguard-ui-2",
      partialize: ({ theme, lang, collapsed, baseMap, thresholds, seenLog, soundAlerts, recentSearches }) => ({
        theme,
        lang,
        collapsed,
        baseMap,
        thresholds,
        seenLog,
        soundAlerts,
        recentSearches,
      }),
      merge: (saved, now) => {
        const s = { ...now, ...(saved as Partial<UiState>) };
        return { ...s, dark: isDark(s.theme) };
      },
    },
  ),
);
const paint = (dark: boolean) => document.documentElement.classList.toggle("dark", dark);
const syncLang = (lang: Lang) => { document.documentElement.lang = lang; };
paint(useUi.getState().dark);
syncLang(useUi.getState().lang);
useUi.subscribe((s, p) => {
  if (s.dark !== p.dark) paint(s.dark);
  if (s.lang !== p.lang) syncLang(s.lang);
});
media.addEventListener("change", () => useUi.setState((s) => ({ dark: isDark(s.theme) })));

/** Keeps rows whose period falls inside the selected date range. */
export function inRange<T extends { period: string }>(rows: T[], range: { from: string | null; to: string | null }): T[] {
  return rows.filter((r) => (!range.from || r.period >= range.from.slice(0, 7)) && (!range.to || r.period.slice(0, 7) <= range.to.slice(0, 7)));
}
