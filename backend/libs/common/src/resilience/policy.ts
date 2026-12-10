import {
  ConsecutiveBreaker,
  ExponentialBackoff,
  TimeoutStrategy,
  circuitBreaker,
  handleWhen,
  retry,
  timeout,
  wrap,
  type IPolicy,
} from 'cockatiel';

export interface CallPolicyOptions {
  /** Per-attempt timeout in milliseconds. */
  timeoutMs: number;
  /** Extra attempts after the first. Use 0 for non-idempotent calls (POST without Idempotency-Key). */
  retries?: number;
  /** Consecutive failures that open the breaker. */
  breakerThreshold?: number;
  /** How long the breaker stays open before letting one trial call through. */
  breakerCooldownMs?: number;
  /** Which errors count as failures worth retrying; defaults to every error. */
  isRetryable?: (error: Error) => boolean;
}

/**
 * Timeout + retry with exponential backoff and jitter + circuit breaker, in that order
 * from the inside out: each attempt has its own timeout, retries happen inside the
 * breaker, and an open breaker fails immediately with `BrokenCircuitError`.
 *
 * Create one policy per downstream dependency and reuse it, so the breaker sees all calls.
 */
export function callPolicy({
  timeoutMs,
  retries = 2,
  breakerThreshold = 5,
  breakerCooldownMs = 15000,
  isRetryable = () => true,
}: CallPolicyOptions): IPolicy {
  const failures = handleWhen(error => error instanceof Error && isRetryable(error));
  const perAttempt = timeout(timeoutMs, TimeoutStrategy.Aggressive);
  const retryPolicy = retry(failures, {
    maxAttempts: retries,
    backoff: new ExponentialBackoff({ initialDelay: 100, maxDelay: 2000 }),
  });
  const breaker = circuitBreaker(failures, {
    halfOpenAfter: breakerCooldownMs,
    breaker: new ConsecutiveBreaker(breakerThreshold),
  });
  return wrap(breaker, retryPolicy, perAttempt);
}

/** Network errors and 5xx/429 responses are retryable; 4xx are the caller's fault and are not. */
export class UpstreamError extends Error {
  constructor(readonly status: number, message = 'Upstream responded with ' + status) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export function isTransient(error: Error): boolean {
  if (error instanceof UpstreamError) return error.status >= 500 || error.status === 429;
  return true;
}

export { BrokenCircuitError, TaskCancelledError } from 'cockatiel';
