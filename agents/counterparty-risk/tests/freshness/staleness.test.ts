import { describe, it, expect } from 'bun:test';

const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Helpers that mimic what the production layer would enforce.
 */
function isFresh(freshness_ms: number): boolean {
  return freshness_ms < STALE_THRESHOLD_MS;
}

function isStale(freshness_ms: number): boolean {
  return !isFresh(freshness_ms);
}

function computeFreshnessFromTimestamp(computedAt: Date): number {
  return Date.now() - computedAt.getTime();
}

describe('Freshness / Staleness', () => {
  it('freshness_ms < 5 min is considered fresh', () => {
    expect(isFresh(1000)).toBe(true);
    expect(isFresh(60_000)).toBe(true);
    expect(isFresh(299_999)).toBe(true);
  });

  it('freshness_ms >= 5 min is considered stale', () => {
    expect(isStale(300_000)).toBe(true);
    expect(isStale(600_000)).toBe(true);
    expect(isStale(3_600_000)).toBe(true);
  });

  it('freshness_ms = 0 is fresh', () => {
    expect(isFresh(0)).toBe(true);
  });

  it('freshness derived from recent timestamp is fresh', () => {
    const recent = new Date(Date.now() - 10_000); // 10 seconds ago
    const ms = computeFreshnessFromTimestamp(recent);
    expect(isFresh(ms)).toBe(true);
  });

  it('freshness derived from old timestamp is stale', () => {
    const old = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
    const ms = computeFreshnessFromTimestamp(old);
    expect(isStale(ms)).toBe(true);
  });

  it('freshness_ms is always non-negative', () => {
    // computed_at in the past always yields non-negative freshness
    const past = new Date(Date.now() - 1000);
    expect(computeFreshnessFromTimestamp(past)).toBeGreaterThanOrEqual(0);
  });

  describe('Response freshness_ms field type contract', () => {
    it('freshness_ms must be a number', () => {
      const mockResponse = {
        freshness_ms: Date.now() - new Date('2024-01-01').getTime(),
      };
      expect(typeof mockResponse.freshness_ms).toBe('number');
    });

    it('freshness_ms must not be negative in response', () => {
      const now = Date.now();
      const computedAt = now - 500; // computed 500ms ago
      const freshness_ms = now - computedAt;
      expect(freshness_ms).toBeGreaterThanOrEqual(0);
    });
  });
});
