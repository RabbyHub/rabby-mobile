import { APP_FILE_LOGGING_ONLINE_SWITCH } from '@/utils/logging/policy';

export const ONLINE_SWITCH_ENABLE_WORKER_THREAD =
  '20251226.enable_worker_thread' as const;
export const ONLINE_SWITCH_DISABLE_DB_PREPARED_UPSERT_V2 =
  '20260903.disable_db_prepared_upsert_v2' as const;
/**
 * String-valued strategy for how the home chrome consumes the pager offset
 * (QA 1396/1421). The native display-rate sampler is Android-only, so iOS
 * resolves to `off` regardless.
 */
export type PagerOffsetStrategy = 'off' | 'pull' | 'push';
export const ONLINE_STRATEGY_PAGER_OFFSET =
  '20261119.pager_offset_strategy' as const;

type OnlineConfig = {
  ['switches']?: {
    ['20250820.reportSentry_slowQuery']?: boolean;
    ['20250924.android_webview_always_treat_as_reload']?: boolean;
    [ONLINE_SWITCH_ENABLE_WORKER_THREAD]?: boolean;
    /** @deprecated keep it disabled online, or the insertions will be error on old version */
    ['20260105.disable_db_prepared_upsert']?: boolean;
    ['20260116.allow_short_auto_lock_time_on_bootstrap']?: boolean;
    /** @deprecated prepared upsert is enabled by default in current versions */
    ['20260122.enable_db_prepared_upsert']?: boolean;
    [ONLINE_SWITCH_DISABLE_DB_PREPARED_UPSERT_V2]?: boolean;
    [APP_FILE_LOGGING_ONLINE_SWITCH]?: boolean;
  };
  /** Dated string-valued strategies (not booleans). */
  ['strategies']?: {
    [ONLINE_STRATEGY_PAGER_OFFSET]?: PagerOffsetStrategy;
  };
};

/**
 * Local snapshot of the online config.
 *
 * Values mirror the production config file:
 * https://download.rabby.io/downloads/wallet-mobile-config/rabby-mobile.json
 *
 * The app does not fetch or cache this config at runtime; it acts as a
 * code-local behaviour switch. The `OnlineConfig` shape and `getOnlineConfig()`
 * accessor stay in place so a future hosted source can populate it again.
 */
const ONLINE_CONFIG: OnlineConfig = (() => ({
  switches: {
    '20250820.reportSentry_slowQuery': false,
    '20250924.android_webview_always_treat_as_reload': true,
    [ONLINE_SWITCH_ENABLE_WORKER_THREAD]: true,
    '20260105.disable_db_prepared_upsert': true,
    '20260116.allow_short_auto_lock_time_on_bootstrap': false,
    '20260122.enable_db_prepared_upsert': true,
    [ONLINE_SWITCH_DISABLE_DB_PREPARED_UPSERT_V2]: false,
    [APP_FILE_LOGGING_ONLINE_SWITCH]: false,
  },
  strategies: {
    // Pull tracks the pager best on device; `off` falls back to the JS-bridged
    // sample stream.
    [ONLINE_STRATEGY_PAGER_OFFSET]: 'pull',
  },
}))();

export function getOnlineConfig() {
  return ONLINE_CONFIG;
}

export function isOnlineWorkerThreadEnabled(config = ONLINE_CONFIG) {
  return !!config.switches?.[ONLINE_SWITCH_ENABLE_WORKER_THREAD];
}
