/**
 * How many requests a provider may be sent: at most `limit` in any `windowMs`, and none while
 * paused -- after the provider refuses one, for as long as it asked (its Retry-After). Kept per
 * server process: Open Food Facts limits each IP address, and the API runs as one instance.
 */
export class RequestBudget {
  private readonly sent: number[] = [];
  private pausedUntil = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Takes one request from the budget; false when none may be sent right now. */
  take(): boolean {
    const at = this.now();
    if (at < this.pausedUntil) return false;
    while (at - (this.sent[0] ?? at) >= this.windowMs) this.sent.shift();
    if (this.sent.length >= this.limit) return false;
    this.sent.push(at);
    return true;
  }

  /** None sent for `ms`. */
  pause(ms: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, this.now() + ms);
  }
}
