/*
 * Slow GPUs step down. The lamps cost per pixel, so the first steps lower the
 * resolution, then the lamps give up their own shadows. Pure: it is fed each
 * frame's duration and says when to move to the next level, so a test can drive
 * it with fake times.
 */

/** 0 full; 1 pixel ratio 1; 2 also lamps without their own shadows; 3 also pixel ratio 0.75. */
export type QualityLevel = 0 | 1 | 2 | 3;

export const MAX_QUALITY: QualityLevel = 3;
/** Below this average, a level is too slow. */
export const SLOW_FPS = 45;
/** How much play the average is taken over. */
export const WINDOW_MS = 2000;
/** The first seconds are load and shader compilation, not a speed to judge. */
export const WARMUP_MS = 3000;
/** After a level change or a camera move, frames are not judged for this long. */
export const SETTLE_MS = 2000;
/** A longer frame is a hitch (a hidden tab, a shader compile), not the speed of the GPU. */
export const LONG_FRAME_MS = 100;

/** The renderer's pixel ratio at a level, for a screen with this device pixel ratio. */
export function pixelRatioFor(level: QualityLevel, devicePixelRatio: number): number {
  switch (level) {
    case 0:
      return devicePixelRatio;
    case 1:
    case 2:
      return Math.min(devicePixelRatio, 1);
    case 3:
      return Math.min(devicePixelRatio, 0.75);
  }
}

/** Whether each lamp casts its own shadow at a level (the sun's shadow stays at every level). */
export function lampShadowsAt(level: QualityLevel): boolean {
  return level < 2;
}

function sameLook(a: QualityLevel, b: QualityLevel, devicePixelRatio: number): boolean {
  return pixelRatioFor(a, devicePixelRatio) === pixelRatioFor(b, devicePixelRatio)
    && lampShadowsAt(a) === lampShadowsAt(b);
}

/** Watches frame times and steps the level down, never back up. A pinned level never changes. */
export class QualityMonitor {
  private clockMs = 0;
  private frames = 0;
  private ignoreUntilMs = WARMUP_MS;
  private levelNow: QualityLevel;
  private readonly pinned: boolean;
  private windowMs = 0;

  constructor(pinnedLevel?: QualityLevel) {
    this.pinned = pinnedLevel !== undefined;
    this.levelNow = pinnedLevel ?? 0;
  }

  get level(): QualityLevel {
    return this.levelNow;
  }

  /**
   * Feeds one frame: its real duration, whether the camera is moving and the screen's device pixel ratio.
   * Returns the new level when this frame completes a slow window, else null.
   */
  frame(dtMs: number, moving: boolean, devicePixelRatio: number): QualityLevel | null {
    if (this.pinned)
      return null;
    // A hitch (a tab hidden at load, a shader compile) is not play time: it advances none of the clocks.
    const hitch = dtMs > LONG_FRAME_MS;
    if (!hitch)
      this.clockMs += dtMs;
    if (moving)
      this.ignoreUntilMs = this.clockMs + SETTLE_MS;
    if (this.clockMs <= this.ignoreUntilMs) {
      this.frames = 0;
      this.windowMs = 0;
      return null;
    }
    if (hitch)
      return null;
    this.frames += 1;
    this.windowMs += dtMs;
    if (this.windowMs < WINDOW_MS)
      return null;
    const fps = this.frames / this.windowMs * 1000;
    this.frames = 0;
    this.windowMs = 0;
    return fps < SLOW_FPS ? this.stepDown(devicePixelRatio) : null;
  }

  /** The next level that looks different on this screen: a level that changes nothing is skipped. */
  private stepDown(devicePixelRatio: number): QualityLevel | null {
    for (let next = this.levelNow + 1; next <= MAX_QUALITY; next++) {
      const level = next as QualityLevel;
      if (!sameLook(this.levelNow, level, devicePixelRatio)) {
        this.levelNow = level;
        this.ignoreUntilMs = this.clockMs + SETTLE_MS;
        return level;
      }
    }
    return null;
  }
}
