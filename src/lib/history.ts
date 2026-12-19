import type { Profile, Sections } from "./profile";

export interface HistoryEntry {
  id: string;
  name: string;
  ext: string;
  bytes: number;
  at: number;
  /** the setup that produced it, so an old row can be loaded again */
  setup?: { profile: Profile; sections: Sections };
}

/** Files kept for this session only — a page reload cannot keep image bytes alive. */
export const sessionBlobs = new Map<string, Blob>();

const KEY = "exifforge.history.v1";
const MAX = 10;

export function loadHistory(): HistoryEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? (v as HistoryEntry[]).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function pushHistory(entry: Omit<HistoryEntry, "id" | "at">): HistoryEntry[] {
  const next: HistoryEntry[] = [{ ...entry, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now() }, ...loadHistory().filter((h) => h.name !== entry.name)].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
  return next;
}

export function clearHistory(): HistoryEntry[] {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
  return [];
}

export function sinceLabel(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
