import { describe, expect, it } from 'vitest';
import {
  createResolutionScaler,
  DEFAULT_QUALITY,
  MIN_SCALE,
  parseQuality,
  type ResolutionScaler,
} from '../src/sim/quality';

/** Runs for some seconds on a pretend machine, returning the scale after each second. */
function run(scaler: ResolutionScaler, seconds: number, fpsAt: (scale: number) => number): number[] {
  const scales: number[] = [];
  while (scales.length < seconds) {
    if (scaler.addFrame(1 / fpsAt(scaler.scale))) scales.push(scaler.scale);
  }
  return scales;
}

describe('parseQuality', () => {
  it('accepts the three levels and falls back for anything else', () => {
    expect(['low', 'medium', 'high'].map(parseQuality)).toEqual(['low', 'medium', 'high']);
    for (const bad of [null, '', 'ultra', 'toString']) {
      expect(parseQuality(bad)).toBe(DEFAULT_QUALITY);
    }
  });
});

describe('createResolutionScaler', () => {
  it('measures frames per second', () => {
    const scaler = createResolutionScaler();
    expect(scaler.fps).toBeNull();
    run(scaler, 2, () => 50);
    expect(scaler.fps).toBeCloseTo(50, 0);
  });

  it('keeps full resolution on a fast machine', () => {
    expect(run(createResolutionScaler(), 30, () => 60).every((s) => s === 1)).toBe(true);
  });

  it('does not judge the first second, which includes loading', () => {
    const scaler = createResolutionScaler();
    run(scaler, 1, () => 10);
    expect(scaler.scale).toBe(1);
  });

  it('drops when slow, but never below the minimum', () => {
    const scaler = createResolutionScaler();
    run(scaler, 30, () => 12);
    expect(scaler.scale).toBe(MIN_SCALE);
  });

  it('settles instead of jumping up and down', () => {
    // Fewer pixels, faster frames, capped at 60 by the screen
    const scales = run(createResolutionScaler(), 120, (scale) => Math.min(60, 30 / scale ** 2));
    const settled = scales.slice(-60);
    expect(new Set(settled).size).toBe(1);
    expect(Math.min(60, 30 / settled[0] ** 2)).toBeGreaterThanOrEqual(45);
  });

  it('recovers after a short slow spell', () => {
    const scaler = createResolutionScaler();
    run(scaler, 4, () => 25);
    expect(scaler.scale).toBeLessThan(1);
    run(scaler, 30, () => 60);
    expect(scaler.scale).toBe(1);
  });

  it('ignores the gap after the tab was hidden', () => {
    const scaler = createResolutionScaler();
    run(scaler, 3, () => 60);
    expect(scaler.addFrame(90)).toBe(false);
    run(scaler, 3, () => 60);
    expect(scaler.scale).toBe(1);
  });
});
