import { describe, expect, it } from 'vitest';
import {
  applyPersistedChartState,
  CHART_STORAGE_KEY,
  LEGACY_CHART_STORAGE_KEY,
  loadChartStateFromStorage,
  parseChartState,
  resetChartState,
  serializeChartState,
} from '../src/sim/chartStorage';
import { createInitialLandmarks } from '../src/sim/mapChart';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
  };
}

describe('chartStorage', () => {
  it('round-trips serialized chart state cleanly', () => {
    const initial = createInitialLandmarks();
    initial[0] = { ...initial[0], progress: 1, charted: true };
    initial[1] = { ...initial[1], progress: 0.45, charted: false };

    const raw = serializeChartState(initial);
    const parsed = parseChartState(raw);
    const applied = applyPersistedChartState(createInitialLandmarks(), parsed);

    expect(CHART_STORAGE_KEY).toBe('pelagic-cartographer.chart.v1');
    expect(applied[0].charted).toBe(true);
    expect(applied[0].progress).toBe(1);
    expect(applied[1].charted).toBe(false);
    expect(applied[1].progress).toBeCloseTo(0.45);
  });

  it('migrates legacy saves when the new key is absent', () => {
    const initial = createInitialLandmarks();
    const legacyId = initial[0].id;
    const partialId = initial[1].id;
    const legacyRaw = JSON.stringify({
      version: 1,
      chartedIds: [legacyId],
      bestProgress: {
        [legacyId]: 1,
        [partialId]: 0.65,
      },
    });

    const storage = createMemoryStorage({
      [LEGACY_CHART_STORAGE_KEY]: legacyRaw,
    });

    const loaded = loadChartStateFromStorage(storage);
    const applied = applyPersistedChartState(initial, loaded);

    expect(applied[0].charted).toBe(true);
    expect(applied[0].progress).toBe(1);
    expect(applied[1].charted).toBe(false);
    expect(applied[1].progress).toBeCloseTo(0.65);
    expect(storage.getItem(CHART_STORAGE_KEY)).not.toBeNull();
  });

  it('prefers the new key over the legacy key when both exist', () => {
    const initial = createInitialLandmarks();
    const newSave = serializeChartState(
      initial.map((lm, idx) => ({
        ...lm,
        progress: idx === 1 ? 1 : 0,
        charted: idx === 1,
      })),
    );
    const legacySave = JSON.stringify({
      version: 1,
      chartedIds: [initial[0].id],
      bestProgress: { [initial[0].id]: 1 },
    });

    const storage = createMemoryStorage({
      [CHART_STORAGE_KEY]: newSave,
      [LEGACY_CHART_STORAGE_KEY]: legacySave,
    });

    const loaded = loadChartStateFromStorage(storage);
    const applied = applyPersistedChartState(initial, loaded);

    expect(applied[0].charted).toBe(false);
    expect(applied[1].charted).toBe(true);
  });

  it('resets progress and charted flags without mutating input', () => {
    const landmarks = createInitialLandmarks().map((lm, idx) => ({
      ...lm,
      progress: idx === 0 ? 1 : 0.6,
      charted: idx === 0,
    }));

    const reset = resetChartState(landmarks);

    expect(reset).not.toBe(landmarks);
    expect(reset.every((lm) => lm.progress === 0 && !lm.charted)).toBe(true);
    expect(landmarks[0].charted).toBe(true);
    expect(landmarks[0].progress).toBe(1);
  });
});