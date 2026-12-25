import { describe, expect, it } from 'vitest';
import { createInitialLandmarks } from '../src/sim/mapChart';
import {
  applyPersistedChartState,
  parseChartState,
  serializeChartState,
} from '../src/sim/chartStorage';

describe('chartStorage', () => {
  it('round-trips charted landmarks and progress cleanly', () => {
    const initial = createInitialLandmarks();
    initial[0] = { ...initial[0], progress: 1, charted: true };
    initial[2] = { ...initial[2], progress: 0.6, charted: false };

    const raw = serializeChartState(initial);
    const parsed = parseChartState(raw);
    const restored = applyPersistedChartState(createInitialLandmarks(), parsed);

    expect(restored[0].charted).toBe(true);
    expect(restored[0].progress).toBe(1);
    expect(restored[2].charted).toBe(false);
    expect(restored[2].progress).toBeCloseTo(0.6);
  });

  it('falls back safely on malformed or mismatched version JSON', () => {
    expect(parseChartState('{broken')).toEqual({
      version: 1,
      chartedIds: [],
      bestProgress: {},
    });
    expect(parseChartState('{"version":2,"chartedIds":["moai-ridge"]}')).toEqual({
      version: 1,
      chartedIds: [],
      bestProgress: {},
    });
  });
});