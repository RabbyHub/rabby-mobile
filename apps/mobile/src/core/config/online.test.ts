// The online config is a static IIFE snapshot of the production config file:
// importing it must not fetch the network or persist a local cache.
type OnlineConfigModule = typeof import('./online');

function loadOnlineConfig(): OnlineConfigModule {
  let mod: OnlineConfigModule | undefined;
  jest.isolateModules(() => {
    mod = require('./online');
  });
  return mod!;
}

describe('online config', () => {
  it('exposes the production switch defaults as a stable static value', () => {
    const online = loadOnlineConfig();
    const first = online.getOnlineConfig();
    const second = online.getOnlineConfig();

    expect(second).toBe(first);
    expect(first).toMatchObject({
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
  });

  it('derives the worker-thread switch from the static config', () => {
    const online = loadOnlineConfig();

    expect(online.isOnlineWorkerThreadEnabled()).toBe(true);
    expect(
      online.isOnlineWorkerThreadEnabled({
        switches: { '20251226.enable_worker_thread': false },
      }),
    ).toBe(false);
  });
});
