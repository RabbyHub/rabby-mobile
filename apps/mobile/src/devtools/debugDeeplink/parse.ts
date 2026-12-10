import { urlUtils } from '@rabby-wallet/base-utils';

import { isNonPublicProductionEnv } from '@/constant';
import { RootNames } from '@/constant/layout';
import { UL_MATCH_PREFIX } from '@/constant/universalLink';
import { parseKeychainVersionDeepLinkValue } from '@/core/apis/keychainVersionShared';
import type { HomeChromeBridgeMode } from '@/screens/Home/debugHomeChromeBridge';
import type { PagerOffsetStrategy } from '@/screens/Home/pagerOffsetStrategy';

import type { DbSyncWritePolicyOverride } from '@/databases/sync/_task';

import type { DebugDeeplinkAction, DebugOpenTarget } from './types';

const NON_PRODUCTION_TESTKIT_SCREENS = {
  DevCapabilityFile: RootNames.DevCapabilityFile,
  DevUIAnimatedTextAndView: RootNames.DevUIAnimatedTextAndView,
  DevUIAutoFitTitlePlayground: RootNames.DevUIAutoFitTitlePlayground,
  DevUISafeSvgMedia: RootNames.DevUISafeSvgMedia,
  DebugLogViewer: RootNames.DebugLogViewer,
  StartupPerformanceLogViewer: RootNames.StartupPerformanceLogViewer,
  DevDataSQLite: RootNames.DevDataSQLite,
  DevDataKeychain: RootNames.DevDataKeychain,
  DevSwitches: RootNames.DevSwitches,
} as const;

function getRabbyGoTarget(
  urlInfo: NonNullable<ReturnType<typeof urlUtils.safeParseURL>>,
) {
  if (urlInfo.protocol === 'rabby:') {
    return urlInfo.hostname || urlInfo.pathname.replace(/^\/+/, '');
  }

  if (!urlInfo.pathname.startsWith(UL_MATCH_PREFIX)) {
    return '';
  }

  return urlInfo.pathname
    .slice(UL_MATCH_PREFIX.length)
    .replace(/^\/+/, '')
    .split('/')[0];
}

function parseNonProductionTestkitLink(appLink: string) {
  if (!isNonPublicProductionEnv) {
    return null;
  }

  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo) {
    return null;
  }

  const target = getRabbyGoTarget(urlInfo);
  const rabbyGoCmd = urlInfo.searchParams.get('_cmd');
  if (target !== 'testkit' && rabbyGoCmd !== 'open-testkit') {
    return null;
  }

  const screenRaw = urlInfo.searchParams.get('screen') || 'DevCapabilityFile';
  const screen =
    NON_PRODUCTION_TESTKIT_SCREENS[
      screenRaw as keyof typeof NON_PRODUCTION_TESTKIT_SCREENS
    ];
  if (!screen) {
    console.warn('[useUniversalLinkOnTop] Unknown testkit screen:', screenRaw);
    return null;
  }

  const tabRaw = urlInfo.searchParams.get('tab');
  const appLaunchLockRaw = urlInfo.searchParams.get('appLaunchLock');
  const appLaunchLock =
    appLaunchLockRaw === 'enabled'
      ? true
      : appLaunchLockRaw === 'disabled'
      ? false
      : undefined;
  const sensitiveSceneProtectionRaw = urlInfo.searchParams.get(
    'sensitiveSceneProtection',
  );
  const sensitiveSceneProtection =
    sensitiveSceneProtectionRaw === 'enabled'
      ? true
      : sensitiveSceneProtectionRaw === 'disabled'
      ? false
      : undefined;
  const keychainVersion = parseKeychainVersionDeepLinkValue(
    urlInfo.searchParams.get('keychainVersion'),
  );

  return {
    type: 'open-testkit-screen',
    testkitScreen: screen,
    testkitParams:
      tabRaw === 'debug' ||
      tabRaw === 'overview' ||
      appLaunchLock !== undefined ||
      sensitiveSceneProtection !== undefined ||
      keychainVersion !== null
        ? {
            ...(tabRaw === 'debug' || tabRaw === 'overview'
              ? { tab: tabRaw }
              : {}),
            ...(appLaunchLock !== undefined ? { appLaunchLock } : {}),
            ...(sensitiveSceneProtection !== undefined
              ? { sensitiveSceneProtection }
              : {}),
            ...(keychainVersion ? { keychainVersion } : {}),
          }
        : undefined,
  } satisfies DebugDeeplinkAction;
}

function parseBooleanParam(value: string | null) {
  if (!value) {
    return false;
  }

  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function parseIntegerParam(
  params: URLSearchParams,
  keys: string[],
  options: {
    min: number;
    max: number;
  },
) {
  for (const key of keys) {
    const raw = params.get(key);
    if (!raw) {
      continue;
    }

    const value = Number(raw);
    if (!Number.isFinite(value)) {
      console.warn('[useUniversalLinkOnTop] Invalid integer param:', {
        key,
        raw,
      });
      continue;
    }

    const normalized = Math.trunc(value);
    if (normalized < options.min || normalized > options.max) {
      console.warn('[useUniversalLinkOnTop] Integer param out of range:', {
        key,
        raw,
        min: options.min,
        max: options.max,
      });
      continue;
    }

    return normalized;
  }

  return undefined;
}

function parseDebugDbSyncPolicyParams(params: URLSearchParams) {
  const writePolicyOverride: DbSyncWritePolicyOverride = {};
  const maxBatchSize = parseIntegerParam(
    params,
    ['batchSize', 'maxBatchSize', 'allHistoryBatchSize'],
    {
      min: 1,
      max: 2000,
    },
  );
  const minDelayBetweenTasks = parseIntegerParam(
    params,
    ['minDelayBetweenTasks', 'minDelay'],
    {
      min: 0,
      max: 60 * 1000,
    },
  );
  const maxDelayBetweenTasks = parseIntegerParam(
    params,
    ['maxDelayBetweenTasks', 'maxDelay', 'delayBetweenTasks'],
    {
      min: 0,
      max: 60 * 1000,
    },
  );

  if (typeof maxBatchSize === 'number') {
    writePolicyOverride.maxBatchSize = maxBatchSize;
  }
  if (typeof minDelayBetweenTasks === 'number') {
    writePolicyOverride.minDelayBetweenTasks = minDelayBetweenTasks;
  }
  if (typeof maxDelayBetweenTasks === 'number') {
    writePolicyOverride.maxDelayBetweenTasks = maxDelayBetweenTasks;
  }

  return {
    resetWritePolicyOverride:
      parseBooleanParam(params.get('resetPolicy')) ||
      parseBooleanParam(params.get('clearPolicy')) ||
      parseBooleanParam(params.get('resetDbSyncPolicy')),
    writePolicyOverride: Object.keys(writePolicyOverride).length
      ? writePolicyOverride
      : undefined,
  };
}

function parseNonProductionMaintenanceLink(appLink: string) {
  if (!isNonPublicProductionEnv) {
    return null;
  }

  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo) {
    return null;
  }

  const target = getRabbyGoTarget(urlInfo);
  const rabbyGoCmd = urlInfo.searchParams.get('_cmd');

  if (
    rabbyGoCmd === 'clear-app-cache' ||
    target === 'clear-app-cache' ||
    (target === 'debug' && rabbyGoCmd === 'clear-cache')
  ) {
    return {
      type: 'clear-app-cache',
    } satisfies DebugDeeplinkAction;
  }

  if (
    rabbyGoCmd === 'debug-sync-all-history' ||
    target === 'debug-sync-all-history'
  ) {
    return {
      type: 'debug-sync-all-history',
      debugDbSyncPolicy: parseDebugDbSyncPolicyParams(urlInfo.searchParams),
    } satisfies DebugDeeplinkAction;
  }

  if (
    rabbyGoCmd === 'debug-db-sync-policy' ||
    target === 'debug-db-sync-policy'
  ) {
    return {
      type: 'debug-db-sync-policy',
      debugDbSyncPolicy: parseDebugDbSyncPolicyParams(urlInfo.searchParams),
    } satisfies DebugDeeplinkAction;
  }

  if (rabbyGoCmd === 'debug-lending' || target === 'debug-lending') {
    const action = urlInfo.searchParams.get('action') || 'open';
    if (!['open', 'refresh', 'probe'].includes(action)) {
      console.warn(
        '[useUniversalLinkOnTop] Unknown Lending debug action:',
        action,
      );
      return null;
    }

    return {
      type: 'debug-lending',
      debugLending: {
        action: action as 'open' | 'refresh' | 'probe',
        market: urlInfo.searchParams.get('market') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: open one of the Rabby Go targets from a scripted
  // build. `open-target` itself is a production action, so device automation
  // must use this `_cmd` instead of reusing it.
  if (rabbyGoCmd === 'debug-open-target' || target === 'debug-open-target') {
    const rawTarget = urlInfo.searchParams.get('target');
    const isRabbyGoTarget =
      rawTarget === 'perps' ||
      rawTarget === 'swap' ||
      rawTarget === 'bridge' ||
      rawTarget === 'home';
    const isDebugScreenTarget =
      rawTarget === 'tokenDetail' ||
      rawTarget === 'tokenMarketDetail' ||
      rawTarget === 'chainLoading' ||
      rawTarget === 'singleHome' ||
      rawTarget === 'homeAssets' ||
      rawTarget === 'approvals' ||
      rawTarget === 'importSecret' ||
      rawTarget === 'importMethods' ||
      rawTarget === 'importHardware' ||
      rawTarget === 'importWatch' ||
      rawTarget === 'importSafe' ||
      rawTarget === 'selectAddMethod' ||
      rawTarget === 'moreImportMethods' ||
      rawTarget === 'restoreRabbyWallet';
    if (!isRabbyGoTarget && !isDebugScreenTarget) {
      console.warn(
        '[useUniversalLinkOnTop] Unknown debug-open-target target:',
        rawTarget,
      );
      return null;
    }

    return {
      type: 'debug-open-target',
      debugOpenTarget: rawTarget as DebugOpenTarget,
      debugOpenTargetChain:
        urlInfo.searchParams.get('chain') || urlInfo.searchParams.get('symbol')
          ? urlInfo.searchParams.get('chain') ||
            urlInfo.searchParams.get('symbol') ||
            undefined
          : undefined,
      debugOpenTargetTab:
        urlInfo.searchParams.get('tab') === 'privateKey'
          ? 'privateKey'
          : 'seedPhrase',
      debugChainStatsLoading:
        urlInfo.searchParams.get('chainLoading') === '1' ||
        urlInfo.searchParams.get('chainLoading') === 'true',
      // `chainLoading=3000` pins for 3s then releases, so the skeleton ->
      // loaded transition can be observed.
      debugChainStatsLoadingForMs: (function () {
        const raw = urlInfo.searchParams.get('chainLoading');
        if (!raw) {
          return undefined;
        }
        const ms = Number(raw);
        return Number.isFinite(ms) && ms > 0 ? ms : undefined;
      })(),
      debugChainStatsLoadingOff:
        urlInfo.searchParams.get('chainLoading') === '0' ||
        urlInfo.searchParams.get('chainLoading') === 'false',
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: open HistoryLocalDetail from the address's local
  // transaction groups (the same `getList` the swap history popup uses).
  // `?_cmd=debug-open-history-local-detail&address=0x..&index=0&prefer=pending`
  if (
    rabbyGoCmd === 'debug-open-history-local-detail' ||
    target === 'debug-open-history-local-detail'
  ) {
    const indexRaw = Number(urlInfo.searchParams.get('index') || '0');
    const preferRaw = urlInfo.searchParams.get('prefer');
    return {
      type: 'debug-open-history-local-detail',
      debugOpenHistoryLocalDetail: {
        address: urlInfo.searchParams.get('address') || undefined,
        index: Number.isFinite(indexRaw)
          ? Math.max(0, Math.trunc(indexRaw))
          : 0,
        prefer: preferRaw === 'pending' ? 'pending' : 'completed',
        seed: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('seed') || '').toLowerCase(),
        ),
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: open BridgeDetail from the address's real bridge
  // history (local record + the openapi bridge record for the same tx id).
  // `?_cmd=debug-open-bridge-detail&address=0x..&index=0`
  if (
    rabbyGoCmd === 'debug-open-bridge-detail' ||
    target === 'debug-open-bridge-detail'
  ) {
    const indexRaw = Number(urlInfo.searchParams.get('index') || '0');
    return {
      type: 'debug-open-bridge-detail',
      debugOpenBridgeDetail: {
        address: urlInfo.searchParams.get('address') || undefined,
        index: Number.isFinite(indexRaw)
          ? Math.max(0, Math.trunc(indexRaw))
          : 0,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: capture the current route params so a real flow can
  // be replayed later through `debug-open-screen&paramsFile=`.
  // `?_cmd=debug-dump-route&name=bridge-detail`
  if (rabbyGoCmd === 'debug-dump-route' || target === 'debug-dump-route') {
    return {
      type: 'debug-dump-route',
      debugDumpRoute: {
        name: urlInfo.searchParams.get('name') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: export an address's API history page by page so the
  // host can turn real items into HistoryDetail fixtures.
  // `?_cmd=debug-export-history&address=0x..&chain=eth&days=90&pages=50`
  if (
    rabbyGoCmd === 'debug-export-history' ||
    target === 'debug-export-history'
  ) {
    const daysRaw = Number(urlInfo.searchParams.get('days') || '30');
    const pagesRaw = Number(urlInfo.searchParams.get('pages') || '10');
    return {
      type: 'debug-export-history',
      debugExportHistory: {
        address: urlInfo.searchParams.get('address') || undefined,
        chain: urlInfo.searchParams.get('chain') || undefined,
        days:
          Number.isFinite(daysRaw) && daysRaw > 0
            ? Math.min(365, Math.trunc(daysRaw))
            : 30,
        pages:
          Number.isFinite(pagesRaw) && pagesRaw > 0
            ? Math.min(200, Math.trunc(pagesRaw))
            : 10,
        name: urlInfo.searchParams.get('name') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: toggle raw provider-request capture.
  // `?_cmd=debug-capture-requests&on=1`
  if (
    rabbyGoCmd === 'debug-capture-requests' ||
    target === 'debug-capture-requests'
  ) {
    return {
      type: 'debug-capture-requests',
      debugCaptureRequests: {
        on: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('on') || '').toLowerCase(),
        ),
        allowAnyApproval: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('allowAnyApproval') || '').toLowerCase(),
        ),
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: write text to the device clipboard.
  // `?_cmd=debug-set-clipboard&text=<urlencoded>`
  if (
    rabbyGoCmd === 'debug-set-clipboard' ||
    target === 'debug-set-clipboard'
  ) {
    return {
      type: 'debug-set-clipboard',
      debugSetClipboard: {
        text: urlInfo.searchParams.get('text') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: toggle biometrics so signing falls back to the
  // dev password. `?_cmd=debug-biometrics&on=0`
  if (rabbyGoCmd === 'debug-biometrics' || target === 'debug-biometrics') {
    return {
      type: 'debug-biometrics',
      debugBiometrics: {
        on: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('on') || '').toLowerCase(),
        ),
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: inspect or switch dapp browser tabs.
  // `?_cmd=debug-browser-tabs&action=list|activate|close-all&match=safe.global`
  if (rabbyGoCmd === 'debug-browser-tabs' || target === 'debug-browser-tabs') {
    const actionRaw = urlInfo.searchParams.get('action') || 'list';
    const action =
      actionRaw === 'activate' || actionRaw === 'close-all'
        ? actionRaw
        : 'list';
    return {
      type: 'debug-browser-tabs',
      debugBrowserTabs: {
        action,
        match: urlInfo.searchParams.get('match') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: run JS in the active dapp webview.
  // `?_cmd=debug-dapp-eval&code=<urlencoded js>`
  if (rabbyGoCmd === 'debug-dapp-eval' || target === 'debug-dapp-eval') {
    return {
      type: 'debug-dapp-eval',
      debugDappEval: {
        code: urlInfo.searchParams.get('code') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: switch the app's current account by exact address or
  // by prefix/suffix match. `?_cmd=debug-set-current-account&address=0x5952..3ee7`
  if (
    rabbyGoCmd === 'debug-set-current-account' ||
    target === 'debug-set-current-account'
  ) {
    return {
      type: 'debug-set-current-account',
      debugSetCurrentAccount: {
        address: urlInfo.searchParams.get('address') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: disconnect a dapp origin so the next connect asks for
  // an account again. `?_cmd=debug-disconnect-dapp&origin=https://opensea.io`
  if (
    rabbyGoCmd === 'debug-disconnect-dapp' ||
    target === 'debug-disconnect-dapp'
  ) {
    return {
      type: 'debug-disconnect-dapp',
      debugDisconnectDapp: {
        origin: urlInfo.searchParams.get('origin') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: dump the current approval request so a real dapp
  // request can be turned into a fixture.
  // `?_cmd=debug-dump-approval&name=opensea-sell`
  if (
    rabbyGoCmd === 'debug-dump-approval' ||
    target === 'debug-dump-approval'
  ) {
    return {
      type: 'debug-dump-approval',
      debugDumpApproval: {
        name: urlInfo.searchParams.get('name') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: open a global bottom-sheet modal by name.
  // `?_cmd=debug-open-modal&modal=SIMPLE_CONFIRM&props={"title":"..."}`
  if (rabbyGoCmd === 'debug-open-modal' || target === 'debug-open-modal') {
    const parseProps = () => {
      const raw = urlInfo.searchParams.get('props');
      if (!raw) {
        return undefined;
      }
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : undefined;
      } catch {
        console.warn('[debug-open-modal] invalid props JSON');
        return undefined;
      }
    };
    return {
      type: 'debug-open-modal',
      debugOpenModal: {
        modal: urlInfo.searchParams.get('modal') || undefined,
        props: parseProps(),
        list: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('list') || '').toLowerCase(),
        ),
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: inject an approval request exactly like the RPC flow.
  // `?_cmd=debug-inject-approval&component=SignTx[&params=<json>|&paramsFile=<name>]`
  if (
    rabbyGoCmd === 'debug-inject-approval' ||
    target === 'debug-inject-approval'
  ) {
    const parseApprovalParams = () => {
      const raw = urlInfo.searchParams.get('params');
      if (!raw) {
        return undefined;
      }
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : undefined;
      } catch {
        console.warn('[debug-inject-approval] invalid params JSON');
        return undefined;
      }
    };
    return {
      type: 'debug-inject-approval',
      debugInjectApproval: {
        component: urlInfo.searchParams.get('component') || undefined,
        params: parseApprovalParams(),
        paramsFile: urlInfo.searchParams.get('paramsFile') || undefined,
        parseFile: urlInfo.searchParams.get('parseFile') || undefined,
        parseCapture: urlInfo.searchParams.get('parseCapture') || undefined,
        origin: urlInfo.searchParams.get('origin') || undefined,
        approvalType: urlInfo.searchParams.get('approvalType') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: open any screen a navigator actually registers,
  // straight from a deeplink. `screen` must exist in the generated registry;
  // the optional JSON `params` / `store` are injected before navigating.
  if (rabbyGoCmd === 'debug-open-screen' || target === 'debug-open-screen') {
    const rawScreen = urlInfo.searchParams.get('screen') || undefined;
    const wantsList = ['1', 'true', 'yes'].includes(
      (urlInfo.searchParams.get('list') || '').toLowerCase(),
    );
    const parseJsonParam = (key: string) => {
      const raw = urlInfo.searchParams.get(key);
      if (!raw) {
        return undefined;
      }
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : undefined;
      } catch {
        console.warn(
          `[useUniversalLinkOnTop] debug-open-screen ignored invalid ${key} JSON`,
        );
        return undefined;
      }
    };

    if (!rawScreen && !wantsList) {
      console.warn(
        '[useUniversalLinkOnTop] debug-open-screen requires ?screen=<id> (or ?list=1)',
      );
      return null;
    }

    return {
      type: 'debug-open-screen',
      debugOpenScreen: {
        screen: rawScreen,
        params: parseJsonParam('params'),
        paramsFile: urlInfo.searchParams.get('paramsFile') || undefined,
        props: parseJsonParam('props'),
        store: parseJsonParam('store'),
        storePin: parseJsonParam('storePin'),
        storePinClear: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('storePinClear') || '').toLowerCase(),
        ),
        list: wantsList,
        push: ['1', 'true', 'yes'].includes(
          (urlInfo.searchParams.get('push') || '').toLowerCase(),
        ),
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: force the UI language so layout bugs that only show up
  // with a long translation (QA 1352) can be reproduced without changing the
  // device settings. `?_cmd=debug-set-language&lang=pt-BR`.
  if (rabbyGoCmd === 'debug-set-language' || target === 'debug-set-language') {
    const lang =
      urlInfo.searchParams.get('lang') || urlInfo.searchParams.get('language');
    if (!lang) {
      console.warn('[useUniversalLinkOnTop] debug-set-language needs ?lang=');
      return null;
    }
    return {
      type: 'debug-set-language',
      debugLanguage: lang,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: seed an empty address so "no assets yet" states can be
  // reproduced without walking the onboarding flow (QA 1197).
  // `?_cmd=debug-create-address&address=0x...`
  if (
    rabbyGoCmd === 'debug-create-address' ||
    target === 'debug-create-address'
  ) {
    const address = urlInfo.searchParams.get('address') || undefined;
    return {
      type: 'debug-create-address',
      debugAddress: address,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: import private-key accounts exactly the way the
  // Import Private Key screen does (unlock, then apiPrivateKey.importPrivateKey),
  // so QA state can be rebuilt without tapping through the UI.
  // `?_cmd=debug-import-private-key&keys=<hex>,<hex>&password=...`
  if (
    rabbyGoCmd === 'debug-import-private-key' ||
    target === 'debug-import-private-key'
  ) {
    const rawKeys =
      urlInfo.searchParams.get('keys') || urlInfo.searchParams.get('key') || '';
    const keys = rawKeys
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);
    if (keys.length === 0) {
      console.warn(
        '[useUniversalLinkOnTop] debug-import-private-key needs ?keys=<hex>[,<hex>]',
      );
      return null;
    }
    return {
      type: 'debug-import-private-key',
      debugPrivateKeyImport: {
        keys,
        password: urlInfo.searchParams.get('password') || undefined,
      },
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: mock cloud (iCloud / Google Drive) availability so the
  // "cloud unavailable" branch can be reproduced on a device.
  // `?_cmd=debug-cloud-availability&value=unavailable|available|auto`
  if (
    rabbyGoCmd === 'debug-cloud-availability' ||
    target === 'debug-cloud-availability'
  ) {
    const rawValue = (urlInfo.searchParams.get('value') || '').toLowerCase();
    const parsed = ['available', '1', 'true', 'on'].includes(rawValue)
      ? true
      : ['unavailable', '0', 'false', 'off'].includes(rawValue)
      ? false
      : null;
    return {
      type: 'debug-cloud-availability',
      debugCloudAvailability: parsed,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: drive the page-level render audit without gestures.
  // `?_cmd=debug-render-audit&action=reset|dump|window-start|window-end|idle&label=swap.page&cycle=swap.quote`
  if (rabbyGoCmd === 'debug-render-audit' || target === 'debug-render-audit') {
    const rawAction = (
      urlInfo.searchParams.get('action') || 'dump'
    ).toLowerCase();
    const action: NonNullable<DebugDeeplinkAction['debugRenderAuditAction']> =
      rawAction === 'reset' ||
      rawAction === 'idle' ||
      rawAction === 'window-start' ||
      rawAction === 'window-end'
        ? rawAction
        : 'dump';
    const readMs = (key: string) => {
      const value = urlInfo.searchParams.get(key);
      if (value === null || value.trim() === '') {
        return undefined;
      }
      const raw = Number(value);
      return Number.isFinite(raw) && raw >= 0 ? raw : undefined;
    };
    return {
      type: 'debug-render-audit',
      debugRenderAuditAction: action,
      debugRenderAuditLabel:
        urlInfo.searchParams.get('label') || 'render-audit',
      debugRenderAuditSettleMs: readMs('settleMs'),
      debugRenderAuditDurationMs: readMs('durationMs'),
      debugRenderAuditQuietMs: readMs('quietMs'),
      debugRenderAuditMaxSettleMs: readMs('maxSettleMs'),
      debugRenderAuditRequireCycles:
        urlInfo.searchParams.get('requireCycles') === '1' ||
        urlInfo.searchParams.get('requireCycles') === 'true',
      debugRenderAuditCycleLabel:
        urlInfo.searchParams.get('cycle') ||
        urlInfo.searchParams.get('cycleLabel') ||
        undefined,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: jump straight to the Wallet Detail page of a
  // seed-phrase address, so a UI check can navigate there without taps.
  // `?_cmd=debug-open-hd-address&pick=first|random` (default `first`).
  if (
    rabbyGoCmd === 'debug-open-hd-address' ||
    target === 'debug-open-hd-address'
  ) {
    const pick = urlInfo.searchParams.get('pick');
    return {
      type: 'debug-open-hd-address',
      debugHdAddressPick: pick === 'random' ? 'random' : 'first',
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: switch the home tab chrome between the JS-side
  // interpolation fallback and the native per-frame pager offset (QA 1396).
  // `?_cmd=toggle-pager-offset-sampling` toggles off <-> pull;
  // `&value=on|push|pull|off` pins one delivery variant.
  if (
    rabbyGoCmd === 'toggle-pager-offset-sampling' ||
    target === 'toggle-pager-offset-sampling'
  ) {
    const raw = (urlInfo.searchParams.get('value') || '').toLowerCase();
    let mode: PagerOffsetStrategy | undefined;
    if (raw === 'push' || raw === 'on' || raw === '1' || raw === 'true') {
      mode = 'push';
    } else if (raw === 'pull') {
      mode = 'pull';
    } else if (raw === 'off' || raw === '0' || raw === 'false') {
      mode = 'off';
    }
    return {
      type: 'toggle-pager-offset-sampling',
      pagerOffsetStrategy: mode,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: A/B the home tab chrome between the #2395 sample
  // bridge and the previous raw sample stream (QA 1414).
  // `?_cmd=toggle-home-chrome-bridge` flips the effective behaviour;
  // `&value=on|off|auto` pins a mode.
  if (
    rabbyGoCmd === 'toggle-home-chrome-bridge' ||
    target === 'toggle-home-chrome-bridge'
  ) {
    const raw = (urlInfo.searchParams.get('value') || '').toLowerCase();
    let mode: HomeChromeBridgeMode | undefined;
    if (raw === 'on' || raw === 'bridge' || raw === '1' || raw === 'true') {
      mode = 'on';
    } else if (
      raw === 'off' ||
      raw === 'legacy' ||
      raw === '0' ||
      raw === 'false'
    ) {
      mode = 'off';
    } else if (raw === 'auto') {
      mode = 'auto';
    }
    return {
      type: 'toggle-home-chrome-bridge',
      debugHomeChromeBridge: mode,
    } satisfies DebugDeeplinkAction;
  }

  // Non-production only: seed the account set the cold-start KPI measures.
  // The list itself is never in the URL - only the device path of the file
  // the runner pushed - so private keys stay out of logcat.
  if (
    rabbyGoCmd === 'debug-import-test-accounts' ||
    target === 'debug-import-test-accounts'
  ) {
    const path =
      urlInfo.searchParams.get('path') || urlInfo.searchParams.get('file');
    if (!path) {
      console.warn(
        '[useUniversalLinkOnTop] debug-import-test-accounts requires ?path=<device file>',
      );
      return null;
    }

    return {
      type: 'debug-import-test-accounts',
      debugImportAccountsPath: path,
    } satisfies DebugDeeplinkAction;
  }

  return null;
}

/**
 * Debug commands are only accepted on the non-production `rabbymock-*`
 * protocol. The legacy `rabbygo-*` scheme stays registered in production for
 * normal wallet links, so debug commands must never be reachable through it.
 */
export function isDebugDeeplinkProtocol(appLink: string) {
  const urlInfo = urlUtils.safeParseURL(appLink);
  return !!urlInfo && urlInfo.protocol.startsWith('rabbymock-');
}

export function parseDebugDeeplink(
  appLink: string,
): DebugDeeplinkAction | null {
  if (!isDebugDeeplinkProtocol(appLink)) {
    return null;
  }

  return (
    parseNonProductionMaintenanceLink(appLink) ||
    parseNonProductionTestkitLink(appLink)
  );
}
