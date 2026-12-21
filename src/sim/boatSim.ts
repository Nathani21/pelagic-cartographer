export interface BoatInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  deckMoveX: number; // -1..1
  deckMoveZ: number; // -1..1
  toggleMap: boolean;
}

export interface BoatState {
  x: number;
  z: number;
  heading: number; // radians
  speed: number;
  deckX: number; // lateral offset on deck
  deckZ: number; // fore/aft offset on deck
  mapMode: boolean;
}

export interface WaveSample {
  height: number;
  pitch: number; // radians
  roll: number; // radians
}

export function computeWaveSample(x: number, z: number, time: number): WaveSample {
  const t = Number.isFinite(time) ? time : 0;
  const phaseA = x * 0.14 + z * 0.09 + t * 1.35;
  const phaseB = x * -0.07 + z * 0.19 + t * 0.95;

  const height = Math.sin(phaseA) * 0.18 + Math.cos(phaseB) * 0.11;
  const dHeightDx = Math.cos(phaseA) * 0.14 * 0.18 - Math.sin(phaseB) * -0.07 * 0.11;
  const dHeightDz = Math.cos(phaseA) * 0.09 * 0.18 - Math.sin(phaseB) * 0.19 * 0.11;

  return {
    height,
    pitch: -Math.atan(dHeightDz) * 1.4,
    roll: Math.atan(dHeightDx) * 1.4,
  };
}

export const MAX_DT_SECONDS = 0.1;
export const DECK_BOUNDS = {
  minX: -1.35,
  maxX: 1.35,
  minZ: -2.1,
  maxZ: 1.5,
} as const;

export function clampDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) {
    return 0;
  }
  return Math.min(dt, MAX_DT_SECONDS);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createInitialBoatState(): BoatState {
  return {
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    deckX: 0,
    deckZ: 0.2,
    mapMode: false,
  };
}

export function stepBoatSim(state: BoatState, input: BoatInput, rawDt: number): BoatState {
  const dt = clampDt(rawDt);
  const mapMode = input.toggleMap ? !state.mapMode : state.mapMode;

  const targetSpeed = mapMode ? 0 : clamp(input.throttle, -1, 1) * 8;
  const accel = 5;
  const speedDiff = targetSpeed - state.speed;
  const maxDeltaSpeed = accel * dt;
  const speed =
    Math.abs(speedDiff) <= maxDeltaSpeed
      ? targetSpeed
      : state.speed + Math.sign(speedDiff) * maxDeltaSpeed;

  const steerRate = 1.4;
  const reverseSign = speed < -0.1 ? -1 : 1;
  const heading = state.heading + clamp(input.steer, -1, 1) * steerRate * reverseSign * dt;

  const x = state.x - Math.sin(heading) * speed * dt;
  const z = state.z - Math.cos(heading) * speed * dt;

  const deckSpeed = 1.8;
  const deckX = clamp(
    state.deckX + clamp(input.deckMoveX, -1, 1) * deckSpeed * dt,
    DECK_BOUNDS.minX,
    DECK_BOUNDS.maxX,
  );
  const deckZ = clamp(
    state.deckZ + clamp(input.deckMoveZ, -1, 1) * deckSpeed * dt,
    DECK_BOUNDS.minZ,
    DECK_BOUNDS.maxZ,
  );

  return { x, z, heading, speed, deckX, deckZ, mapMode };
}