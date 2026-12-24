import { clampDt } from './boatSim';

export interface SirenZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  pullStrength: number; // world units/sec toward center at max proximity
}

export interface SirenSimInput {
  boatX: number;
  boatZ: number;
  resisting: boolean; // Space held
  rawDt: number;
  zones: readonly SirenZone[];
}

export interface SirenSimOutput {
  pullX: number;
  pullZ: number;
  intensity: number; // 0..1 based on closest active zone
  resistance: number; // 0..1 (1 = fully braced, 0 = overwhelmed)
  activeZoneId: string | null;
}

export function createInitialSirenZones(): SirenZone[] {
  return [
    {
      id: 'cove-of-echoes',
      x: 18,
      z: -56,
      radius: 34,
      pullStrength: 4.5,
    },
    {
      id: 'abyssal-lee',
      x: -16,
      z: 48,
      radius: 32,
      pullStrength: 4.0,
    },
  ];
}

export function stepSirenSim(
  prevResistance: number,
  input: SirenSimInput,
): SirenSimOutput {
  const dt = clampDt(input.rawDt);
  let strongestIntensity = 0;
  let activeZoneId: string | null = null;
  let pullX = 0;
  let pullZ = 0;

  for (const zone of input.zones) {
    const dx = zone.x - input.boatX;
    const dz = zone.z - input.boatZ;
    const dist = Math.hypot(dx, dz);

    if (dist < zone.radius) {
      const proximity = 1 - dist / zone.radius;
      if (proximity > strongestIntensity) {
        strongestIntensity = proximity;
        activeZoneId = zone.id;
      }

      if (dist > 0.0001) {
        const resistScale = input.resisting ? 0.35 : 1.0;
        const mag = zone.pullStrength * proximity * resistScale;
        pullX += (dx / dist) * mag;
        pullZ += (dz / dist) * mag;
      }
    }
  }

  const delta = input.resisting
    ? dt * (strongestIntensity > 0 ? 0.45 : 0.75)
    : -dt * strongestIntensity * 0.55;

  const resistance = Math.max(0, Math.min(1, prevResistance + delta));

  return {
    pullX,
    pullZ,
    intensity: strongestIntensity,
    resistance,
    activeZoneId,
  };
}