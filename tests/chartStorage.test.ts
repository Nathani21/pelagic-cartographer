import { describe, expect, it } from 'vitest';
import {
  applyPersistedChartState,
  CHART_STORAGE_KEY,
  parseChartState,
  resetChartState,
  serializeChartState,
} from '../src/sim/chartStorage';
import { createInitialLandmarks } from '../src/sim/mapChart';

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