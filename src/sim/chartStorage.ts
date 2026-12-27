import type { Landmark } from './mapChart';

export const CHART_STORAGE_KEY = 'pelagic-cartographer.chart.v1';

export interface PersistedLandmarkEntry {
  id: string;
  progress: number;
  charted: boolean;
}

export interface PersistedChartState {
  version: 1;
  landmarks: PersistedLandmarkEntry[];
}

export function serializeChartState(landmarks: readonly Landmark[]): string {
  const payload: PersistedChartState = {
    version: 1,
    landmarks: landmarks.map((lm) => ({
      id: lm.id,
      progress: Math.max(0, Math.min(1, lm.progress)),
      charted: Boolean(lm.charted),
    })),
  };
  return JSON.stringify(payload);
}

export function parseChartState(raw: string | null): PersistedChartState | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    if (record.version !== 1 || !Array.isArray(record.landmarks)) {
      return null;
    }

    const entries: PersistedLandmarkEntry[] = [];
    for (const item of record.landmarks) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const entry = item as Record<string, unknown>;
      if (typeof entry.id !== 'string') {
        continue;
      }
      const rawProgress = typeof entry.progress === 'number' && Number.isFinite(entry.progress)
        ? entry.progress
        : 0;
      const clampedProgress = Math.max(0, Math.min(1, rawProgress));
      const charted = Boolean(entry.charted) || clampedProgress >= 1;
      entries.push({
        id: entry.id,
        progress: charted ? 1 : clampedProgress,
        charted,
      });
    }

    return { version: 1, landmarks: entries };
  } catch {
    return null;
  }
}

export function applyPersistedChartState(
  landmarks: readonly Landmark[],
  persisted: PersistedChartState | null,
): Landmark[] {
  if (!persisted) {
    return landmarks.map((lm) => ({ ...lm }));
  }

  const byId = new Map(persisted.landmarks.map((entry) => [entry.id, entry]));
  return landmarks.map((lm) => {
    const saved = byId.get(lm.id);
    if (!saved) {
      return { ...lm };
    }
    const charted = lm.charted || saved.charted || saved.progress >= 1;
    const progress = charted ? 1 : Math.max(lm.progress, saved.progress);
    return {
      ...lm,
      progress,
      charted,
    };
  });
}

export function resetChartState(landmarks: readonly Landmark[]): Landmark[] {
  return landmarks.map((lm) => ({
    ...lm,
    progress: 0,
    charted: false,
  }));
}