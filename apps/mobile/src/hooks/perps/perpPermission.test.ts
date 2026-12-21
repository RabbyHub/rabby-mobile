import type { Account } from '@/core/startupServices/preference';

const mockGetPerpPermission = jest.fn();

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));
jest.mock('@/core/apis/perps', () => ({
  apisPerps: { getPerpsSDK: () => ({ info: {}, ws: {} }) },
}));
jest.mock('@/core/serviceApi/perps', () => ({
  perpsServiceApi: {
    setCurrentAccount: jest.fn(async () => undefined),
  },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getPerpPermission: (...args: unknown[]) => mockGetPerpPermission(...args),
  },
}));
jest.mock('@/core/utils/startupScheduler', () => ({
  runStartupTask: jest.fn(),
  scheduleStartupTask: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  eventBus: { emit: jest.fn(), on: jest.fn(), removeAllListeners: jest.fn() },
  EVENTS: { PERPS: {} },
}));

import {
  ensureCurrentPerpPermission,
  hasCurrentPerpPermission,
  initialState,
  perpsStore,
  refreshPerpPermission,
} from './usePerpsStore';

const ACCOUNT_A = {
  address: '0xAAaa000000000000000000000000000000000001',
  brandName: 'Rabby',
  type: 'PrivateKeyring',
} as Account;
const ACCOUNT_B = {
  address: '0xbbbb000000000000000000000000000000000002',
  brandName: 'Rabby',
  type: 'PrivateKeyring',
} as Account;

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
};

describe('Perps address-bound permission', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    perpsStore.setState({ ...initialState, currentPerpsAccount: ACCOUNT_A });
  });

  it('denies until checked and treats a failed check as denied', async () => {
    expect(hasCurrentPerpPermission()).toBe(false);

    mockGetPerpPermission.mockRejectedValueOnce(new Error('timeout'));
    await expect(ensureCurrentPerpPermission(ACCOUNT_A)).resolves.toBe(false);
    expect(perpsStore.getState().hasPermission).toBe(true);
    expect(hasCurrentPerpPermission()).toBe(false);

    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: true });
    await expect(ensureCurrentPerpPermission(ACCOUNT_A)).resolves.toBe(true);
    expect(mockGetPerpPermission).toHaveBeenLastCalledWith({
      id: ACCOUNT_A.address,
    });
  });

  it('re-checks the region permission in both directions', async () => {
    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: false });
    await refreshPerpPermission();
    expect(hasCurrentPerpPermission()).toBe(false);

    // e.g. the user turned a VPN on, then off, and came back to Perps.
    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: true });
    await refreshPerpPermission();
    expect(hasCurrentPerpPermission()).toBe(true);

    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: false });
    await refreshPerpPermission();
    expect(hasCurrentPerpPermission()).toBe(false);
  });

  it('never applies a result to another address', async () => {
    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: true });
    await ensureCurrentPerpPermission(ACCOUNT_A);

    const requestA = deferred<{ has_permission: boolean }>();
    perpsStore.setState({ permissionAddress: null });
    mockGetPerpPermission.mockReturnValueOnce(requestA.promise);
    const pendingA = ensureCurrentPerpPermission(ACCOUNT_A);

    perpsStore.setState({ currentPerpsAccount: ACCOUNT_B });
    expect(hasCurrentPerpPermission()).toBe(false);
    mockGetPerpPermission.mockResolvedValueOnce({ has_permission: false });
    await expect(ensureCurrentPerpPermission(ACCOUNT_B)).resolves.toBe(false);

    requestA.resolve({ has_permission: true });
    await expect(pendingA).resolves.toBe(false);
    expect(perpsStore.getState()).toMatchObject({
      hasPermission: false,
      permissionAddress: ACCOUNT_B.address,
    });
    expect(hasCurrentPerpPermission()).toBe(false);
  });

  it('times out a stalled check so the next action re-checks', async () => {
    jest.useFakeTimers();
    try {
      mockGetPerpPermission.mockReturnValueOnce(new Promise(() => undefined));
      const stalled = ensureCurrentPerpPermission(ACCOUNT_A);
      await jest.advanceTimersByTimeAsync(5000);
      await expect(stalled).resolves.toBe(false);

      mockGetPerpPermission.mockResolvedValueOnce({ has_permission: true });
      await expect(ensureCurrentPerpPermission(ACCOUNT_A)).resolves.toBe(true);
      expect(mockGetPerpPermission).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('applies a slow result after the timeout but never over a newer one', async () => {
    jest.useFakeTimers();
    try {
      perpsStore.setState({ hasPermission: false });
      const slow = deferred<{ has_permission: boolean }>();
      mockGetPerpPermission.mockReturnValueOnce(slow.promise);
      const first = ensureCurrentPerpPermission(ACCOUNT_A);
      await jest.advanceTimersByTimeAsync(5000);
      await expect(first).resolves.toBe(false);

      slow.resolve({ has_permission: true });
      await jest.advanceTimersByTimeAsync(0);
      expect(hasCurrentPerpPermission()).toBe(true);

      const older = deferred<{ has_permission: boolean }>();
      perpsStore.setState({ permissionAddress: null });
      mockGetPerpPermission.mockReturnValueOnce(older.promise);
      const timedOut = ensureCurrentPerpPermission(ACCOUNT_A);
      await jest.advanceTimersByTimeAsync(5000);
      await expect(timedOut).resolves.toBe(false);

      mockGetPerpPermission.mockResolvedValueOnce({ has_permission: false });
      await expect(ensureCurrentPerpPermission(ACCOUNT_A)).resolves.toBe(false);

      older.resolve({ has_permission: true });
      await jest.advanceTimersByTimeAsync(0);
      expect(perpsStore.getState().hasPermission).toBe(false);
      expect(hasCurrentPerpPermission()).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
