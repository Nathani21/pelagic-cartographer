import type { Landmark } from './mapChart';

export const CHART_STORAGE_KEY = 'pelagic-cartographer.chart.v1';
export const LEGACY_CHART_STORAGE_KEY = 'pelagic-cartographer:charted:v1';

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

function clampProgress(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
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
    if (record.version !== 1) {
      return null;
    }

    // Current format: { version: 1, landmarks: [{ id, progress, charted }] }
    if (Array.isArray(record.landmarks)) {
      const entries: PersistedLandmarkEntry[] = [];
      for (const item of record.landmarks) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const entry = item as Record<string, unknown>;
        if (typeof entry.id !== 'string') {
          continue;
        }
        const progress = clampProgress(entry.progress);
        const charted = Boolean(entry.charted) || progress >= 1;
        entries.push({
          id: entry.id,
          progress: charted ? 1 : progress,
          charted,
        });
      }
      return { version: 1, landmarks: entries };
    }

    // Legacy format: { version: 1, chartedIds: string[], bestProgress: Record<string, number> }
    if (Array.isArray(record.chartedIds) || (record.bestProgress && typeof record.bestProgress === 'object')) {
      const chartedSet = new Set(
        Array.isArray(record.chartedIds)
          ? record.chartedIds.filter((id): id is string => typeof id === 'string')
          : [],
      );
      const bestProgressRecord =
        record.bestProgress && typeof record.bestProgress === 'object'
          ? (record.bestProgress as Record<string, unknown>)
          : {};

      const ids = new Set<string>([...chartedSet, ...Object.keys(bestProgressRecord)]);
      const entries: PersistedLandmarkEntry[] = [];
      for (const id of ids) {
        const progress = clampProgress(bestProgressRecord[id]);
        const charted = chartedSet.has(id) || progress >= 1;
        entries.push({
          id,
          progress: charted ? 1 : progress,
          charted,
        });
      }
      return { version: 1, landmarks: entries };
    }

    return null;
  } catch {
    return null;
  }
}

export function loadChartStateFromStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
): PersistedChartState | null {
  let primaryRaw: string | null = null;
  try {
    primaryRaw = storage.getItem(CHART_STORAGE_KEY);
  } catch {
    primaryRaw = null;
  }

  const parsedPrimary = parseChartState(primaryRaw);
  if (parsedPrimary) {
    return parsedPrimary;
  }

  let legacyRaw: string | null = null;
  try {
    legacyRaw = storage.getItem(LEGACY_CHART_STORAGE_KEY);
  } catch {
    legacyRaw = null;
  }

  const parsedLegacy = parseChartState(legacyRaw);
  if (!parsedLegacy) {
    return null;
  }

  try {
    storage.setItem(CHART_STORAGE_KEY, JSON.stringify(parsedLegacy));
  } catch {
    // Ignore storage quota/private-mode errors during migration
  }

  return parsedLegacy;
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