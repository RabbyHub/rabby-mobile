// Contract for the remote-config bootstrap: importing the module must stay
// side-effect free, and the initial request must only start from an explicit
// starter. A module-level request used to outlive Jest suites and log after
// teardown, which made Jest exit with code 1 even when every test passed.
const mockAxiosGet = jest.fn();
const mockStorage = new Map<string, string>();

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockAxiosGet(...args),
  },
}));

jest.mock('@/core/storage/mmkvInstances', () => ({
  appMMKV: {
    getString: (key: string) => mockStorage.get(key) ?? null,
    set: (key: string, value: string) => mockStorage.set(key, value),
    delete: (key: string) => mockStorage.delete(key),
  },
}));

type OnlineConfigModule = typeof import('./online');

function loadOnlineConfig(): OnlineConfigModule {
  let mod: OnlineConfigModule | undefined;
  jest.isolateModules(() => {
    mod = require('./online');
  });
  return mod!;
}

beforeEach(() => {
  mockAxiosGet.mockReset();
  mockStorage.clear();
  jest.useRealTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('online config bootstrap', () => {
  it('does not start a network request when the module is imported', () => {
    loadOnlineConfig();

    expect(mockAxiosGet).not.toHaveBeenCalled();
  });

  it('starts the first fetch once on bootstrap and resolves the merged config', async () => {
    mockAxiosGet.mockResolvedValue({
      data: {
        switches: { '20251226.enable_worker_thread': true },
      },
    });
    const online = loadOnlineConfig();

    const first = online.bootstrapOnlineConfig();
    const second = online.bootstrapOnlineConfig();

    expect(second).toBe(first);
    await expect(online.getLatestOnlineConfig()).resolves.toMatchObject({
      switches: { '20251226.enable_worker_thread': true },
    });
    expect(mockAxiosGet).toHaveBeenCalledTimes(1);
  });

  it('keeps the default config and warns when the first fetch fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockAxiosGet.mockRejectedValue(new Error('offline'));
    const online = loadOnlineConfig();

    // Fallback defaults mirror the production rabby-mobile.json switches so a
    // cold start before the config fetch resolves behaves like production.
    await expect(online.getLatestOnlineConfig()).resolves.toMatchObject({
      switches: {
        '20250820.reportSentry_slowQuery': false,
        '20250924.android_webview_always_treat_as_reload': true,
        '20251226.enable_worker_thread': true,
        '20260105.disable_db_prepared_upsert': true,
        '20260116.allow_short_auto_lock_time_on_bootstrap': false,
        '20260122.enable_db_prepared_upsert': true,
        '20260903.disable_db_prepared_upsert_v2': false,
      },
      strategies: { '20261119.pager_offset_strategy': 'pull' },
    });
    expect(warn).toHaveBeenCalledWith('Failed to fetch online config');
    expect(mockAxiosGet).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('starts the initial fetch from startSyncOnlineConfig and keeps syncing', async () => {
    jest.useFakeTimers();
    mockAxiosGet.mockResolvedValue({ data: {} });
    const online = loadOnlineConfig();

    online.startSyncOnlineConfig();
    await Promise.resolve();

    expect(mockAxiosGet).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(5 * 60 * 1e3);
    await Promise.resolve();

    expect(mockAxiosGet).toHaveBeenCalledTimes(2);
  });
});
