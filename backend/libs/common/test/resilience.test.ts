import { describe, expect, it } from 'vitest';
import { BrokenCircuitError, TaskCancelledError, UpstreamError, callPolicy, isTransient } from '../src/index.js';

describe('callPolicy', () => {
  it('retries transient failures and then succeeds', async () => {
    const policy = callPolicy({ timeoutMs: 1000, retries: 2, isRetryable: isTransient });
    let calls = 0;
    const result = await policy.execute(async () => {
      calls += 1;
      if (calls < 3) throw new UpstreamError(503);
      return 'ok';
    });
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('does not retry client errors', async () => {
    const policy = callPolicy({ timeoutMs: 1000, retries: 3, isRetryable: isTransient });
    let calls = 0;
    await expect(policy.execute(async () => { calls += 1; throw new UpstreamError(404); })).rejects.toBeInstanceOf(UpstreamError);
    expect(calls).toBe(1);
  });

  it('times out each attempt and passes the abort signal', async () => {
    const policy = callPolicy({ timeoutMs: 50, retries: 0 });
    let aborted = false;
    // The task ignores the signal and never settles; the aggressive timeout must still end the call.
    await expect(policy.execute(({ signal }) => new Promise(() => {
      signal.addEventListener('abort', () => { aborted = true; });
    }))).rejects.toBeInstanceOf(TaskCancelledError);
    expect(aborted).toBe(true);
  });

  it('opens the breaker after consecutive failures and fails fast', async () => {
    const policy = callPolicy({ timeoutMs: 1000, retries: 0, breakerThreshold: 2, breakerCooldownMs: 60000 });
    let calls = 0;
    const failing = async () => { calls += 1; throw new UpstreamError(500); };
    await expect(policy.execute(failing)).rejects.toBeInstanceOf(UpstreamError);
    await expect(policy.execute(failing)).rejects.toBeInstanceOf(UpstreamError);
    await expect(policy.execute(failing)).rejects.toBeInstanceOf(BrokenCircuitError);
    expect(calls).toBe(2);
  });
});
