import type { BoatState } from './boatSim';
import type { Landmark } from './mapChart';

/** Names the nearest uncharted landmark and which way to turn for it. */
export function describeNextLandmark(
  landmarks: readonly Landmark[],
  boat: Pick<BoatState, 'x' | 'z' | 'heading'>,
): string {
  const remaining = landmarks.filter((l) => !l.charted);
  if (remaining.length === 0) {
    return 'All charted';
  }
  let nearest = remaining[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const lm of remaining) {
    const dx = lm.x - boat.x;
    const dz = lm.z - boat.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      nearest = lm;
    }
  }
  const dx = nearest.x - boat.x;
  const dz = nearest.z - boat.z;
  const worldAngle = Math.atan2(dx, -dz);
  const rel = Math.atan2(
    Math.sin(worldAngle + boat.heading),
    Math.cos(worldAngle + boat.heading),
  );
  const deg = Math.round((rel * 180) / Math.PI);
  const dir = Math.abs(deg) <= 18 ? 'ahead' : deg < 0 ? `${Math.abs(deg)}°L` : `${deg}°R`;
  return `${nearest.name} ${dir}`;
}

export interface HudInfo {
  boat: BoatState;
  landmarks: readonly Landmark[];
  sirenActive: boolean;
  resistance: number; // 0..1
  banner: string; // empty when there is nothing to announce
}

export function buildHudText({ boat, landmarks, sirenActive, resistance, banner }: HudInfo): string {
  const modeLabel = boat.mapMode ? 'Map (1st-person)' : 'Deck (3rd-person)';
  const chartedCount = landmarks.filter((l) => l.charted).length;
  const parts = [
    modeLabel,
    `${chartedCount}/${landmarks.length} charted`,
    `Next: ${describeNextLandmark(landmarks, boat)}`,
  ];
  if (sirenActive) {
    parts.push(`Siren: ${Math.round(resistance * 100)}% (Space)`);
  }
  if (banner) {
    parts.push(banner);
  }
  parts.push('WASD/Arrows: move & steer', 'Q/E: deck', 'M: map');
  return parts.join(' | ');
}
