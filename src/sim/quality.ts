export const QUALITY_STORAGE_KEY = 'sirenwake.quality.v1';

export type QualityName = 'low' | 'medium' | 'high';

export interface QualityLevel {
  maxPixelRatio: number; // drawn pixels per CSS pixel, before any automatic drop
  mist: boolean;
}

export const QUALITY_LEVELS: Record<QualityName, QualityLevel> = {
  low: { maxPixelRatio: 0.75, mist: false },
  medium: { maxPixelRatio: 1, mist: true },
  high: { maxPixelRatio: 2, mist: true },
};

export const DEFAULT_QUALITY: QualityName = 'medium';

/** Reads a saved or chosen name. Anything unknown becomes the default. */
export function parseQuality(value: string | null): QualityName {
  return value === 'low' || value === 'medium' || value === 'high' ? value : DEFAULT_QUALITY;
}

export interface ResolutionScaler {
  /** Share of the full resolution to draw at, from MIN_SCALE to 1. */
  readonly scale: number;
  /** Frames per second over the last full second, or null before the first one. */
  readonly fps: number | null;
  /** Call once a frame with the seconds since the last one. True when fps or scale is new. */
  addFrame(seconds: number): boolean;
}

export const MIN_SCALE = 0.5;
const SLOW_FPS = 45; // below this, draw fewer pixels
const FAST_FPS = 57; // at or above this, there may be room for more
const GOOD_SECONDS_BEFORE_RAISE = 4;
const PAUSE_SECONDS = 1; // a gap this long is a hidden tab, not a slow frame

/** Lowers the resolution when the game runs slowly, and carefully raises it again. */
export function createResolutionScaler(): ResolutionScaler {
  let scale = 1;
  let ceiling = 1;
  let fps: number | null = null;
  let frames = 0;
  let time = 0;
  let goodSeconds = 0;
  let justRaised = false;
  let warmingUp = true; // the first second includes loading, so it isn't judged

  function judge(current: number): void {
    if (current < SLOW_FPS) {
      const lower = Math.max(MIN_SCALE, scale * 0.85);
      // If the last raise caused this, don't try that size again
      if (justRaised) ceiling = lower;
      scale = lower;
      goodSeconds = 0;
      justRaised = false;
      return;
    }
    goodSeconds = current >= FAST_FPS ? goodSeconds + 1 : 0;
    if (goodSeconds >= GOOD_SECONDS_BEFORE_RAISE) {
      const higher = Math.min(ceiling, scale / 0.85);
      justRaised = higher > scale;
      scale = higher;
      goodSeconds = 0;
    }
  }

  return {
    get scale() {
      return scale;
    },
    get fps() {
      return fps;
    },
    addFrame(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0 || seconds >= PAUSE_SECONDS) {
        frames = 0;
        time = 0;
        return false;
      }
      frames += 1;
      time += seconds;
      if (time < 1) {
        return false;
      }
      fps = frames / time;
      frames = 0;
      time = 0;
      if (warmingUp) {
        warmingUp = false;
      } else {
        judge(fps);
      }
      return true;
    },
  };
}
