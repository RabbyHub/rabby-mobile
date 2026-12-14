import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type {
  CompositeScreenProps,
  NavigatorScreenParams,
  RouteProp,
} from '@react-navigation/native';

import type { Account, KeyringAccountWithAlias } from '@/types/account';
import type { ExecLeg, MemeTarget } from '@/screens/MemeCoin/engine/types';
import {} from '@react-navigation/bottom-tabs';

import type { RootNames } from './constant/layout';
import type { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { Chain, CHAINS_ENUM } from './constant/chains';
import type {
  NFTItem,
  SendAction,
  TokenItem,
  TransferingNFTItem,
} from '@rabby-wallet/rabby-api/dist/types';
import type {
  AbstractPortfolioToken,
  AbstractProject,
} from './screens/Home/types';
import type { DappInfo } from './core/services/dappService';
import type { HistoryDisplayItem } from './types/history';
import type { TransactionGroup } from './core/services/transactionHistory';
import {
  ApprovalSpenderItemToBeRevoked,
  AssetApprovalSpender,
} from './screens/Approvals/useApprovalsPage';
import { HistoryItemCateType } from './types/history';
import type { AddrDescResponse } from '@rabby-wallet/rabby-api/dist/types';
import type { ITokenItem } from './types/assets';

/**
 * Learn more about using TypeScript with React Navigation:
 * https://reactnavigation.org/docs/typescript/
 */

export type SwapBridgeTab = 'swap' | 'bridge';

export type SwapBridgeParams = {
  activeTab?: SwapBridgeTab;
  chainEnum?: CHAINS_ENUM | undefined;
  tokenId?: TokenItem['id'];
  type?: 'Buy' | 'Sell';
  address?: string;
  swapAgain?: boolean;
  swapTokenId?: TokenItem['id'][];
  isSwapToTokenDetail?: boolean;
  isFromSwap?: boolean;
  isFromCopyTrading?: boolean;
  toChainEnum?: CHAINS_ENUM;
  toTokenId?: TokenItem['id'];
};

export type RootStackParamsList = {
  [RootNames.StackRoot]?: NavigatorScreenParams<HomeNavigatorParamsList>;
  [RootNames.StackHomeNonTab]?: NavigatorScreenParams<HomeNonTabNavigatorParamsList>;
  [RootNames.StackGetStarted]?: NavigatorScreenParams<GetStartedNavigatorParamsList>;
  [RootNames.NotFound]?: {};
  [RootNames.Unlock]?: {
    disableAutoTriggerUnlock?: boolean;
    allowCancel?: boolean;
    unlockRequestId?: number;
  };
  SetupWallet?:
    | { seedPhraseVaultId: string }
    | { privateKeyVaultId: string }
    | undefined;
  [RootNames.AccountTransaction]: NavigatorScreenParams<AccountNavigatorParamList>;
  [RootNames.StackSettings]: NavigatorScreenParams<SettingNavigatorParamList>;
  [RootNames.StackTransaction]:
    | (NavigatorScreenParams<TransactionNavigatorParamList> & {
        /** One-shot Android browser handoff; consumed on native appearance. */
        browserPerpsNavigationId?: number;
      })
    | undefined;
  [RootNames.StackAddress]: NavigatorScreenParams<AddressNavigatorParamList>;
  [RootNames.StackDapps]: NavigatorScreenParams<DappsNavigatorParamsList>;
  [RootNames.StackBrowser]: NavigatorScreenParams<BrowserNavigatorParamsList>;
  [RootNames.StackTestkits]: NavigatorScreenParams<TestKitsNavigatorParamsList>;
  [RootNames.NftDetail]: {
    token: NFTItem | TransferingNFTItem | TokenItem | TokenItem[];
    account?: KeyringAccountWithAlias;
    isSingleAddress?: boolean;
  };
  [RootNames.Scanner]?: {
    syncExtension?: boolean;
    /** @description for some scene scan in place, such as scan from modal */
    disableGoBack?: boolean;
  };
  [RootNames.RestoreFromCloud]?: {};
  [RootNames.SingleAddressStack]?: NavigatorScreenParams<SingleAddressNavigatorParamList>;
  [RootNames.SelectImportMethod]?: {};
  [RootNames.ImportRabbyWallet]?: {
    flow?: 'onboarding' | 'in_app';
  };
  [RootNames.ImportSecret]?: {
    /** The secret the entry card promised. When set, the screen is a dedicated
     * page that only accepts that secret; when omitted, the merged page detects
     * the secret from the input. */
    entryType?: 'seedPhrase' | 'privateKey';
    flow?: 'onboarding' | 'in_app';
  };
  [RootNames.SelectAddMethod]?: {};
  [RootNames.MoreImportMethods]?: {};
  [RootNames.Backup]?: {
    address?: string;
    type?: string;
    brandName?: string;
  };
  [RootNames.TokenDetail]: {
    token: ITokenItem;
    fromPortfolio?: boolean;
    needUseCacheToken?: boolean;
    isSingleAddress?: boolean;
    account?: KeyringAccountWithAlias | null;
    rawPortfolios?: AbstractProject[]; // only for single address
    unHold?: boolean;
    isSwapToTokenDetail?: boolean;
    isCustomTestnetToken?: boolean;
    tokenSelectType?: import('@/components/Token/TokenSelectorSheetModal').TokenSelectType;
  };
  [RootNames.TokenMarketInfo]: {
    token: ITokenItem;
    fromPortfolio?: boolean;
    needUseCacheToken?: boolean;
    isSingleAddress?: boolean;
    account?: KeyringAccountWithAlias | null;
    rawPortfolios?: AbstractProject[]; // only for single address
    unHold?: boolean;
    isSwapToTokenDetail?: boolean;
    tokenSelectType?: import('@/components/Token/TokenSelectorSheetModal').TokenSelectType;
  };
};

/**
 * @description we mock modal-like views as a stub navigator, which was implemented
 * based on the react-navigation's bottom tab navigator.
 */
export type HomeNavigatorParamsList = {
  [RootNames.Home]?: {};
  /** @deprecated */
  [RootNames.DappWebViewStubOnHome]?: {
    dappsWebViewFromRoute?:
      | typeof RootNames.Dapps
      | typeof RootNames.FavoriteDapps
      | 'back';
    nextOpenDappInfo?: DappInfo;
  };
};

export type HomeNonTabNavigatorParamsList = {
  [RootNames.Search]?: {};
  [RootNames.Stocks]: undefined;
  [RootNames.Watchlist]?: {};
};

export type DappsNavigatorParamsList = {
  [RootNames.Dapps]?: {};
  [RootNames.FavoriteDapps]?: {};
};

export type BrowserNavigatorParamsList = {
  [RootNames.BrowserScreen]?: {};
  [RootNames.BrowserManageScreen]?: {};
};

type GetStartedNavigatorParamsList = {
  [RootNames.GetStarted]?: {};
};

type TestKitsNavigatorParamsList = {
  [RootNames.DevUIFontShowCase]?: {};
  [RootNames.DevUIFormShowCase]?: {};
  [RootNames.DevUIAccountShowCase]?: {};
  [RootNames.DevUIComponents2024ShowCase]?: {};
  [RootNames.DevUISafeSvgMedia]?: {};
  [RootNames.DevUIScreenContainerShowCase]?: {};
  [RootNames.DevUIDapps]?: {};
  [RootNames.DevDataSQLite]?: {};
  [RootNames.DevWatchAddressFixtureImport]?: {};
  [RootNames.DevDataKeychain]?: {
    keychainVersion?: import('@/core/apis/keychainVersionShared').CurrentKeychainVersion;
  };
  [RootNames.DevDataKeyringVault]?: {};
  [RootNames.DevDataContactService]?: {};
  [RootNames.DevDataWhitelist]?: {};
  [RootNames.DevUIBuiltInPages]?: {};
  [RootNames.DevUIPermissions]?: {};
  [RootNames.DevUIWalletConnect]?: {};
  [RootNames.DevCapabilityFile]?: {
    tab?: 'overview' | 'debug';
  };
  [RootNames.DevSwitches]?: {
    appLaunchLock?: boolean;
  };
  [RootNames.DevScreenInjectionProbe]?: {};
  [RootNames.DevPerf]?: {};
  [RootNames.DebugLogViewer]?: {};
  [RootNames.StartupPerformanceLogViewer]?: {};
  [RootNames.InMemoryLogViewer]?: {};
};

export type AddressNavigatorParamList = {
  [RootNames.AddressList]?: {};
  [RootNames.ReceiveAddressList]?: {
    tokenSymbol?: string;
    chainEnum?: CHAINS_ENUM;
  };
  // [RootNames.MultiAddressHome]?: {};
  [RootNames.CreateNewAddress]?: {
    noSetupPassword?: boolean;
    title?: string;
    isFirstCreate?: boolean;
  };
  [RootNames.SetPassword2024]?: {
    finishGoToScreen:
      | typeof RootNames.CreateSelectMethod
      | typeof RootNames.ImportSuccess2024
      | typeof RootNames.ImportMnemonic2024
      | typeof RootNames.CreateChooseBackup
      | typeof RootNames.ImportPrivateKey2024;
    title?: string;
    hideProgress?: boolean;
    delaySetPassword?: boolean;
    hideBackIcon?: boolean;
    isFirstImportPassword?: boolean;
    isFirstCreate?: boolean;
  };
  [RootNames.ImportSafeAddress2024]?: {};
  [RootNames.ImportWatchAddress2024]?: {};
  [RootNames.CreateSelectMethod]?: {};
  [RootNames.CreateChooseBackup]?: {
    delaySetPassword?: boolean;
    isFirstCreate?: boolean;
  };
  [RootNames.ImportNewAddress]?: {};
  [RootNames.ImportMethods]?: {
    isNotNewUserProc?: boolean; // if has address
    isFromEmptyAddress?: boolean;
  };
  [RootNames.ImportSuccess]?: {
    address: string | string[];
    brandName: string;
    deepLink?: string;
    realBrandName?: string;
    isFirstImport?: boolean;
    isFirstCreate?: boolean;
    type: KEYRING_TYPE;
    supportChainList?: Chain[];
    mnemonicsVaultId?: string;
    keyringId?: number;
    alias?: string;
    isExistedKR?: boolean;
  };
  [RootNames.ImportSuccess2024]?: {
    address: string | string[];
    brandName: string;
    deepLink?: string;
    realBrandName?: string;
    isFirstImport?: boolean;
    isFirstCreate?: boolean;
    type: KEYRING_TYPE;
    supportChainList?: Chain[];
    mnemonicsVaultId?: string;
    keyringId?: number;
    alias?: string;
    isExistedKR?: boolean;
    showBackup?: boolean;
    /** Follow-up imports can show their result without replaying the entrance. */
    skipSuccessAnimation?: boolean;
  };
  [RootNames.ImportWatchAddress]?: {};
  [RootNames.ImportSafeAddress]?: {};
  [RootNames.AddressDetail]: {
    address: string;
    type: string;
    brandName: string;
    byImport?: string;
  };
  [RootNames.ImportMoreAddress]?: {
    type: KEYRING_TYPE;
    brand?: string;
    mnemonicsVaultId?: string;
    keyringId?: number;
    isExistedKR?: boolean;
  };
  [RootNames.ImportPrivateKey]?: {};
  [RootNames.ImportPrivateKey2024]?: {};
  [RootNames.ImportHardwareAddress]?: {};
  [RootNames.ImportMnemonic]?: {};
  [RootNames.ImportMnemonic2024]?: {};
  [RootNames.AddMnemonic]?: {};
  [RootNames.PreCreateMnemonic]?: {};
  [RootNames.CreateMnemonic]?: {};
  [RootNames.CreateMnemonicBackup]?: {};
  [RootNames.CreateMnemonicVerify]?: {};
  [RootNames.BackupPrivateKey]?: {
    privateKeyVaultId: string;
  };
  [RootNames.RestoreFromCloud]?: {};
  [RootNames.WatchAddressList]?: {};
  [RootNames.SafeAddressList]?: {};
  [RootNames.ApprovalAddressList]?: {};
  [RootNames.SyncExtensionPassword]?: {};
  [RootNames.SyncExtensionAccountSuccess]?: {
    newAccounts: Account[];
  };
  [RootNames.Points]?: {};
};

export type AccountNavigatorParamList = {
  [RootNames.MyBundle]?: {};
};

export type SingleAddressNavigatorParamList = {
  [RootNames.SingleAddressHome]: {
    account?: Account;
    navigationId?: number;
  };
};

export type TransactionNavigatorParamList = {
  [RootNames.BridgeDetail]: import('./screens/Bridge/utils/statusTypes').BridgeRecordData & {
    headerTitle?: string;
    headerAccountType?: string;
  };
  [RootNames.History]?: {
    isForMultipleAddress?: boolean;
    isInTokenDetail?: boolean;
    tokenItem?: AbstractPortfolioToken;
    /** Filter switch value, owned by the route-level header. */
    isShowAll?: boolean;
    /** Whether the account supports the scam/small-tx filter switch. */
    headerIsSupportAccount?: boolean;
  };
  [RootNames.MultiAddressHistory]?: {
    isInTokenDetail?: boolean;
    isMultiAddress?: boolean;
    tokenItem?: AbstractPortfolioToken;
    currentAddress?: string;
    /** Filter switch value, owned by the route-level header. */
    isShowAll?: boolean;
    /** Whether the account supports the scam/small-tx filter switch. */
    headerIsSupportAccount?: boolean;
  };
  [RootNames.LendingHistory]?: {};
  [RootNames.HistoryDetail]: {
    data: HistoryDisplayItem;
    isForMultipleAddress?: boolean;
    title?: string;
    /**
     * @default false
     */
    treatSmallAssetsAsScam?: boolean;
    account?: Account | null;
  };
  [RootNames.HistoryLocalDetail]: {
    data: TransactionGroup;
    canCancel?: boolean;
    isForMultipleAddress?: boolean;
    title?: string;
    type?: HistoryItemCateType;
    onPressAddToWhitelistButton?: (data: SendAction) => void;
    isInSendHistory?: boolean;
    account?: Account | null;
  };
  [RootNames.Send]?:
    | {
        chainEnum?: CHAINS_ENUM | undefined;
        tokenId?: TokenItem['id'];
        toAddress?: string;
        addressBrandName?: string;
        addrDesc?: AddrDescResponse['desc'];
        regressionRunId?: string;
      }
    | {
        safeInfo: { nonce: number; chainId: number };
        toAddress?: string;
        addressBrandName?: string;
        addrDesc?: AddrDescResponse['desc'];
        regressionRunId?: string;
      };
  [RootNames.MultiSend]?: TransactionNavigatorParamList['Send'] & object;
  [RootNames.SendNFT]: {
    nftItem: NFTItem;
    collectionName?: string;
    fromAddress?: string;
    fromAccount?: Account;
    toAddress?: string;
    addressBrandName?: string;
    addrDesc?: AddrDescResponse['desc'];
  };
  [RootNames.SwapBridge]?: SwapBridgeParams;
  [RootNames.MultiSwapBridge]?: SwapBridgeParams & object;
  [RootNames.GnosisTransactionQueue]: {
    account: Account;
    /** Pending transaction + message count, published by the screen for the header title. */
    headerTotal?: number;
  };
  [RootNames.Receive]: {
    account: Account;
    tokenSymbol?: string;
    chainEnum?: CHAINS_ENUM;
    /** Eye toggle state for the route-level header. */
    showName?: boolean;
  };
  [RootNames.Approvals]: {
    account: Account;
  };
  [RootNames.ConvertDust]?: {
    disableAccountSwitch?: boolean;
    fromHomeConvertDustBanner?: boolean;
  };
  [RootNames.MemeCoin]?: undefined;
  [RootNames.MemeCoinBuy]: {
    accountAddress: string;
    /** entered on the home; still editable on the preview page */
    amountUsd: number;
    /** snapshot at confirm time; marketCap drives the allocation */
    memes: Array<MemeTarget & { logoUrl: string }>;
  };
  [RootNames.MemeCoinExecute]: {
    accountAddress: string;
    mode: 'buy' | 'sell';
    /** frozen at confirm time, already in execution order */
    legs: ExecLeg[];
    maxPriceImpactPct: 1 | 5 | 20;
    /** tokenKey -> logo url, display only */
    tokenLogos: Record<string, string>;
  };
  [RootNames.GasAccount]?: {
    /** Timestamp bumped by the route-level header's withdraw action. */
    openWithdrawAt?: number;
  };
  [RootNames.BatchRevoke]: {
    revokeList: ApprovalSpenderItemToBeRevoked[];
    dataSource: AssetApprovalSpender[];
    account: Account;
  };

  [RootNames.Perps]?: {
    account?: KeyringAccountWithAlias;
    fromName?: string;
    dappId?: string;
    market?: string;
    marketCandidates?: string[];
    initialViewMode?: 'pro';
    requireExactMarket?: boolean;
  };
  [RootNames.PerpsMarketList]?: {};
  [RootNames.PerpsHistory]?: {
    coin?: string;
  };
  [RootNames.PerpsProHistory]?: {
    initialTab?: 'orders' | 'trade' | 'transaction' | 'funding';
  };
  [RootNames.PerpsMarketDetail]: {
    market: string;
    fromSource?: 'openPosition' | 'marketDetail' | 'searchPerps' | '';
    showOpenPosition?: boolean;
    direction?: 'Long' | 'Short';
  };
  [RootNames.PerpsSearch]?: {
    initialTab?: string;
    openFromSource?: 'openPosition' | 'searchPerps' | 'marketDetail';
    direction?: 'Long' | 'Short';
    autoFocus?: boolean;
  };
  [RootNames.PerpsSpot]?: undefined;
  [RootNames.PerpsSpotTrade]: {
    pairIndex: number;
    side?: 'buy' | 'sell';
  };
  [RootNames.PerpsSpotOrders]?: undefined;
  [RootNames.Lending]?: {
    dappId?: string;
  };
};

export type SettingNavigatorParamList = {
  [RootNames.Settings]?: {
    // enterActionType?: 'setBiometrics' | 'setAutoLockExpireTime';
  };
  [RootNames.ProviderControllerTester]?: {};
  [RootNames.WalletConnect]?: {};
  [RootNames.SetPassword]?:
    | {
        actionAfterSetup: 'backScreen';
        replaceStack: typeof RootNames.StackAddress;
        replaceScreen:
          | typeof RootNames.PreCreateMnemonic
          | typeof RootNames.ImportPrivateKey
          | typeof RootNames.ImportMnemonic
          | typeof RootNames.ImportMnemonic2024
          | typeof RootNames.CreateSelectMethod
          | typeof RootNames.ImportPrivateKey2024
          | typeof RootNames.ImportSuccess2024;
      }
    | {
        actionAfterSetup: 'testkits:fromSettings';
        // actionType: (SettingNavigatorParamList['Settings'] & object)['enterActionType'];
        actionType:
          | 'setBiometrics'
          | 'setAutoLockExpireTime'
          | 'setAppLaunchLock'
          | 'lockWallet';
      };
  [RootNames.SetBiometricsAuthentication]: {};
  [RootNames.CustomTestnet]?: {};
  [RootNames.CustomRPC]?: {
    chainId: number;
    rpcUrl: string;
  };
};

type _NestedScreensParamsDict = {
  HomeNavigatorParamsList: HomeNavigatorParamsList;
  HomeNonTabNavigatorParamsList: HomeNonTabNavigatorParamsList;
  GetStartedNavigatorParamsList: GetStartedNavigatorParamsList;
  TestKitsNavigatorParamsList: TestKitsNavigatorParamsList;
  AddressNavigatorParamList: AddressNavigatorParamList;
  AccountNavigatorParamList: AccountNavigatorParamList;
  SingleAddressNavigatorParamList: SingleAddressNavigatorParamList;
  TransactionNavigatorParamList: TransactionNavigatorParamList;
  SettingNavigatorParamList: SettingNavigatorParamList;
  DappsNavigatorParamsList: DappsNavigatorParamsList;
};
type _NestedScreensParamsName = keyof _NestedScreensParamsDict;

export type GetRootScreenRouteProp<T extends keyof RootStackParamsList> =
  RouteProp<RootStackParamsList, T>;
export type GetRootScreensParamsList<T extends keyof RootStackParamsList> =
  RootStackParamsList[T];
export type GetRootScreenNavigationProps<T extends keyof RootStackParamsList> =
  NativeStackScreenProps<RootStackParamsList, T>;

export type GetNestedScreensParamsList<
  T extends _NestedScreensParamsName,
  K extends keyof _NestedScreensParamsDict[T] & string,
> = _NestedScreensParamsDict[T][K];

/** @deprecated use `GetNestedScreenRouteProp` directly */
export type GetNestedScreenNavigationProps<
  T extends _NestedScreensParamsName,
  K extends keyof _NestedScreensParamsDict[T] & string,
> = CompositeScreenProps<
  // @ts-expect-error
  NativeStackScreenProps<_NestedScreensParamsDict[T], K>,
  NativeStackScreenProps<RootStackParamsList>
>;
export type GetNestedScreenRouteProp<
  T extends _NestedScreensParamsName,
  K extends keyof _NestedScreensParamsDict[T] & string,
> = RouteProp<_NestedScreensParamsDict[T], K>;
