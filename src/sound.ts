import type { RandomFn } from '@pierre/ecs/modules/rng';

import { WebAudioProvider } from '@pierre/ecs/modules/audio';
import { randomInt } from '@pierre/ecs/modules/rng';

import type { SoundKind } from '@/table/table';

const VOLUME: Record<SoundKind, number> = { coinLand: 0.35, diceThrow: 0.5 };
/** With many helpers, sounds of one kind closer than this are dropped so they don't pile up. */
const MIN_GAP_MS = 60;

export class Sounds {
  private readonly clipIds: Record<SoundKind, string[]>;
  private readonly context: AudioContext;
  private readonly lastPlayed: Record<SoundKind, number> = { coinLand: -Infinity, diceThrow: -Infinity };
  private readonly provider: WebAudioProvider;
  private readonly rand: RandomFn;

  constructor(context: AudioContext, buffers: Record<SoundKind, AudioBuffer[]>, rand: RandomFn) {
    this.context = context;
    this.rand = rand;
    const clips: Record<string, AudioBuffer> = {};
    const ids = (kind: SoundKind): string[] => buffers[kind].map((buffer, i) => {
      clips[`${kind}${i}`] = buffer;
      return `${kind}${i}`;
    });
    this.clipIds = { coinLand: ids('coinLand'), diceThrow: ids('diceThrow') };
    this.provider = new WebAudioProvider({ clips, context });
  }

  play(kind: SoundKind): void {
    // Browsers keep audio suspended until the first user gesture.
    if (this.context.state !== 'running')
      return;
    const now = performance.now();
    if (now - this.lastPlayed[kind] < MIN_GAP_MS)
      return;
    this.lastPlayed[kind] = now;
    const ids = this.clipIds[kind];
    this.provider.play(ids[randomInt(ids.length, this.rand)]!, { volume: VOLUME[kind] });
  }
}
