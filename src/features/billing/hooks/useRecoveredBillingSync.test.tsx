// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRecoveredBillingSync } from './useRecoveredBillingSync';

describe('recovered billing synchronization', () => {
  it('does not retry a 429 or transport failure on query invalidations or unstable mutation objects', async () => {
    const request = vi.fn().mockRejectedValue({ response: { status: 429 } });
    const { rerender } = renderHook(({ version }) => useRecoveredBillingSync({
      userId: 'user-1', enabled: true, attemptId: 'attempt-1', sync: () => request(version),
    }), { initialProps: { version: 1 } });
    await act(async () => { await Promise.resolve() });
    for (const version of [2, 3, 4, 5]) rerender({ version });
    await act(async () => { await Promise.resolve() });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('syncs each recovered attempt once and does not sync during active native I/O', async () => {
    const sync = vi.fn().mockResolvedValue({});
    const { rerender } = renderHook((input) => useRecoveredBillingSync({ userId: 'user-1', sync, ...input }), {
      initialProps: { enabled: false, attemptId: 'first' },
    });
    expect(sync).not.toHaveBeenCalled();
    rerender({ enabled: true, attemptId: 'first' });
    rerender({ enabled: true, attemptId: 'second' });
    await act(async () => { await Promise.resolve() });
    expect(sync.mock.calls).toEqual([['first'], ['second']]);
  });
  it('recovers a due scheduled operation with one account sync after its attempt already verified', async () => {
    const sync = vi.fn().mockResolvedValue({});
    const { rerender } = renderHook(() => useRecoveredBillingSync({
      userId: 'user-1', enabled: true, attemptId: null, scheduledOperationId: 'scheduled',
      scheduledAt: '2020-01-01T00:00:00Z', sync,
    }));
    rerender();
    await act(async () => { await Promise.resolve() });
    expect(sync).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
