/** Money earned per second, averaged over a sliding window. */
export class RateMeter {
  private readonly entries: { amount: number; at: number }[] = [];
  private startedAt: number | null = null;
  private readonly windowMs: number;

  constructor(windowMs = 10_000) {
    this.windowMs = windowMs;
  }

  add(amount: number, nowMs: number): void {
    this.startedAt ??= nowMs;
    this.entries.push({ amount, at: nowMs });
  }

  perSecond(nowMs: number): number {
    while (this.entries.length > 0 && this.entries[0]!.at < nowMs - this.windowMs)
      this.entries.shift();
    if (this.startedAt === null)
      return 0;
    // Early on, average over the time played so far rather than the full window.
    const spanMs = Math.max(1000, Math.min(this.windowMs, nowMs - this.startedAt));
    const total = this.entries.reduce((sum, e) => sum + e.amount, 0);
    return total / (spanMs / 1000);
  }
}
