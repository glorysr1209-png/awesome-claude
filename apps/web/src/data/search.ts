import { ENTRIES } from "./entries";
import type { Category, Entry, Platform, SourceStatus, TrustLevel } from "@/types/registry";

export interface SearchFilters {
  q?: string;
  categories?: Category[];
  platforms?: Platform[];
  trust?: TrustLevel[];
  source?: SourceStatus[];
  installable?: boolean;
  hasSafetyNotes?: boolean;
  sort?: "popular" | "newest" | "title";
}

export function search(filters: SearchFilters = {}): Entry[] {
  const q = filters.q?.trim().toLowerCase() ?? "";
  let rows = ENTRIES.filter((e) => {
    if (filters.categories?.length && !filters.categories.includes(e.category)) return false;
    if (filters.platforms?.length && !e.platforms.some((p) => filters.platforms!.includes(p)))
      return false;
    if (filters.trust?.length && !filters.trust.includes(e.trust)) return false;
    if (filters.source?.length && !filters.source.includes(e.source)) return false;
    if (filters.installable && !e.installCommand && !e.configSnippet && !e.fullCopy) return false;
    if (filters.hasSafetyNotes && !e.safetyNotes) return false;
    if (q) {
      const hay = [
        e.title,
        e.description,
        e.author,
        e.category,
        ...(e.tags ?? []),
        ...(e.keywords ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sort = filters.sort ?? "popular";
  const now = Date.now();
  rows = [...rows].sort((a, b) => {
    if (sort === "newest") return a.dateAdded < b.dateAdded ? 1 : -1;
    if (sort === "title") return a.title.localeCompare(b.title);
    return recommendedScore(b, now) - recommendedScore(a, now);
  });
  return rows;
}

const DAY_MS = 86_400_000;

/**
 * Bounded recency contribution for the "popular" ranking.
 *
 * Returns points that decay with the entry's age, using the same day buckets
 * as the registry freshness score (see `packages/registry/src/quality.js`).
 * The result is capped so recency stays comparable to the other ranking
 * signals instead of dominating or — as the previous `epochMs / 8.64e13`
 * expression did — collapsing to a negligible ~0.02 for every entry.
 */
export function recencyBonus(dateAdded: string | undefined, now: number): number {
  if (!dateAdded) return 0;
  const parsed = Date.parse(dateAdded);
  if (Number.isNaN(parsed)) return 0;
  const ageDays = Math.max(0, (now - parsed) / DAY_MS);
  if (ageDays <= 180) return 12;
  if (ageDays <= 365) return 8;
  if (ageDays <= 730) return 4;
  return 0;
}

function recommendedScore(entry: Entry, now: number) {
  return (
    (entry.packageVerified ? 20 : 0) +
    (entry.source === "first-party" ? 12 : entry.source === "source-backed" ? 8 : 0) +
    (entry.safetyNotes ? 6 : 0) +
    (entry.privacyNotes ? 4 : 0) +
    (entry.reviewed ? 4 : 0) +
    recencyBonus(entry.dateAdded, now)
  );
}

export function getEntry(category: string, slug: string): Entry | undefined {
  return ENTRIES.find((e) => e.category === category && e.slug === slug);
}

export function related(entry: Entry, limit = 4): Entry[] {
  return ENTRIES.filter((e) => e.slug !== entry.slug)
    .map((e) => {
      let score = 0;
      if (e.category === entry.category) score += 3;
      const overlap = e.tags.filter((t) => entry.tags.includes(t)).length;
      score += overlap * 2;
      return { e, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.e);
}
