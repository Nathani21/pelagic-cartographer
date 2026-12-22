import { clampDt } from './boatSim';

export type LandmarkKind = 'statue' | 'ruin';

export interface Landmark {
  id: string;
  name: string;
  realWorldRef: string;
  kind: LandmarkKind;
  x: number;
  z: number;
  radius: number;
  progress: number; // 0..1
  charted: boolean;
}

export interface ChartUpdateResult {
  landmarks: Landmark[];
  newlyChartedIds: string[];
}

export function createInitialLandmarks(): Landmark[] {
  return [
    {
      id: 'moai-ridge',
      name: 'Moai Ridge',
      realWorldRef: 'Rapa Nui monoliths',
      kind: 'statue',
      x: -42,
      z: -68,
      radius: 26,
      progress: 0,
      charted: false,
    },
    {
      id: 'colossus-shoal',
      name: 'Colossus Shoal',
      realWorldRef: 'Rhodes harbor marker',
      kind: 'statue',
      x: 56,
      z: -94,
      radius: 28,
      progress: 0,
      charted: false,
    },
    {
      id: 'pharos-ruin',
      name: 'Pharos Ruin',
      realWorldRef: 'Alexandria lighthouse tiers',
      kind: 'ruin',
      x: 88,
      z: 34,
      radius: 26,
      progress: 0,
      charted: false,
    },
    {
      id: 'sunken-agora',
      name: 'Sunken Agora',
      realWorldRef: 'Baiae colonnade',
      kind: 'ruin',
      x: -74,
      z: 62,
      radius: 28,
      progress: 0,
      charted: false,
    },
  ];
}

export function updateChartProgress(
  landmarks: readonly Landmark[],
  boatX: number,
  boatZ: number,
  rawDt: number,
  chartRatePerSecond = 0.35,
): ChartUpdateResult {
  const dt = clampDt(rawDt);
  const newlyChartedIds: string[] = [];

  const nextLandmarks = landmarks.map((landmark) => {
    const dx = landmark.x - boatX;
    const dz = landmark.z - boatZ;
    const dist = Math.hypot(dx, dz);

    if (dist > landmark.radius || landmark.charted) {
      return { ...landmark };
    }

    const proximityFactor = 1 - dist / landmark.radius * 0.5;
    const nextProgress = Math.min(1, landmark.progress + dt * chartRatePerSecond * proximityFactor);
    const nowCharted = nextProgress >= 1;

    if (nowCharted) {
      newlyChartedIds.push(landmark.id);
    }

    return {
      ...landmark,
      progress: nextProgress,
      charted: nowCharted,
    };
  });

  return {
    landmarks: nextLandmarks,
    newlyChartedIds,
  };
}