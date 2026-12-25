import type { Landmark } from './mapChart';

export const CHART_STORAGE_KEY = 'pelagic-cartographer:charted:v1';

export interface PersistedChartState {
  version: 1;
  chartedIds: string[];
  bestProgress: Record<string, number>;
}

export function serializeChartState(landmarks: readonly Landmark[]): string {
  const chartedIds = landmarks
    .filter((lm) => lm.charted)
    .map((lm) => lm.id)
    .sort();

  const bestProgress: Record<string, number> = {};
  for (const lm of landmarks) {
    if (lm.progress > 0) {
      bestProgress[lm.id] = Math.min(1, Math.max(0, lm.progress));
    }
  }

  const payload: PersistedChartState = {
    version: 1,
    chartedIds,
    bestProgress,
  };

  return JSON.stringify(payload);
}

export function parseChartState(raw: string | null): PersistedChartState {
  if (!raw) {
    return { version: 1, chartedIds: [], bestProgress: {} };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { version: 1, chartedIds: [], bestProgress: {} };
    }

    const record = parsed as Record<string, unknown>;
    if (record.version !== 1) {
      return { version: 1, chartedIds: [], bestProgress: {} };
    }

    const chartedIds = Array.isArray(record.chartedIds)
      ? record.chartedIds.filter((id): id is string => typeof id === 'string')
      : [];

    const bestProgress: Record<string, number> = {};
    if (record.bestProgress && typeof record.bestProgress === 'object') {
      for (const [id, val] of Object.entries(record.bestProgress as Record<string, unknown>)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          bestProgress[id] = Math.min(1, Math.max(0, val));
        }
      }
    }

    return { version: 1, chartedIds, bestProgress };
  } catch {
    return { version: 1, chartedIds: [], bestProgress: {} };
  }
}

export function applyPersistedChartState(
  landmarks: readonly Landmark[],
  persisted: PersistedChartState,
): Landmark[] {
  const chartedSet = new Set(persisted.chartedIds);

  return landmarks.map((lm) => {
    const savedProgress = persisted.bestProgress[lm.id] ?? 0;
    const charted = lm.charted || chartedSet.has(lm.id);
    const progress = charted ? 1 : Math.max(lm.progress, savedProgress);

    return {
      ...lm,
      progress,
      charted,
    };
  });
}