import { describe, expect, it } from 'vitest';
import {
  computeWaveSample,
  createInitialBoatState,
  DECK_BOUNDS,
  MAX_DT_SECONDS,
  stepBoatSim,
} from '../src/sim/boatSim';

describe('boatSim', () => {
  it('caps large dt values on tab return', () => {
    const start = createInitialBoatState();
    const next = stepBoatSim(
      start,
      { throttle: 1, steer: 0, deckMoveX: 0, deckMoveZ: 0, toggleMap: false },
      999,
    );
    expect(next.speed).toBeCloseTo(5 * MAX_DT_SECONDS, 6);
  });

  it('clamps player movement to the boat deck bounds', () => {
    let state = createInitialBoatState();
    for (let i = 0; i < 100; i += 1) {
      state = stepBoatSim(
        state,
        { throttle: 0, steer: 0, deckMoveX: 5, deckMoveZ: -5, toggleMap: false },
        0.1,
      );
    }
    expect(state.deckX).toBe(DECK_BOUNDS.maxX);
    expect(state.deckZ).toBe(DECK_BOUNDS.minZ);
  });

  it('toggles first-person map mode and damps throttle while viewing map', () => {
    const moving = {
      ...createInitialBoatState(),
      speed: 6,
    };
    const inMap = stepBoatSim(
      moving,
      { throttle: 1, steer: 0, deckMoveX: 0, deckMoveZ: 0, toggleMap: true },
      0.1,
    );
    expect(inMap.mapMode).toBe(true);
    expect(inMap.speed).toBeLessThan(moving.speed);
  });
  
  it('moves forward along negative Z under positive throttle', () => {
    const start = createInitialBoatState();
    const next = stepBoatSim(
      start,
      { throttle: 1, steer: 0, deckMoveX: 0, deckMoveZ: 0, toggleMap: false },
      0.1,
    );
    expect(next.speed).toBeGreaterThan(0);
    expect(next.z).toBeLessThan(start.z);
  });

  it('returns finite periodic wave samples for boat bobbing', () => {
    const a = computeWaveSample(0, 0, 1.2);
    const b = computeWaveSample(24, -12, 1.2);
    expect(Number.isFinite(a.height)).toBe(true);
    expect(Number.isFinite(a.pitch)).toBe(true);
    expect(Number.isFinite(a.roll)).toBe(true);
    expect(a.height).not.toBe(b.height);
  });
});