// Circuit breaker and retry with backoff, the Resilience4j patterns from WealthSense, in a few lines of TypeScript.
// State lives in one Worker instance. That is the point: an instance that keeps failing to reach a service stops
// waiting on it for a while and answers at once (the AI chat falls back to fixed answers, checkout says "try again").

export type BreakerState = "closed" | "open" | "half_open";

export class CircuitOpenError extends Error {
  constructor(public readonly breaker: string) {
    super(`${breaker} is unavailable right now`);
    this.name = "CircuitOpenError";
  }
}

export type BreakerOptions = {
  /** Failures in a row that open the circuit. */
  failureThreshold?: number;
  /** How long it stays open before one trial call is let through. */
  openMs?: number;
  /** Which errors count against the service. Default: all. A 4xx means our request was wrong, not that the service is down. */
  isFailure?: (err: unknown) => boolean;
  now?: () => number;
};

export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  private trialRunning = false;
  private readonly threshold: number;
  private readonly openMs: number;
  private readonly now: () => number;
  private readonly isFailure: (err: unknown) => boolean;

  constructor(public readonly name: string, opts: BreakerOptions = {}) {
    this.threshold = opts.failureThreshold ?? 5;
    this.openMs = opts.openMs ?? 30_000;
    this.isFailure = opts.isFailure ?? (() => true);
    this.now = opts.now ?? Date.now;
  }

  /** Back to closed, as if nothing had failed. For tests. */
  reset() { this.failures = 0; this.openedAt = 0; this.trialRunning = false; }

  state(): BreakerState {
    if (this.failures < this.threshold) return "closed";
    return this.now() - this.openedAt >= this.openMs ? "half_open" : "open";
  }

  /** Runs fn unless the circuit is open. In half-open, only one trial call runs; others are refused. */
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const s = this.state();
    if (s === "open" || (s === "half_open" && this.trialRunning)) throw new CircuitOpenError(this.name);
    const trial = s === "half_open";
    if (trial) this.trialRunning = true;
    try {
      const out = await fn();
      this.failures = 0;
      return out;
    } catch (err) {
      if (this.isFailure(err)) {
        this.failures = Math.max(this.failures + 1, trial ? this.threshold : 0);
        if (this.failures >= this.threshold) this.openedAt = this.now();
      } else if (trial) {
        this.failures = 0; // the service answered; it was our request that was wrong
      }
      throw err;
    } finally {
      if (trial) this.trialRunning = false;
    }
  }
}

export type RetryOptions = {
  attempts?: number;
  baseMs?: number;
  maxMs?: number;
  /** Return false for errors that must not be retried (a 400, a payment POST). */
  retryOn?: (err: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

/** Exponential backoff with full jitter: wait a random time up to base * 2^n, capped at maxMs. */
export async function retry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const base = opts.baseMs ?? 150;
  const max = opts.maxMs ?? 1_500;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = opts.random ?? Math.random;
  let last: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn(i);
    } catch (err) {
      last = err;
      if (i === attempts || (opts.retryOn && !opts.retryOn(err)) || err instanceof CircuitOpenError) break;
      await sleep(Math.floor(random() * Math.min(max, base * 2 ** (i - 1))));
    }
  }
  throw last;
}

/** An HTTP failure worth retrying: the service was briefly down or overloaded, not "your request is wrong". */
export class UpstreamError extends Error {
  constructor(public readonly service: string, public readonly status: number) {
    super(`${service} replied ${status}`);
    this.name = "UpstreamError";
  }
  get retryable(): boolean {
    return this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

/** Network errors, timeouts and 5xx/429 replies: the service was unreachable or overloaded. */
export const isRetryable = (err: unknown): boolean =>
  err instanceof UpstreamError
    ? err.retryable
    : err instanceof TypeError || (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError"));

// One breaker per outside service, shared by all requests in this Worker instance.
export const breakers = {
  db: new CircuitBreaker("database", { failureThreshold: 5, openMs: 20_000, isFailure: isRetryable }),
  payments: new CircuitBreaker("payments", { failureThreshold: 4, openMs: 30_000, isFailure: isRetryable }),
  ai: new CircuitBreaker("ai", { failureThreshold: 3, openMs: 60_000, isFailure: isRetryable }),
  // the Java Commerce Core on a free host: after 3 misses (asleep, slow, down) the Worker answers by itself for 30 s
  core: new CircuitBreaker("core", { failureThreshold: 3, openMs: 30_000, isFailure: isRetryable }),
};

export function resetBreakers() {
  for (const b of Object.values(breakers)) b.reset();
}

export function breakerStates(): Record<keyof typeof breakers, BreakerState> {
  return { db: breakers.db.state(), payments: breakers.payments.state(), ai: breakers.ai.state(), core: breakers.core.state() };
}
