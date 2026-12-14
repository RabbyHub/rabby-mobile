import type { StackActions } from '@react-navigation/native';

import type { RegressionScenarioCommand } from '@/devtools/regressionScenarios/contracts';
import { RootNames } from '@/constant/layout';
import type { DbSyncWritePolicyOverride } from '@/databases/sync/_task';
import type { CurrentKeychainVersion } from '@/hooks/appSettings';
import type { HomeChromeBridgeMode } from '@/screens/Home/debugHomeChromeBridge';
import type { PagerOffsetStrategy } from '@/screens/Home/pagerOffsetStrategy';
import type { RabbyGoTarget } from '@/utils/universalLinkOpenHome';

/**
 * Non-production automation targets that reuse the existing `_cmd` entry
 * instead of shipping another debug route.
 */
export type DebugOpenTarget =
  | RabbyGoTarget
  | 'tokenDetail'
  | 'tokenMarketDetail'
  | 'chainLoading'
  | 'singleHome'
  | 'homeAssets'
  | 'approvals'
  | 'importSecret'
  | 'importMethods'
  | 'importHardware'
  | 'importWatch'
  | 'importSafe'
  | 'selectAddMethod'
  | 'moreImportMethods'
  | 'restoreRabbyWallet';

export type DebugDeeplinkAction = {
  type:
    | 'open-testkit-screen'
    | 'clear-app-cache'
    | 'debug-sync-all-history'
    | 'debug-db-sync-policy'
    | 'debug-lending'
    | 'debug-open-target'
    | 'debug-create-address'
    | 'debug-open-hd-address'
    | 'debug-set-language'
    | 'debug-open-screen'
    | 'debug-import-private-key'
    | 'debug-dump-route'
    | 'debug-export-history'
    | 'debug-open-modal'
    | 'debug-inject-approval'
    | 'debug-dump-approval'
    | 'debug-capture-requests'
    | 'debug-disconnect-dapp'
    | 'debug-set-current-account'
    | 'debug-dapp-eval'
    | 'debug-browser-tabs'
    | 'debug-biometrics'
    | 'debug-set-clipboard'
    | 'debug-open-bridge-detail'
    | 'debug-open-history-local-detail'
    | 'debug-cloud-availability'
    | 'debug-render-audit'
    | 'toggle-pager-offset-sampling'
    | 'toggle-home-chrome-bridge'
    | 'debug-import-test-accounts'
    | 'regression-scenario';
  target?: RabbyGoTarget;
  testkitScreen?:
    | typeof RootNames.DevCapabilityFile
    | typeof RootNames.DevUIAnimatedTextAndView
    | typeof RootNames.DevUIAutoFitTitlePlayground
    | typeof RootNames.DevUISafeSvgMedia
    | typeof RootNames.DebugLogViewer
    | typeof RootNames.StartupPerformanceLogViewer
    | typeof RootNames.DevDataSQLite
    | typeof RootNames.DevDataKeychain
    | typeof RootNames.DevSwitches;
  testkitParams?: {
    tab?: 'overview' | 'debug';
    appLaunchLock?: boolean;
    sensitiveSceneProtection?: boolean;
    keychainVersion?: CurrentKeychainVersion;
  };
  debugDbSyncPolicy?: {
    resetWritePolicyOverride?: boolean;
    writePolicyOverride?: DbSyncWritePolicyOverride;
  };
  debugLending?: {
    action: 'open' | 'refresh' | 'probe';
    market?: string;
  };
  debugOpenTarget?: DebugOpenTarget;
  debugOpenTargetChain?: string;
  debugOpenTargetTab?: 'seedPhrase' | 'privateKey';
  /** Non-production only: force the app language, e.g. `pt-BR`. */
  debugLanguage?: string;
  /** Non-production only: override cloud backup availability (null = auto). */
  debugCloudAvailability?: boolean | null;
  /** Non-production only: render-activity audit window/controls. */
  debugRenderAuditAction?:
    | 'reset'
    | 'dump'
    | 'idle'
    | 'window-start'
    | 'window-end';
  debugRenderAuditLabel?: string;
  debugRenderAuditSettleMs?: number;
  debugRenderAuditDurationMs?: number;
  debugRenderAuditQuietMs?: number;
  debugRenderAuditMaxSettleMs?: number;
  debugRenderAuditRequireCycles?: boolean;
  debugRenderAuditCycleLabel?: string;
  /** Non-production only: address seeded by `debug-create-address`. */
  debugAddress?: string;
  /**
   * Non-production only: import private-key accounts through the same API the
   * Import Private Key screen calls, after unlocking with the test password.
   */
  debugPrivateKeyImport?: {
    keys: string[];
    password?: string;
  };
  /** Non-production only: dump the current route's params to the sandbox. */
  debugDumpRoute?: {
    name?: string;
  };
  /** Non-production only: export an address's API history to the sandbox. */
  debugExportHistory?: {
    address?: string;
    chain?: string;
    days?: number;
    pages?: number;
    name?: string;
  };
  /** Non-production only: dump the current approval request to the sandbox. */
  debugDumpApproval?: {
    name?: string;
  };
  /** Non-production only: toggle raw provider-request capture. */
  debugCaptureRequests?: {
    on?: boolean;
    allowAnyApproval?: boolean;
  };
  /** Non-production only: disconnect a dapp origin (broadcasts accountsChanged). */
  debugDisconnectDapp?: {
    origin?: string;
  };
  /** Non-production only: switch the app's current account by address. */
  debugSetCurrentAccount?: {
    address?: string;
  };
  /** Non-production only: inject JavaScript into the active dapp webview. */
  debugDappEval?: {
    code?: string;
  };
  /** Non-production only: list/activate/close dapp browser tabs. */
  debugBrowserTabs?: {
    action?: 'list' | 'activate' | 'close-all';
    match?: string;
  };
  /** Non-production only: toggle biometrics auth. */
  debugBiometrics?: {
    on?: boolean;
  };
  /** Non-production only: write text to the device clipboard. */
  debugSetClipboard?: {
    text?: string;
  };
  /** Non-production only: open a global bottom-sheet modal by name. */
  debugOpenModal?: {
    modal?: string;
    props?: Record<string, unknown>;
    list?: boolean;
  };
  /** Non-production only: inject an approval request (SignTx / SignTypedData / ...). */
  debugInjectApproval?: {
    component?: string;
    params?: Record<string, unknown>;
    paramsFile?: string;
    parseFile?: string;
    parseCapture?: string;
    origin?: string;
    approvalType?: string;
  };
  /** Non-production only: open BridgeDetail from a real local+remote record. */
  debugOpenBridgeDetail?: {
    address?: string;
    index?: number;
  };
  /** Non-production only: open HistoryLocalDetail from a real local tx group. */
  debugOpenHistoryLocalDetail?: {
    address?: string;
    index?: number;
    prefer?: 'pending' | 'completed';
    /** Seed a synthetic pending local tx when the local store is empty. */
    seed?: boolean;
  };
  debugChainStatsLoading?: boolean;
  debugChainStatsLoadingForMs?: number;
  debugChainStatsLoadingOff?: boolean;
  /** Screen-level test entry: open any navigator-registered screen. */
  debugOpenScreen?: {
    screen?: string;
    params?: Record<string, unknown>;
    /** Read route params from a dumped fixture instead of inline `params`. */
    paramsFile?: string;
    props?: Record<string, unknown>;
    store?: Record<string, unknown>;
    /** Sticky store patch: re-applied whenever the store's producers write. */
    storePin?: Record<string, unknown>;
    storePinClear?: boolean;
    list?: boolean;
    push?: boolean;
  };
  /** Non-production only: which seed-phrase address `debug-open-hd-address` opens. */
  debugHdAddressPick?: 'first' | 'random';
  /** Non-production only: `undefined` toggles the native pager-offset sampler. */
  pagerOffsetStrategy?: PagerOffsetStrategy;
  /** Non-production only: `undefined` toggles the home chrome sample bridge. */
  debugHomeChromeBridge?: HomeChromeBridgeMode;
  /** Device path of the test-account list read by the import command. */
  debugImportAccountsPath?: string;
  regressionScenarioCommand?: RegressionScenarioCommand | null;
  regressionScenarioError?: string;
};

/** Navigation helpers owned by the universal-link entry point. */
export type DebugDeeplinkContext = {
  runWhenNavigationReady: (run: () => void, actionName: string) => void;
  dispatchWhenNavigationReady: (
    action: ReturnType<typeof StackActions.push>,
    actionName: string,
  ) => void;
  openRabbyGoTarget: (target: RabbyGoTarget) => void | Promise<void>;
};
