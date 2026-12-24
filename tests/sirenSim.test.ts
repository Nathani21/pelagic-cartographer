import { describe, expect, it } from 'vitest';
import { createInitialSirenZones, stepSirenSim } from '../src/sim/sirenSim';

describe('sirenSim', () => {
  it('returns zero pull and full resistance outside all zones', () => {
    const zones = createInitialSirenZones();
    const out = stepSirenSim(1, {
      boatX: 0,
      boatZ: 0,
      resisting: false,
      rawDt: 0.1,
      zones,
    });

    expect(out.activeZoneId).toBeNull();
    expect(out.intensity).toBe(0);
    expect(out.pullX).toBe(0);
    expect(out.pullZ).toBe(0);
    expect(out.resistance).toBe(1);
  });

  it('reduces pull when Space resistance is active inside a zone', () => {
    const [zone] = createInitialSirenZones();
    const freePull = stepSirenSim(1, {
      boatX: zone.x + 10,
      boatZ: zone.z,
      resisting: false,
      rawDt: 0.1,
      zones: [zone],
    });
    const bracedPull = stepSirenSim(1, {
      boatX: zone.x + 10,
      boatZ: zone.z,
      resisting: true,
      rawDt: 0.1,
      zones: [zone],
    });

    expect(Math.abs(bracedPull.pullX)).toBeLessThan(Math.abs(freePull.pullX));
    expect(bracedPull.resistance).toBeLessThanOrEqual(1);
  });

  it('keeps the zone active at exact center without NaN pull', () => {
    const [zone] = createInitialSirenZones();
    const out = stepSirenSim(1, {
      boatX: zone.x,
      boatZ: zone.z,
      resisting: false,
      rawDt: 0.1,
      zones: [zone],
    });

    expect(out.activeZoneId).toBe(zone.id);
    expect(out.intensity).toBe(1);
    expect(out.pullX).toBe(0);
    expect(out.pullZ).toBe(0);
  });
});