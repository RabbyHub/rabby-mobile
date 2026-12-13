import type { Account, IPinAddress } from '@/core/startupServices/preference';
import { storeApiAccounts, useAccounts, usePinAddresses } from './account';
import React, { useCallback, useMemo } from 'react';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { RootNames } from '@/constant/layout';
import { Platform } from 'react-native';
import { sortAccountList } from '@/utils/sortAccountList';
import { isSameAccount } from '@/utils/isSameAccount';
import type {
  AccountSwitcherScene,
  SceneAccountInfo,
} from './sceneAccountInfoAtom';
import {
  makeSceneAccount,
  sceneAccountInfoStore,
  zResetSceneAccountInfo,
  zSetSceneAccountInfo,
} from './sceneAccountInfoAtom';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import accountStore from '@/store/account';

export { isSameAccount };

export type PropsForAccountSwitchScreen<T extends void | object = void> = {
  isForMultipleAddress?: boolean;
} & (T extends void ? {} : T);

export function normalizeSceneKeyringAccount(
  input: Account | KeyringAccount,
): KeyringAccount {
  return {
    address: input.address,
    brandName: input.brandName,
    type: input.type,
  };
}

export function sceneKeyringAccountToAccount(
  input: KeyringAccount,
  partials: {
    aliasName?: string;
    balance?: number;
  },
): Account {
  return {
    ...input,
    aliasName: partials.aliasName,
    balance: partials.balance,
  };
}

export const AccountSwitcherContext = React.createContext<SceneAccountInfo>(
  makeSceneAccount(),
);

export function useResetSceneAccountInfo() {
  return {
    resetSceneAccountInfo: zResetSceneAccountInfo,
  };
}

export function usePreFetchBeforeEnterScene() {
  const { fetchAccounts } = useAccounts({ disableAutoFetch: true });

  const { getPinAddressesAsync } = usePinAddresses({
    disableAutoFetch: true,
  });

  const preFetchData = useCallback(async () => {
    setTimeout(
      () => {
        Promise.allSettled([fetchAccounts(), getPinAddressesAsync()]);
      },
      // FIXME: this is a workaround for the bottom sheet animation issue
      // in iOS, Spring animation maybe 600ms; in Android, Timing animation maybe 250ms
      // we maybe not need to fetch data, need to check
      Platform.OS === 'ios' ? 600 : 250,
    );
  }, [fetchAccounts, getPinAddressesAsync]);

  return {
    preFetchData,
  };
}

export const toggleUseAllAccountsOnScene = (
  scene: AccountSwitcherScene,
  useAll: boolean,
) => {
  zSetSceneAccountInfo(prev => {
    const nextVal = ScenesSupportAllAccounts.includes(scene) ? useAll : false;

    return {
      ...prev,
      [scene]: {
        ...prev[scene],
        useAllAccounts: nextVal,
      },
    };
  });
};

/**
 * @description switch current account in scene, enable it if account is not null, or
 * inactivate it if account is null
 *
 * this function is re-entrant, it will not set same account again
 */
export const switchSceneCurrentAccount = async (
  scene: AccountSwitcherScene,
  account: Account | null,
  options?: { maybeReEntrant?: boolean },
) => {
  const prev = sceneAccountInfoStore.getState();
  const { maybeReEntrant } = options || {};

  try {
    const patches: Partial<(typeof prev)[AccountSwitcherScene]> = {};
    const finalResult = {
      nextEnableAccount: undefined as null | Account | undefined,
      result: prev,
    };

    const doReturn = async <T extends typeof prev>(val: T) => {
      zSetSceneAccountInfo(val);
    };

    if (!maybeReEntrant && prev[scene]?.useAllAccounts) {
      patches.useAllAccounts = false;
    }

    if (account) {
      finalResult.nextEnableAccount = account;

      // avoid duplicate set same account
      if (isSameAccount(account, prev[scene]?.currentAccount)) {
        delete patches.currentAccount;
      } else {
        patches.currentAccount = normalizeSceneKeyringAccount(account);
      }
    } else {
      patches.currentAccount = null;
      finalResult.nextEnableAccount = null;
      if (!prev[scene]?.currentAccount) {
        return doReturn(prev);
      }
    }

    if (Object.keys(patches).length === 0) {
      return doReturn(prev);
    }

    return doReturn({
      ...prev,
      [scene]: {
        ...prev[scene],
        ...patches,
      },
    });
  } catch (error) {
    if (__DEV__) {
      console.error('switchSceneSigningAccount error', error);
    }
    return prev;
  }
};

/**
 * @description
 * @warn you must wait this function end, then the `currentAccount` will be updated really
 */
export async function switchSceneSigningAccount(
  scene: AccountSwitcherScene,
  account: Account | null,
) {
  const prev = sceneAccountInfoStore.getState();

  try {
    const patches: Partial<(typeof prev)[AccountSwitcherScene]> = {};

    const doReturn = <T extends typeof prev>(val: T) => {
      zSetSceneAccountInfo(val);
      return val;
    };

    if (account) {
      // // leave here for debug
      // if (__DEV__) console.warn('result', result);

      // avoid duplicate set same account
      if (isSameAccount(account, prev[scene]?.signingAccount)) {
        delete patches.signingAccount;
      } else {
        patches.signingAccount = normalizeSceneKeyringAccount(account);
      }
    } else {
      patches.signingAccount = null;
      if (!prev[scene]?.signingAccount) {
        return doReturn(prev);
      }
    }

    if (Object.keys(patches).length === 0) {
      return doReturn(prev);
    }

    return doReturn({
      ...prev,
      [scene]: { ...prev[scene], ...patches },
    });
  } catch (error) {
    if (__DEV__) {
      console.error('switchSceneSigningAccount error', error);
    }
    return prev;
  }
}

export function useSwitchSceneCurrentAccount() {
  return {
    /** @deprecated use global switchSceneCurrentAccount instead */
    switchSceneCurrentAccount,
    switchSceneSigningAccount,
    toggleUseAllAccountsOnScene,
  };
}

const ScenesSupportAllAccounts: AccountSwitcherScene[] = [
  // 'Swap',
  'MultiHistory',
];

function computeSceneAccountInfo({
  forScene,
  accounts = [],
  hasFetchedAccounts = true,
  pinAddresses,

  sceneCurrentAccount,
  isSceneUsingAllAccounts = false,
}: {
  forScene: AccountSwitcherScene;
  accounts: Account[];
  hasFetchedAccounts?: boolean;
  /** @description empty means not sort based on it */
  pinAddresses?: IPinAddress[];

  sceneCurrentAccount?: SceneAccountInfo['currentAccount'];
  isSceneUsingAllAccounts?: SceneAccountInfo['useAllAccounts'];
}) {
  const isAllAccountsAvailable =
    accounts.length > 1 || (!hasFetchedAccounts && accounts.length === 0);
  const isSceneSupportAllAccounts =
    ScenesSupportAllAccounts.includes(forScene) && isAllAccountsAvailable;

  const result = {
    isSceneSupportAllAccounts,
    isSceneUsingAllAccounts:
      isSceneSupportAllAccounts && isSceneUsingAllAccounts,
    totalCountOfAccount: accounts.length,
    // sceneCurrentAccountIndexInMyAddresses: -1,
    finalSceneCurrentAccount: null as null | SceneAccount,
    myAddresses: [] as SceneAccount[],
    watchAddresses: [] as SceneAccount[],
    shouldWatchAddressesExpanded: false,
    safeAddresses: [] as SceneAccount[],
    shouldSafeAddressesExpanded: false,
  };

  for (const origAccount of accounts.values()) {
    const account: SceneAccount = { ...origAccount };

    if (account.type === KEYRING_CLASS.WATCH) {
      result.watchAddresses.push(account);
    } else if (account.type === KEYRING_CLASS.GNOSIS) {
      result.safeAddresses.push(account);
    } else {
      result.myAddresses.push(account);
    }

    if (isSameAccount(account, sceneCurrentAccount)) {
      result.finalSceneCurrentAccount = sceneKeyringAccountToAccount(
        sceneCurrentAccount!,
        account,
      );
    }
  }

  result.myAddresses = sortAccountList(result.myAddresses, {
    highlightedAddresses: pinAddresses || [],
  });
  if (
    !result.isSceneUsingAllAccounts &&
    !result.finalSceneCurrentAccount &&
    accounts.length
  ) {
    result.finalSceneCurrentAccount =
      (result.myAddresses[0] || accounts[0]) ?? null;
  }

  if (!result.isSceneUsingAllAccounts && result.finalSceneCurrentAccount) {
    result.shouldSafeAddressesExpanded = !!result.safeAddresses.find(account =>
      isSameAccount(account, result.finalSceneCurrentAccount),
    );
    if (!result.shouldSafeAddressesExpanded) {
      result.shouldWatchAddressesExpanded = !!result.watchAddresses.find(
        account => isSameAccount(account, result.finalSceneCurrentAccount),
      );
    }
  }

  return result;
}

type SceneAccount = Account & {
  isPinned?: boolean;
};
export function useSceneAccountInfo(options: {
  forScene: AccountSwitcherScene;
}) {
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const hasFetchedAccounts = useActivityStore(
    accountStore.useStore,
    state => Boolean(state.hasFetchedAccounts),
    Object.is,
    { storeLabel: 'account-switcher-has-fetched-accounts' },
  );

  const { forScene } = options || {};
  const sceneAccountInfo = useActivityStore(
    sceneAccountInfoStore,
    state => (!forScene ? null : state[forScene]),
    Object.is,
    { storeLabel: 'account-switcher-scene' },
  );

  const { pinAddresses } = usePinAddresses({
    disableAutoFetch: true,
  });

  const pinAddressesDict = useMemo(() => {
    type MapKey = `${IPinAddress['brandName']}-${IPinAddress['address']}}`;
    return pinAddresses.reduce((acc, pinAddress) => {
      acc[pinAddress.brandName + '-' + pinAddress.address] = true;
      return acc;
    }, {} as Record<MapKey, boolean>);
  }, [pinAddresses]);

  const isPinnedAccount = useCallback(
    (account: Account) => {
      return !!pinAddressesDict[account.brandName + '-' + account.address];
    },
    [pinAddressesDict],
  );

  const isHideToken = useMemo(() => {
    return ['History', 'MultiHistory', '@ActiveDappWebViewModal'].includes(
      forScene,
    );
  }, [forScene]);

  const computeFinalSceneAccount = useCallback(
    (account?: Account | null) => {
      const result = computeSceneAccountInfo({
        forScene,
        sceneCurrentAccount:
          (account || sceneAccountInfo?.currentAccount) ?? null,
        isSceneUsingAllAccounts: !!sceneAccountInfo?.useAllAccounts,
        accounts,
        hasFetchedAccounts,
        pinAddresses,
      });

      return result.finalSceneCurrentAccount;
    },
    [
      forScene,
      accounts,
      hasFetchedAccounts,
      sceneAccountInfo?.currentAccount,
      sceneAccountInfo?.useAllAccounts,
      pinAddresses,
    ],
  );
  const computed = useMemo(() => {
    return computeSceneAccountInfo({
      forScene,

      sceneCurrentAccount: sceneAccountInfo?.currentAccount ?? null,
      isSceneUsingAllAccounts: !!sceneAccountInfo?.useAllAccounts,
      accounts,
      hasFetchedAccounts,
      pinAddresses,
    });
  }, [
    forScene,
    accounts,
    hasFetchedAccounts,
    sceneAccountInfo?.currentAccount,
    sceneAccountInfo?.useAllAccounts,
    pinAddresses,
  ]);

  return {
    ...computed,
    sceneCurrentAccount: sceneAccountInfo?.currentAccount,
    sceneSigingAccount: sceneAccountInfo?.signingAccount,
    sceneCurrentAccountDepKey: computed.isSceneUsingAllAccounts
      ? 'all'
      : [
          computed.finalSceneCurrentAccount?.address,
          computed.finalSceneCurrentAccount?.brandName,
          computed.finalSceneCurrentAccount?.type,
        ]
          .filter(Boolean)
          .join('-'),
    isPinnedAccount,
    computeFinalSceneAccount,
    isHideToken,
  };
}

function getSceneAccountInfo(options: { forScene: AccountSwitcherScene }) {
  const accounts = storeApiAccounts.getAccounts();
  const hasFetchedAccounts = Boolean(
    accountStore.getState().hasFetchedAccounts,
  );
  const pinAddresses = storeApiAccounts.getPinAddresses();

  const { forScene } = options || {};
  const sceneAccountInfo = sceneAccountInfoStore.getState()[forScene];

  const result = computeSceneAccountInfo({
    forScene,
    sceneCurrentAccount: sceneAccountInfo?.currentAccount ?? null,
    isSceneUsingAllAccounts: !!sceneAccountInfo?.useAllAccounts,
    accounts,
    hasFetchedAccounts,
    pinAddresses,
  });

  return result;
}

export const storeApiAccountsSwitcher = {
  getSceneAccountInfo,
  toggleUseAllAccountsOnScene,
};

function getDefaultSceneAccountInfo() {
  return {
    forScene: null,
    ofScreen: '',
    sceneScreenRenderId: '' as const,
  };
}
type OfSceneScreen =
  | typeof RootNames.MultiSwapBridge
  | typeof RootNames.MultiSend
  | typeof RootNames.TokenDetail
  | typeof RootNames.Lending;
const ScreenSceneAccountContext = React.createContext<
  | {
      forScene: null;
      ofScreen: string;
      sceneScreenRenderId: '' | `${string}-${OfSceneScreen}`;
    }
  | {
      forScene: AccountSwitcherScene &
        ('MakeTransactionAbout' | 'Lending' | 'TokenDetail');
      ofScreen: OfSceneScreen;
      sceneScreenRenderId: '' | `${string}-${OfSceneScreen}`;
    }
>(getDefaultSceneAccountInfo());

type ProviderProps = React.ComponentProps<
  typeof ScreenSceneAccountContext.Provider
>;
const defaultSceneAccount = getDefaultSceneAccountInfo();
export const ScreenSceneAccountProvider: React.FC<
  Omit<ProviderProps, 'value'> & Partial<Pick<ProviderProps, 'value'>>
> = props => {
  const { children, value } = props;
  return React.createElement(ScreenSceneAccountContext.Provider, {
    value: value || defaultSceneAccount,
    children,
  });
};
export function useScreenSceneAccountContext() {
  try {
    return React.useContext(ScreenSceneAccountContext);
  } catch (error) {
    if (__DEV__) {
      console.error('useScreenSceneAccountContext error', error);
    }
    return getDefaultSceneAccountInfo();
  }
}
