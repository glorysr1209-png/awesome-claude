import { describe, expect, it } from "vitest";

import { recencyBonus } from "@/data/search";

const DAY_MS = 86_400_000;
const NOW = Date.parse("2026-06-01T00:00:00.000Z");

function daysAgo(days: number) {
  return new Date(NOW - days * DAY_MS).toISOString().slice(0, 10);
}

describe("recencyBonus", () => {
  it("gives the highest bonus to entries newer than 180 days", () => {
    expect(recencyBonus(daysAgo(0), NOW)).toBe(12);
    expect(recencyBonus(daysAgo(179), NOW)).toBe(12);
  });

  it("decays across the freshness buckets", () => {
    expect(recencyBonus(daysAgo(200), NOW)).toBe(8);
    expect(recencyBonus(daysAgo(400), NOW)).toBe(4);
    expect(recencyBonus(daysAgo(900), NOW)).toBe(0);
  });

  it("treats missing or invalid dates as no bonus", () => {
    expect(recencyBonus(undefined, NOW)).toBe(0);
    expect(recencyBonus("", NOW)).toBe(0);
    expect(recencyBonus("not-a-date", NOW)).toBe(0);
  });

  it("never rewards future-dated entries beyond the freshest bucket", () => {
    expect(recencyBonus(daysAgo(-30), NOW)).toBe(12);
  });

  it("produces a meaningful spread between fresh and stale entries", () => {
    // The previous epochMs / 8.64e13 expression made this difference ~0.0007,
    // which never affected the popular ordering. It must now be material.
    const fresh = recencyBonus(daysAgo(10), NOW);
    const stale = recencyBonus(daysAgo(1000), NOW);
    expect(fresh - stale).toBeGreaterThanOrEqual(12);
  });
});
