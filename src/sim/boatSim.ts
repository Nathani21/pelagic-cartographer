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

  const x = state.x + Math.sin(heading) * speed * dt;
  const z = state.z + Math.cos(heading) * speed * dt;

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