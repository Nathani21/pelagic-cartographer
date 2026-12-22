import { describe, expect, it } from 'vitest';
import { createInitialLandmarks, updateChartProgress } from '../src/sim/mapChart';

describe('mapChart', () => {
  it('leaves distant landmarks uncharted', () => {
    const initial = createInitialLandmarks();
    const result = updateChartProgress(initial, 0, 0, 1);
    expect(result.newlyChartedIds).toEqual([]);
    expect(result.landmarks.every((l) => !l.charted && l.progress === 0)).toBe(true);
  });

  it('advances progress inside radius and marks charted once at 1', () => {
    const [moai] = createInitialLandmarks();
    let current = [moai];
    let chartedIds: string[] = [];

    for (let i = 0; i < 60; i += 1) {
      const step = updateChartProgress(current, moai.x, moai.z, 0.1, 0.5);
      current = step.landmarks;
      chartedIds = chartedIds.concat(step.newlyChartedIds);
    }

    expect(chartedIds).toEqual([moai.id]);
    expect(current[0].charted).toBe(true);
    expect(current[0].progress).toBe(1);
  });
});