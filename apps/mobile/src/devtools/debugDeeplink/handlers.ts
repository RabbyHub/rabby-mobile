import { StackActions } from '@react-navigation/native';
import RNFS from '@rabby-wallet/react-native-fs';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

import { isNonPublicProductionEnv } from '@/constant';
import { RootNames } from '@/constant/layout';
import {
  isUnlockSessionValid,
  setAppLaunchLockEnabled,
} from '@/core/apis/lock';
import { isKeyringUnlockedSnapshot } from '@/core/serviceApi/keyring';
import { navigateDeprecated, navigationRef } from '@/utils/navigation';
import { findChain, makeTokenFromChain } from '@/utils/chain';
import { dropAppDataSourceAndQuitApp } from '@/databases/imports';
import {
  abortAllSyncTasks,
  clearDbSyncWritePolicyOverride,
  getDbSyncWritePolicyDebugSnapshot,
  setDbSyncWritePolicyOverride,
} from '@/databases/sync/_task';
import { resetUpdateHistoryTime } from '@/hooks/historyTokenDict';
import { handleRegressionScenarioCommand } from '@/devtools/regressionScenarios/runtime';
import { apisHomeTabIndex } from '@/hooks/navigation';
import { getFallbackAccountSnapshot } from '@/core/serviceApi/preference';
import {
  setCurrentKeychainVersion,
  setSensitiveSceneProtectionEnabled,
} from '@/hooks/appSettings';
import { IS_IOS } from '@/core/native/utils';
import RNHelpers from '@/core/native/RNHelpers';
import {
  forceDebugChainStatsFor,
  toggleDebugChainStatsForced,
} from '@/screens/Home/debugChainStats';
import { executeOnUIRuntimeSync } from 'react-native-reanimated';
import { pagerOffsetStrategy } from '@/screens/Home/pagerOffsetStrategy';
import { debugHomeChromeBridge } from '@/screens/Home/debugHomeChromeBridge';
import { apisSingleHome } from '@/screens/Home/hooks/singleHome';

import type { DebugDeeplinkAction, DebugDeeplinkContext } from './types';

const clearAppCacheFromLinkStateRef = {
  running: false,
};

async function clearAppCacheFromLink() {
  if (clearAppCacheFromLinkStateRef.running) {
    return;
  }

  if (!isKeyringUnlockedSnapshot() && !isUnlockSessionValid()) {
    console.warn(
      '[useUniversalLinkOnTop] clear app cache link ignored before unlock',
    );
    return;
  }

  clearAppCacheFromLinkStateRef.running = true;
  try {
    abortAllSyncTasks('clear-app-cache-link');
    resetUpdateHistoryTime();
    await RNFS.clearSafeSvgCache();
    await dropAppDataSourceAndQuitApp({
      exitDelayMs: 300,
    });
  } catch (error) {
    clearAppCacheFromLinkStateRef.running = false;
    console.error('[useUniversalLinkOnTop] clear app cache failed', error);
  }
}

async function applyDebugDbSyncPolicyFromLink(
  policy?: DebugDeeplinkAction['debugDbSyncPolicy'],
) {
  if (!policy) {
    return;
  }

  if (policy.resetWritePolicyOverride) {
    clearDbSyncWritePolicyOverride('all-history');
  }
  if (policy.writePolicyOverride) {
    setDbSyncWritePolicyOverride('all-history', policy.writePolicyOverride);
  }

  console.info('[useUniversalLinkOnTop] debug db sync policy applied', {
    writePolicy: getDbSyncWritePolicyDebugSnapshot('all-history'),
  });
}

async function debugSyncAllHistoryFromLink(
  policy?: DebugDeeplinkAction['debugDbSyncPolicy'],
) {
  await applyDebugDbSyncPolicyFromLink(policy);

  if (!isKeyringUnlockedSnapshot() && !isUnlockSessionValid()) {
    console.warn(
      '[useUniversalLinkOnTop] debug history all-sync link ignored before unlock',
    );
    return;
  }

  try {
    const { debugResetAndSyncAllHistory } = await import(
      '@/databases/debug/historySyncDebug'
    );
    await debugResetAndSyncAllHistory(policy);
  } catch (error) {
    console.error(
      '[useUniversalLinkOnTop] debug history all-sync failed',
      error,
    );
  }
}

export function handleDebugActions(
  payload: DebugDeeplinkAction,
  ctx: DebugDeeplinkContext,
) {
  const {
    runWhenNavigationReady,
    dispatchWhenNavigationReady,
    openRabbyGoTarget,
  } = ctx;
  switch (payload.type) {
    case 'open-testkit-screen':
      if (!payload.testkitScreen) {
        return;
      }
      if (
        isNonPublicProductionEnv &&
        typeof payload.testkitParams?.appLaunchLock === 'boolean'
      ) {
        setAppLaunchLockEnabled(payload.testkitParams.appLaunchLock);
        console.info('[useUniversalLinkOnTop] App Launch Lock set by testkit', {
          enabled: payload.testkitParams.appLaunchLock,
        });
      }
      if (
        isNonPublicProductionEnv &&
        typeof payload.testkitParams?.sensitiveSceneProtection === 'boolean'
      ) {
        setSensitiveSceneProtectionEnabled(
          payload.testkitParams.sensitiveSceneProtection,
        );
        console.info(
          '[useUniversalLinkOnTop] Sensitive Scene Protection set by testkit',
          {
            enabled: payload.testkitParams.sensitiveSceneProtection,
            restartRequired: IS_IOS,
          },
        );
      }
      if (
        isNonPublicProductionEnv &&
        payload.testkitScreen === RootNames.DevDataKeychain &&
        payload.testkitParams?.keychainVersion
      ) {
        const appliedVersion = setCurrentKeychainVersion(
          payload.testkitParams.keychainVersion,
        );
        console.info(
          '[useUniversalLinkOnTop] Keychain version set for next cold start',
          { appliedVersion },
        );
        setTimeout(() => {
          RNHelpers.forceExitApp();
        }, 100);
        return;
      }
      dispatchWhenNavigationReady(
        StackActions.push(RootNames.StackTestkits, {
          screen: payload.testkitScreen,
          params: payload.testkitParams,
        }),
        payload.testkitScreen,
      );
      break;
    case 'clear-app-cache':
      void clearAppCacheFromLink();
      break;
    case 'debug-sync-all-history':
      void debugSyncAllHistoryFromLink(payload.debugDbSyncPolicy);
      break;
    case 'debug-db-sync-policy':
      void applyDebugDbSyncPolicyFromLink(payload.debugDbSyncPolicy);
      break;
    case 'debug-create-address':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          // Same data mutations as the onboarding UI, in the same order: the
          // create-seed-phrase page prepares the wallet, then the
          // set-password / create-address pages submit it (password, keyring,
          // persisted accounts, backup reminder). No direct keyring shortcut.
          const { prepareWalletCreation, completeWalletCreation } =
            await import('@/hooks/address/useSetupWallet');
          const { REGRESSION_DEFAULT_PASSWORD } = await import(
            '@/devtools/regressionScenarios/credentials.nonprod'
          );
          const { default: accountStore } = await import('@/store/account');

          const prepared = await prepareWalletCreation({ mode: 'create' });
          // `PasswordFormValues` differs between stacks; pass the fields the
          // submit path reads and let the call site stay version-agnostic.
          await completeWalletCreation(prepared, {
            password: REGRESSION_DEFAULT_PASSWORD,
            confirmPassword: REGRESSION_DEFAULT_PASSWORD,
            checked: true,
            enableBiometrics: false,
          } as any);
          await accountStore.fetchAccounts({ force: true });
          const { toast } = await import('@/components2024/Toast');
          toast.success(`debug address created: ${prepared.address || ''}`);
          apisHomeTabIndex.setTabIndex(1, true);
          // The startup-KPI runner waits for this marker in logcat.
          console.log(
            `[debug-create-address] done address=${prepared.address || ''}`,
          );
        } catch (error) {
          console.error('[debug-create-address] failed', error);
          const { toast } = await import('@/components2024/Toast');
          toast.show(`create-address failed: ${String(error)}`);
        }
      })();
      break;
    case 'debug-import-test-accounts':
      if (!isNonPublicProductionEnv || !payload.debugImportAccountsPath) {
        return;
      }
      void import('@/devtools/testAccountsImport')
        .then(module =>
          module.runTestAccountsImport({
            path: payload.debugImportAccountsPath!,
          }),
        )
        .catch(error => {
          console.error(
            '[useUniversalLinkOnTop] debug-import-test-accounts failed:',
            error,
          );
        });
      break;
    case 'debug-lending':
      if (!isNonPublicProductionEnv || !payload.debugLending) {
        return;
      }
      void import('@/screens/Lending/debugDeepLink')
        .then(module =>
          module.runNonProductionLendingDebugCommand(payload.debugLending!, {
            openLending: () => {
              dispatchWhenNavigationReady(
                StackActions.push(RootNames.StackTransaction, {
                  screen: RootNames.Lending,
                  params: {
                    dappId: 'aave',
                  },
                }),
                RootNames.Lending,
              );
            },
          }),
        )
        .catch(error => {
          console.error(
            '[useUniversalLinkOnTop] Lending debug command failed',
            {
              command: payload.debugLending,
              error,
            },
          );
        });
      break;
    case 'debug-open-target':
      if (!isNonPublicProductionEnv || !payload.debugOpenTarget) {
        return;
      }
      runWhenNavigationReady(() => {
        if (!navigationRef.getRootState()) {
          return;
        }
        const target = payload.debugOpenTarget!;
        if (target === 'tokenDetail') {
          const chain = findChain({
            serverId: payload.debugOpenTargetChain || 'eth',
          });
          if (!chain) {
            console.warn(
              '[useUniversalLinkOnTop] unknown chain for tokenDetail:',
              payload.debugOpenTargetChain,
            );
            return;
          }
          navigateDeprecated(RootNames.TokenDetail, {
            token: makeTokenFromChain(chain),
            isSingleAddress: true,
          } as any);
          return;
        }
        if (target === 'tokenMarketDetail') {
          const chain = findChain({
            serverId: payload.debugOpenTargetChain || 'eth',
          });
          if (!chain) {
            console.warn(
              '[useUniversalLinkOnTop] unknown chain for tokenMarketDetail:',
              payload.debugOpenTargetChain,
            );
            return;
          }
          navigateDeprecated(RootNames.TokenMarketInfo, {
            token: makeTokenFromChain(chain),
          } as any);
          return;
        }
        // Optional modifier on any debug target: pin the chain projection in
        // its "loading, no chains yet" state before navigating (QA 1157).
        if (payload.debugChainStatsLoadingForMs) {
          forceDebugChainStatsFor(payload.debugChainStatsLoadingForMs);
        } else if (payload.debugChainStatsLoading) {
          toggleDebugChainStatsForced(true);
        } else if (payload.debugChainStatsLoadingOff) {
          toggleDebugChainStatsForced(false);
        }
        if (target === 'homeAssets') {
          apisHomeTabIndex.setTabIndex(1, true);
          return;
        }
        if (target === 'singleHome') {
          const account = getFallbackAccountSnapshot();
          if (!account) {
            return;
          }
          apisSingleHome.navigateToSingleHome(account as any);
          return;
        }
        if (target === 'chainLoading') {
          const forced = toggleDebugChainStatsForced();
          console.log(
            '[debug-open-target] chain selector loading forced:',
            forced,
          );
          return;
        }
        if (target === 'approvals') {
          const account = getFallbackAccountSnapshot();
          if (!account) {
            return;
          }
          navigateDeprecated(RootNames.StackTransaction, {
            screen: RootNames.Approvals,
            params: { account },
          } as any);
          return;
        }
        if (target === 'importSecret') {
          navigateDeprecated(RootNames.ImportSecret, {
            initialTab: payload.debugOpenTargetTab,
          } as any);
          return;
        }
        if (target === 'importHardware') {
          navigateDeprecated(RootNames.StackAddress, {
            screen: RootNames.ImportHardwareAddress,
            params: {},
          } as any);
          return;
        }
        if (target === 'importWatch') {
          navigateDeprecated(RootNames.StackAddress, {
            screen: RootNames.ImportWatchAddress2024,
            params: {},
          } as any);
          return;
        }
        if (target === 'importSafe') {
          navigateDeprecated(RootNames.StackAddress, {
            screen: RootNames.ImportSafeAddress2024,
            params: {},
          } as any);
          return;
        }
        if (target === 'selectAddMethod') {
          navigateDeprecated(RootNames.SelectAddMethod, {} as any);
          return;
        }
        if (target === 'moreImportMethods') {
          navigateDeprecated(RootNames.MoreImportMethods, {} as any);
          return;
        }
        if (target === 'restoreRabbyWallet') {
          navigateDeprecated(RootNames.ImportRabbyWallet, {} as any);
          return;
        }
        if (target === 'importMethods') {
          navigateDeprecated(RootNames.StackAddress, {
            screen: RootNames.ImportMethods,
            params: {},
          } as any);
          return;
        }
        void openRabbyGoTarget(target);
      }, `debug-open-${payload.debugOpenTarget}`);
      break;
    case 'debug-open-screen':
      if (!isNonPublicProductionEnv || !payload.debugOpenScreen) {
        return;
      }
      void import('@/devtools/screenRegistry')
        .then(async module => {
          const request = payload.debugOpenScreen!;
          if (request.list) {
            console.log(
              '[debug-open-screen] registered screens:',
              JSON.stringify(module.listRegisteredScreens()),
            );
            if (!request.screen) {
              return;
            }
          }
          if (!request.screen) {
            return;
          }
          const opened = await module.openScreenForDebug({
            screen: request.screen,
            params: request.params,
            paramsFile: request.paramsFile,
            props: request.props,
            store: request.store,
            storePin: request.storePin,
            storePinClear: request.storePinClear,
            push: request.push,
          });
          console.log(
            `[debug-open-screen] screen=${request.screen} opened=${opened}`,
          );
        })
        .catch(error => {
          console.error('[debug-open-screen] failed', error);
        });
      break;
    case 'debug-cloud-availability':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void import('@/core/utils/cloudBackup').then(
        ({ setDebugCloudAvailabilityOverride }) =>
          setDebugCloudAvailabilityOverride(
            payload.debugCloudAvailability ?? null,
          ),
      );
      break;
    case 'debug-render-audit':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void import('@/core/state/renderActivityAudit').then(audit => {
        const action = payload.debugRenderAuditAction ?? 'dump';
        if (action === 'reset') {
          audit.resetRenderActivityAuditDiagnostics();
          console.info('[render-audit] counters reset');
          return;
        }
        if (action === 'window-start') {
          audit.beginRenderActivityAuditWindow(
            payload.debugRenderAuditLabel || 'render-audit',
          );
          console.info(
            '[render-audit] window started:',
            payload.debugRenderAuditLabel || 'render-audit',
          );
          return;
        }
        if (action === 'window-end') {
          console.info(
            '[render-audit] window result:',
            JSON.stringify(audit.endRenderActivityAuditWindow()),
          );
          return;
        }
        if (action === 'idle') {
          console.info(
            '[render-audit] idle started:',
            payload.debugRenderAuditLabel || 'render-audit',
            'settleMs=',
            payload.debugRenderAuditSettleMs,
            'durationMs=',
            payload.debugRenderAuditDurationMs,
          );
          void audit
            .runRenderActivityAuditIdle({
              label: payload.debugRenderAuditLabel || 'render-audit',
              settleMs: payload.debugRenderAuditSettleMs,
              durationMs: payload.debugRenderAuditDurationMs,
              quietMs: payload.debugRenderAuditQuietMs,
              maxSettleMs: payload.debugRenderAuditMaxSettleMs,
              requireCycles: payload.debugRenderAuditRequireCycles,
              cycleLabel: payload.debugRenderAuditCycleLabel,
            })
            .then(result => {
              console.info(
                '[render-audit] idle result:',
                JSON.stringify(result),
              );
            });
          return;
        }
        console.info(
          '[render-audit] snapshot:',
          JSON.stringify(
            audit.getRenderActivityAuditDiagnosticsSnapshot({
              eventLimit: 0,
            }),
          ),
        );
      });
      break;
    case 'debug-set-language':
      if (!isNonPublicProductionEnv || !payload.debugLanguage) {
        return;
      }
      void import('@/hooks/lang').then(({ setAppLanguage }) =>
        setAppLanguage(payload.debugLanguage!),
      );
      break;
    case 'debug-open-history-local-detail':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [
            { transactionHistoryServiceApi },
            { getSelectedBalanceAddressesSnapshot },
            { naviPush },
            { RootNames },
            { HistoryItemCateType },
            { toast },
          ] = await Promise.all([
            import('@/core/serviceApi/transactionHistory'),
            import('@/store/balance'),
            import('@/utils/navigation'),
            import('@/constant/layout'),
            import('@/types/history'),
            import('@/components2024/Toast'),
          ]);
          const address = (
            payload.debugOpenHistoryLocalDetail?.address ||
            getSelectedBalanceAddressesSnapshot()[0] ||
            ''
          ).toLowerCase();
          if (!address) {
            throw new Error('no address available');
          }
          let { pendings, completeds } =
            await transactionHistoryServiceApi.getList(address);
          if (
            pendings.length === 0 &&
            completeds.length === 0 &&
            payload.debugOpenHistoryLocalDetail?.seed
          ) {
            // A locally-submitted transaction only exists after this install
            // sends something. Seed the real store shape so the screen can be
            // exercised without spending gas; it stays in the local store until
            // the app data is cleared.
            const nonce = Math.floor(Date.now() / 1000) % 100000;
            const random = Math.random().toString(16).slice(2).padEnd(64, '0');
            const seedTx = {
              address,
              chainId: 1,
              nonce,
              rawTx: {
                chainId: 1,
                from: address,
                to: '0x000000000000000000000000000000000000dEaD',
                value: '0x0',
                nonce: `0x${nonce.toString(16)}`,
                gasPrice: '0x3b9aca00',
                gas: '0x5208',
                data: '0x',
              },
              createdAt: Date.now(),
              hash: `0x${random}`,
              reqId: `debug-${Date.now()}`,
              isPending: true,
              gasTokenSymbol: 'ETH',
              gasUSDValue: 0.01,
              gasTokenCount: 0.0001,
            } as never;
            transactionHistoryServiceApi.setStore(draft => [...draft, seedTx]);
            ({ pendings, completeds } =
              await transactionHistoryServiceApi.getList(address));
            console.log(
              '[debug-open-history-local-detail] seeded pending tx',
              JSON.stringify({ address, nonce }),
            );
          }
          const list =
            payload.debugOpenHistoryLocalDetail?.prefer === 'pending'
              ? [...pendings, ...completeds]
              : [...completeds, ...pendings];
          const data = list[payload.debugOpenHistoryLocalDetail?.index ?? 0];
          if (!data) {
            throw new Error(
              `no local tx groups (pending=${pendings.length}, completed=${completeds.length})`,
            );
          }
          naviPush(RootNames.StackTransaction, {
            screen: RootNames.HistoryLocalDetail,
            params: {
              isForMultipleAddress: false,
              data,
              type: HistoryItemCateType.Swap,
              title: 'Transactions',
            },
          });
          console.log(
            '[debug-open-history-local-detail] opened',
            JSON.stringify({
              address,
              pending: pendings.length,
              completed: completeds.length,
              isPending: (data as { isPending?: boolean }).isPending,
            }),
          );
        } catch (error) {
          console.warn('[debug-open-history-local-detail] failed', error);
          const { toast } = await import('@/components2024/Toast');
          toast.show(`open-history-local-detail failed: ${String(error)}`);
        }
      })();
      break;
    case 'debug-open-bridge-detail':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [
            { transactionHistoryServiceApi },
            { getSelectedBalanceAddressesSnapshot },
            { openapi },
            bridgeHistoryUtils,
            { openBridgeDetail },
            { toast },
          ] = await Promise.all([
            import('@/core/serviceApi/transactionHistory'),
            import('@/store/balance'),
            import('@/core/request'),
            import('@/screens/Transaction/utils/bridgeHistory'),
            import('@/screens/Bridge/utils/navigation'),
            import('@/components2024/Toast'),
          ]);

          const address = (
            payload.debugOpenBridgeDetail?.address ||
            getSelectedBalanceAddressesSnapshot()[0] ||
            ''
          ).toLowerCase();
          if (!address) {
            throw new Error('no address available');
          }
          const locals = (await transactionHistoryServiceApi.getBridgeTxHistory(
            address,
          )) as Array<{
            hash: string;
            fromToken?: { chain?: string };
            fromChainId?: number;
          }>;
          const local = locals[payload.debugOpenBridgeDetail?.index ?? 0];

          // Indexed bridge rows live in the history DB, not in the local
          // pending-tx store; fall back to `cate_id === 'bridge'` rows there.
          let candidates: Array<{ hash: string; chain: string }> = local
            ? [{ hash: local.hash, chain: local.fromToken?.chain || '' }]
            : [];
          if (candidates.length === 0) {
            const { HistoryItemEntity } = await import(
              '@/databases/entities/historyItem'
            );
            const page = await HistoryItemEntity.getHistoryItemsPaginated(
              [address],
              { pageSize: 200 },
            );
            // Bridge rows are not stored with `cate_id === 'bridge'`; the
            // bridge lookup resolves them from the tx id, so probe every recent
            // row and let the bridge API decide which ones are bridges.
            candidates = page.items
              .filter(item => !!item.txHash)
              .slice(0, 100)
              .map(item => ({ hash: item.txHash, chain: item.chain }));
          }
          if (candidates.length === 0) {
            throw new Error(
              `no bridge history rows (local=${locals.length}) for ${address}`,
            );
          }

          // The API caps `from_tx_ids`; probe recent hashes in small batches and
          // stop at the first record that resolves to a bridge.
          const hashes = [
            ...new Set(candidates.map(item => item.hash.toLowerCase())),
          ];
          const BATCH = 10;
          let history: Record<string, unknown> | undefined;
          for (let start = 0; start < hashes.length; start += BATCH) {
            const batch = hashes.slice(start, start + BATCH);
            const { data } = await openapi.request.post<{
              history_list?: Array<Record<string, unknown>>;
            }>('/v1/bridge/history_list_by_tx_ids', {
              from_tx_ids: batch,
            });
            const list = Array.isArray(data?.history_list)
              ? data!.history_list
              : [];
            const found = list.find(item =>
              candidates.some(
                candidate =>
                  bridgeHistoryUtils.bridgeSourceKey(item as never) ===
                  bridgeHistoryUtils.historyTxKey(
                    candidate.chain,
                    candidate.hash,
                  ),
              ),
            );
            if (found) {
              history = found;
              break;
            }
          }
          if (!history) {
            throw new Error(
              `bridge history API returned nothing (candidates=${candidates.length})`,
            );
          }
          openBridgeDetail({
            address,
            history: history as never,
            local: local as never,
          });
          console.log(
            '[debug-open-bridge-detail] opened',
            JSON.stringify({
              address,
              candidates: candidates.length,
              chain: candidates[0]?.chain,
              hasHistory: true,
            }),
          );
        } catch (error) {
          console.warn('[debug-open-bridge-detail] failed', error);
          const { toast } = await import('@/components2024/Toast');
          toast.show(`open-bridge-detail failed: ${String(error)}`);
        }
      })();
      break;
    case 'debug-dump-route':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [{ getLatestNavigationName }, { navigationRef }] =
            await Promise.all([
              import('@/utils/navigation'),
              import('@/utils/navigation'),
            ]);
          const currentRoute = navigationRef.getCurrentRoute();
          const { dumpRouteParams } = await import(
            '@/devtools/screenRegistry/routeFixtures'
          );
          await dumpRouteParams(
            currentRoute?.name || getLatestNavigationName(),
            currentRoute?.params as Record<string, unknown> | undefined,
            payload.debugDumpRoute?.name,
          );
        } catch (error) {
          console.warn(
            '[useUniversalLinkOnTop] debug-dump-route failed',
            error,
          );
        }
      })();
      break;
    case 'debug-export-history':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [
            { openapi },
            { getSelectedBalanceAddressesSnapshot },
            { DocumentDirectoryPath, mkdir, writeFile },
            { txResultToToHistoryDisplayItem },
          ] = await Promise.all([
            import('@/core/request'),
            import('@/store/balance'),
            import('@rabby-wallet/react-native-fs'),
            import('@/utils/transaction'),
          ]);
          const address = (
            payload.debugExportHistory?.address ||
            getSelectedBalanceAddressesSnapshot()[0] ||
            ''
          ).toLowerCase();
          if (!address) {
            throw new Error('no address available');
          }
          const chain = payload.debugExportHistory?.chain;
          const days = payload.debugExportHistory?.days ?? 30;
          const maxPages = payload.debugExportHistory?.pages ?? 10;
          const pageCount = 20;
          const until = Math.floor(Date.now() / 1000) - days * 24 * 60 * 60;
          const historyList: Record<string, any>[] = [];
          const tokenDict: Record<string, any> = {};
          const projectDict: Record<string, any> = {};
          const cateDict: Record<string, any> = {};
          const seen = new Set<string>();
          let startTime = 0;
          for (let page = 0; page < maxPages; page++) {
            const res = (await openapi.listTxHistory({
              id: address,
              ...(chain ? { chain_id: chain } : {}),
              start_time: startTime,
              page_count: pageCount,
            })) as any;
            const list: Record<string, any>[] = res?.history_list ?? [];
            Object.assign(tokenDict, res?.token_dict ?? {});
            Object.assign(projectDict, res?.project_dict ?? {});
            Object.assign(cateDict, res?.cate_dict ?? {});
            for (const item of list) {
              const key = String(item?.id ?? '');
              if (!key || seen.has(key)) {
                continue;
              }
              seen.add(key);
              historyList.push(item);
            }
            const lastItem = list[list.length - 1];
            if (!lastItem?.time_at || lastItem.time_at < until) {
              break;
            }
            if (lastItem.time_at === startTime) {
              break;
            }
            startTime = lastItem.time_at;
            if (list.length < pageCount) {
              break;
            }
          }
          const displayItems = txResultToToHistoryDisplayItem({
            address,
            res: {
              history_list: historyList,
              token_dict: tokenDict,
              project_dict: projectDict,
              cate_dict: cateDict,
            } as any,
            pinedQueue: [],
            customTxItemsMap: {},
            transactions: [],
          });
          const dir = `${DocumentDirectoryPath}/screen-registry-fixtures`;
          await mkdir(dir);
          const fileName = (
            payload.debugExportHistory?.name ||
            `history-export-${address.slice(-6)}`
          )
            .replace(/[^\w.-]/g, '_')
            .slice(0, 80);
          const filePath = `${dir}/${fileName}.json`;
          await writeFile(
            filePath,
            JSON.stringify(
              {
                address,
                chain: chain ?? null,
                days,
                fetchedAt: Date.now(),
                count: displayItems.length,
                items: displayItems,
              },
              null,
              2,
            ),
            'utf8',
          );
          const histogram: Record<string, number> = {};
          for (const item of displayItems) {
            const key = String(
              (item as any)?.history_type ?? item?.historyType ?? 'unknown',
            );
            histogram[key] = (histogram[key] ?? 0) + 1;
          }
          console.log(
            `[debug-export-history] ${displayItems.length} items -> ${fileName}.json`,
            histogram,
          );
        } catch (error) {
          console.warn('[debug-export-history] failed', error);
        }
      })();
      break;
    case 'debug-capture-requests':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { setRequestCaptureEnabled, setAllowAnyApproval } =
            await import('@/devtools/screenRegistry/requestCapture');
          const on = payload.debugCaptureRequests?.on ?? false;
          setRequestCaptureEnabled(on);
          setAllowAnyApproval(
            payload.debugCaptureRequests?.allowAnyApproval ?? false,
          );
          console.log(
            '[debug-capture-requests]',
            on ? 'enabled' : 'disabled',
            'allowAnyApproval=',
            payload.debugCaptureRequests?.allowAnyApproval ?? false,
          );
        } catch (error) {
          console.warn('[debug-capture-requests] failed', error);
        }
      })();
      break;
    case 'debug-set-clipboard':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const text = payload.debugSetClipboard?.text;
          if (!text) {
            throw new Error('missing text');
          }
          const Clipboard = (await import('@react-native-clipboard/clipboard'))
            .default;
          Clipboard.setString(text);
          console.log('[debug-set-clipboard] wrote', text.length, 'chars');
        } catch (error) {
          console.warn('[debug-set-clipboard] failed', error);
        }
      })();
      break;
    case 'debug-biometrics':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { setBiometrics } = await import('@/hooks/biometrics');
          const on = payload.debugBiometrics?.on ?? false;
          setBiometrics(prev => ({ ...prev, authEnabled: on }));
          console.log('[debug-biometrics] authEnabled=', on);
        } catch (error) {
          console.warn('[debug-biometrics] failed', error);
        }
      })();
      break;
    case 'debug-browser-tabs':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { browserApis, getBrowserTabsSnapshot } = await import(
            '@/hooks/browser/useBrowser'
          );
          const action = payload.debugBrowserTabs?.action ?? 'list';
          if (action === 'close-all') {
            browserApis.closeAllTabs();
            console.log('[debug-browser-tabs] closed all');
            return;
          }
          const state = getBrowserTabsSnapshot();
          const summary = state.tabs.map(tab => ({
            id: tab.id,
            url: tab.initialUrl || tab.url,
            isDapp: tab.isDapp,
          }));
          if (action === 'activate') {
            const match = payload.debugBrowserTabs?.match;
            const tab = state.tabs.find(item =>
              String(item.initialUrl || item.url || '').includes(match || ''),
            );
            if (!tab) {
              console.warn('[debug-browser-tabs] no match', match, summary);
              return;
            }
            browserApis.switchToTab(tab.id);
            console.log('[debug-browser-tabs] activated', tab.id, summary);
            return;
          }
          console.log(
            '[debug-browser-tabs] active=',
            state.activeTabId,
            summary,
          );
        } catch (error) {
          console.warn('[debug-browser-tabs] failed', error);
        }
      })();
      break;
    case 'debug-dapp-eval':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { emitBrowserEval } = await import(
            '@/devtools/screenRegistry/browserEval'
          );
          const code = payload.debugDappEval?.code;
          if (!code) {
            throw new Error('missing code');
          }
          emitBrowserEval(code);
          console.log('[debug-dapp-eval] dispatched');
        } catch (error) {
          console.warn('[debug-dapp-eval] failed', error);
        }
      })();
      break;
    case 'debug-set-current-account':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [{ getAllAccountsToDisplay }, { setCurrentAccount }] =
            await Promise.all([
              import('@/core/apis/account'),
              import('@/core/serviceApi/preference'),
            ]);
          const input = (payload.debugSetCurrentAccount?.address || '')
            .toLowerCase()
            .trim();
          if (!input) {
            throw new Error('missing address');
          }
          const accounts = await getAllAccountsToDisplay();
          const match = accounts.find(account => {
            const address = String(account.address || '').toLowerCase();
            if (address === input) {
              return true;
            }
            const [prefix, suffix] = input.split('...');
            return Boolean(
              prefix &&
                suffix &&
                address.startsWith(prefix) &&
                address.endsWith(suffix),
            );
          });
          if (!match) {
            console.warn(
              '[debug-set-current-account] available',
              accounts
                .map(account => `${account.address}:${account.brandName}`)
                .join(', '),
            );
            throw new Error(`account not found: ${input}`);
          }
          await setCurrentAccount(match as any);
          console.log(
            '[debug-set-current-account] set',
            match.address,
            match.brandName,
          );
        } catch (error) {
          console.warn('[debug-set-current-account] failed', error);
        }
      })();
      break;
    case 'debug-disconnect-dapp':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { removeDapp } = await import('@/core/apis/dapp');
          const origin = payload.debugDisconnectDapp?.origin;
          if (!origin) {
            throw new Error('missing origin');
          }
          await removeDapp(origin);
          console.log('[debug-disconnect-dapp] removed', origin);
        } catch (error) {
          console.warn('[debug-disconnect-dapp] failed', error);
        }
      })();
      break;
    case 'debug-dump-approval':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [
            { notificationServiceApi },
            { DocumentDirectoryPath, mkdir, writeFile },
          ] = await Promise.all([
            import('@/core/serviceApi/notification'),
            import('@rabby-wallet/react-native-fs'),
          ]);
          const approval = await notificationServiceApi.getApproval();
          if (!approval) {
            console.warn('[debug-dump-approval] no current approval');
            return;
          }
          const data = (approval as any).data;
          const name = (
            payload.debugDumpApproval?.name ||
            `approval-${data?.approvalComponent || 'unknown'}`
          )
            .replace(/[^\w.-]/g, '_')
            .slice(0, 80);
          const dir = `${DocumentDirectoryPath}/screen-registry-fixtures`;
          await mkdir(dir);
          await writeFile(
            `${dir}/${name}.json`,
            JSON.stringify(
              {
                capturedAt: Date.now(),
                approvalComponent: data?.approvalComponent,
                origin: data?.origin,
                approvalType: data?.approvalType,
                params: data?.params,
              },
              null,
              2,
            ),
            'utf8',
          );
          console.log(
            '[debug-dump-approval] wrote',
            name,
            data?.approvalComponent,
            data?.origin,
          );
        } catch (error) {
          console.warn('[debug-dump-approval] failed', error);
        }
      })();
      break;
    case 'debug-open-modal':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const { createGlobalBottomSheetModal2024 } = await import(
            '@/components2024/GlobalBottomSheetModal'
          );
          const { MODAL_CONFIGS } = await import(
            '@/components2024/GlobalBottomSheetModal/utils'
          );
          if (payload.debugOpenModal?.list) {
            const list = Object.entries(MODAL_CONFIGS).map(
              ([modalName, cfg]) => ({
                name: modalName,
                snapPoints: (cfg as any)?.snapPoints,
              }),
            );
            console.log(
              `[debug-open-modal] ${list.length} modals`,
              list.map(item => item.name).join(', '),
            );
            const { DocumentDirectoryPath, mkdir, writeFile } = await import(
              '@rabby-wallet/react-native-fs'
            );
            const dir = `${DocumentDirectoryPath}/screen-registry-fixtures`;
            await mkdir(dir);
            await writeFile(
              `${dir}/modals.json`,
              JSON.stringify(list, null, 2),
              'utf8',
            );
            return;
          }
          const name = payload.debugOpenModal?.modal;
          if (!name) {
            throw new Error('missing modal name');
          }
          if (!(name in MODAL_CONFIGS)) {
            console.warn(
              '[debug-open-modal] unknown modal',
              name,
              'available:',
              Object.keys(MODAL_CONFIGS).join(', '),
            );
            return;
          }
          const id = createGlobalBottomSheetModal2024({
            name: name as any,
            ...(payload.debugOpenModal?.props ?? {}),
          });
          console.log('[debug-open-modal] opened', name, id);
        } catch (error) {
          console.warn('[debug-open-modal] failed', error);
        }
      })();
      break;
    case 'debug-inject-approval':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void (async () => {
        try {
          const [
            { notificationServiceApi, unlockNotificationSync },
            { getFallbackAccountSnapshot },
            { getSelectedBalanceAddressesSnapshot },
            { INTERNAL_REQUEST_ORIGIN },
            { readRouteFixture, getRouteFixturePath },
            { readFile },
            {
              setApprovalParseOverride,
              clearApprovalParseOverride,
              setApprovalParseCapture,
            },
          ] = await Promise.all([
            import('@/core/serviceApi/notification'),
            import('@/core/serviceApi/preference'),
            import('@/store/balance'),
            import('@/constant'),
            import('@/devtools/screenRegistry/routeFixtures'),
            import('@rabby-wallet/react-native-fs'),
            import('@/devtools/screenRegistry/approvalParseOverride'),
          ]);
          const fallbackAccount = getFallbackAccountSnapshot();
          const address = (
            (payload.debugInjectApproval as any)?.address ||
            fallbackAccount?.address ||
            getSelectedBalanceAddressesSnapshot()[0] ||
            ''
          ).toLowerCase();
          if (!address) {
            throw new Error('no account available');
          }
          const account = fallbackAccount || {
            address,
            type: 'Simple Key Pair',
            brandName: 'Simple Key Pair',
            aliasName: '',
          };
          let params = payload.debugInjectApproval?.params as
            | Record<string, unknown>
            | undefined;
          if (!params && payload.debugInjectApproval?.paramsFile) {
            params = await readRouteFixture(
              payload.debugInjectApproval.paramsFile,
            );
          }
          if (!params) {
            const component =
              payload.debugInjectApproval?.component ?? 'SignTx';
            const session = { origin: INTERNAL_REQUEST_ORIGIN };
            if (component === 'SignText') {
              // "Hello, Rabby!" as hex; SignText decodes hex2Text(data[0]).
              params = {
                data: ['0x48656c6c6f2c20526162627921', address],
                session,
                requestContext: { chainId: 1 },
              };
            } else if (component === 'SignTypedData') {
              const typedData = {
                types: {
                  EIP712Domain: [
                    { name: 'name', type: 'string' },
                    { name: 'version', type: 'string' },
                    { name: 'chainId', type: 'uint256' },
                    { name: 'verifyingContract', type: 'address' },
                  ],
                  Person: [
                    { name: 'name', type: 'string' },
                    { name: 'wallet', type: 'address' },
                  ],
                  Mail: [
                    { name: 'from', type: 'Person' },
                    { name: 'to', type: 'Person' },
                    { name: 'contents', type: 'string' },
                  ],
                },
                primaryType: 'Mail',
                domain: {
                  name: 'Rabby Debug',
                  version: '1',
                  chainId: 1,
                  verifyingContract:
                    '0x0000000000000000000000000000000000000000',
                },
                message: {
                  from: { name: 'Alice', wallet: address },
                  to: { name: 'Bob', wallet: address },
                  contents: 'Hello from the debug harness',
                },
              };
              params = {
                data: [address, JSON.stringify(typedData)],
                session,
                method: 'eth_signTypedData_v4',
                requestContext: { chainId: 1 },
              };
            } else if (component === 'Connect') {
              params = {
                icon: 'https://app.uniswap.org/favicon.png',
                origin: 'https://app.uniswap.org',
              };
            } else if (component === 'AddChain') {
              params = {
                data: [
                  {
                    chainId: '0x1',
                    chainName: 'Rabby Debug Chain',
                    rpcUrls: ['https://eth.llamarpc.com'],
                    nativeCurrency: {
                      name: 'Ether',
                      symbol: 'ETH',
                      decimals: 18,
                    },
                    blockExplorerUrls: ['https://etherscan.io'],
                  },
                ],
                session,
              };
            } else if (component === 'AddAsset') {
              params = {
                data: {
                  type: 'ERC20',
                  options: {
                    address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
                    symbol: 'USDT',
                    decimals: 6,
                    image: '',
                  },
                },
                session,
                requestContext: { chainId: 1 },
              };
            } else {
              params = {
                data: [
                  {
                    from: address,
                    to: '0x000000000000000000000000000000000000dEaD',
                    value: '0x0',
                    data: '0x',
                    chainId: 1,
                    gas: '0x5208',
                    gasPrice: '0x3b9aca00',
                  },
                ],
                session,
                requestContext: { chainId: 1 },
              };
            }
          }
          if (payload.debugInjectApproval?.parseFile) {
            const raw = await readFile(
              getRouteFixturePath(payload.debugInjectApproval.parseFile),
              'utf8',
            );
            const parsed = JSON.parse(raw);
            setApprovalParseOverride({
              typedDataKey: parsed.typedDataKey,
              response: parsed.response,
            });
            console.log(
              '[debug-inject-approval] parse override set',
              payload.debugInjectApproval.parseFile,
            );
          } else {
            clearApprovalParseOverride();
          }
          if (payload.debugInjectApproval?.parseCapture) {
            setApprovalParseCapture(payload.debugInjectApproval.parseCapture);
          }
          // Recover from a stale modal handle left by a previous dismissal.
          try {
            await notificationServiceApi.clear();
          } catch {
            // ignore
          }
          // The notification service locks itself when a window opens and only
          // the rpc flow unlocks it. A direct injection must do the same.
          unlockNotificationSync();
          const result = await notificationServiceApi.requestApproval({
            approvalComponent:
              payload.debugInjectApproval?.component ?? 'SignTx',
            params,
            account: account as any,
            origin:
              payload.debugInjectApproval?.origin ?? INTERNAL_REQUEST_ORIGIN,
            approvalType:
              payload.debugInjectApproval?.approvalType ??
              payload.debugInjectApproval?.component ??
              'SignTx',
          } as any);
          unlockNotificationSync();
          console.log('[debug-inject-approval] resolved', result);
        } catch (error) {
          try {
            const { unlockNotificationSync: unlock } = await import(
              '@/core/serviceApi/notification'
            );
            unlock();
          } catch {
            // ignore
          }
          console.warn('[debug-inject-approval] failed', error);
        }
      })();
      break;
    case 'debug-import-private-key':
      if (
        !isNonPublicProductionEnv ||
        !payload.debugPrivateKeyImport?.keys.length
      ) {
        return;
      }
      void (async () => {
        const imported: Array<{ address: string; label?: string }> = [];
        try {
          const [{ verifyPasswordOrUnlock }, { importPrivateKey }, { toast }] =
            await Promise.all([
              import('@/core/apis/lock'),
              import('@/core/apis/privateKey'),
              import('@/components2024/Toast'),
            ]);
          const { REGRESSION_DEFAULT_PASSWORD } = await import(
            '@/devtools/regressionScenarios/credentials.nonprod'
          );
          // The import API is guarded by ensureWalletUnlocked(); unlocking with
          // the regression password first keeps the flow headless.
          await verifyPasswordOrUnlock(
            payload.debugPrivateKeyImport!.password ||
              REGRESSION_DEFAULT_PASSWORD,
          );
          for (const key of payload.debugPrivateKeyImport!.keys) {
            const accounts = await importPrivateKey(key);
            const address = accounts?.[0]?.address || '';
            imported.push({ address });
            console.log('[debug-import-private-key] imported', address);
          }
          toast.success(
            `debug import: ${imported.length} private-key account(s)`,
          );
        } catch (error) {
          console.warn(
            '[useUniversalLinkOnTop] debug-import-private-key failed',
            imported.length,
            String(error),
          );
          const { toast } = await import('@/components2024/Toast');
          toast.show(
            `import-private-key failed after ${imported.length}: ${String(
              error,
            )}`,
          );
        }
      })();
      break;
    case 'debug-open-hd-address':
      if (!isNonPublicProductionEnv) {
        return;
      }
      void import('@/core/apis/address').then(async ({ getAllAccounts }) => {
        const accounts = await getAllAccounts();
        const hdAccounts = accounts.filter(
          account => account.type === KEYRING_TYPE.HdKeyring,
        );
        if (!hdAccounts.length) {
          console.warn('[useUniversalLinkOnTop] no seed-phrase address found');
          return;
        }
        const target =
          payload.debugHdAddressPick === 'random'
            ? hdAccounts[Math.floor(Math.random() * hdAccounts.length)]
            : hdAccounts[0];

        navigateDeprecated(RootNames.StackAddress, {
          screen: RootNames.AddressDetail,
          params: {
            address: target.address,
            type: target.type,
            brandName: target.brandName,
          },
        } as any);
      });
      break;
    case 'toggle-pager-offset-sampling':
      if (!isNonPublicProductionEnv) {
        return;
      }
      if (payload.pagerOffsetStrategy) {
        pagerOffsetStrategy.set(payload.pagerOffsetStrategy);
      } else {
        pagerOffsetStrategy.toggle();
      }
      console.log('[pager-offset-strategy] mode:', pagerOffsetStrategy.mode);
      if (__DEV__) {
        // The getter lives on the Reanimated UI runtime, so probe it there.
        setTimeout(() => {
          try {
            const probe = executeOnUIRuntimeSync(() => {
              'worklet';
              const hasOffset =
                typeof (global as any).__pagerOffset === 'function';
              const hasPages =
                typeof (global as any).__pagerOffsetPages === 'function';
              return hasOffset && hasPages
                ? `offset=${(global as any).__pagerOffset()} pages=${(
                    global as any
                  ).__pagerOffsetPages()}`
                : `missing offset=${hasOffset} pages=${hasPages}`;
            })();
            console.log('[pager-offset-strategy] ui-runtime bridge:', probe);
          } catch (error) {
            console.warn('[pager-offset-strategy] probe failed:', error);
          }
        }, 1500);
      }
      break;
    case 'toggle-home-chrome-bridge':
      if (!isNonPublicProductionEnv) {
        return;
      }
      if (payload.debugHomeChromeBridge) {
        debugHomeChromeBridge.set(payload.debugHomeChromeBridge);
      } else {
        debugHomeChromeBridge.toggle();
      }
      console.log(
        '[debug-home-chrome-bridge] mode:',
        debugHomeChromeBridge.mode,
        'legacy:',
        debugHomeChromeBridge.legacy,
      );
      break;
    case 'regression-scenario':
      handleRegressionScenarioCommand(
        payload.regressionScenarioCommand ?? null,
        payload.regressionScenarioError,
      );
      break;
  }
}
