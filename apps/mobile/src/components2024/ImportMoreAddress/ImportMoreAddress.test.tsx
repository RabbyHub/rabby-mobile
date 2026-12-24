import React from 'react';
import { act, render } from '@testing-library/react-native';
import { FlatList } from 'react-native';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { ellipsisAddress } from '@/utils/address';

import {
  BALANCE_FETCH_INTERVAL_CAP,
  BALANCE_FETCH_INTERVAL_MS,
  INITIAL_BALANCE_FETCH_COUNT,
  VIEWABILITY_CONFIG,
} from './AccountListView';
import { ImportMoreAddress, MAX_ACCOUNT_COUNT } from './ImportMoreAddress';

const mockGetAccountBalance = jest.fn();
const mockMnemonicGetAddresses = jest.fn();
const mockMnemonicGetAccounts = jest.fn();
const mockMnemonicGetInfoByAddress = jest.fn();
const mockLedgerGetAddresses = jest.fn();
const mockLedgerGetCurrentAccounts = jest.fn();
const mockLedgerGetMaxAccountLimit = jest.fn();
const mockTrezorGetAddresses = jest.fn();
const mockTrezorGetCurrentAccounts = jest.fn();
const mockTrezorGetMaxAccountLimit = jest.fn();
const mockRetrieveMnemonicsPayload = jest.fn();
const mockToastShow = jest.fn();
const mockToastInfo = jest.fn();
const mockToastSuccess = jest.fn();

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (style: unknown) => style,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: [] }),
}));
jest.mock('@/components/HDSetting/util', () => ({
  getAccountBalance: (...args: unknown[]) => mockGetAccountBalance(...args),
}));
jest.mock('@/components/HDSetting/MainContainer', () => {
  const { atom } = require('jotai');
  const {
    LedgerHDPathType: PathType,
  } = require('@rabby-wallet/eth-keyring-ledger/dist/utils');
  return {
    settingAtom: atom({
      hdPath: PathType.LedgerLive,
      startNumber: 1,
    }),
  };
});
jest.mock('@/core/apis', () => ({
  apiMnemonic: {
    getKeyringByMnemonic: () => ({
      getAddresses: (...args: unknown[]) => mockMnemonicGetAddresses(...args),
      getAccounts: (...args: unknown[]) => mockMnemonicGetAccounts(...args),
      getInfoByAddress: (...args: unknown[]) =>
        mockMnemonicGetInfoByAddress(...args),
    }),
  },
  apiLedger: {
    getAddresses: (...args: unknown[]) => mockLedgerGetAddresses(...args),
    getCurrentAccounts: (...args: unknown[]) =>
      mockLedgerGetCurrentAccounts(...args),
    getMaxAccountLimit: (...args: unknown[]) =>
      mockLedgerGetMaxAccountLimit(...args),
    importAddress: jest.fn(),
  },
  apiTrezor: {
    getAddresses: (...args: unknown[]) => mockTrezorGetAddresses(...args),
    getCurrentAccounts: (...args: unknown[]) =>
      mockTrezorGetCurrentAccounts(...args),
    getMaxAccountLimit: (...args: unknown[]) =>
      mockTrezorGetMaxAccountLimit(...args),
    importAddress: jest.fn(),
  },
  apiOneKey: {
    getAddresses: jest.fn().mockResolvedValue([]),
    getCurrentAccounts: jest.fn().mockResolvedValue([]),
    getMaxAccountLimit: jest.fn().mockResolvedValue(undefined),
    importAddress: jest.fn(),
  },
  apiKeystone: {
    getAddresses: jest.fn().mockResolvedValue([]),
    getCurrentAccounts: jest.fn().mockResolvedValue([]),
    getMaxAccountLimit: jest.fn().mockResolvedValue(undefined),
    importAddress: jest.fn(),
  },
}));
jest.mock('@/core/apis/mnemonic', () => ({
  activeAndPersistAccountsByMnemonics: jest.fn(),
}));
jest.mock('@/core/utils/secretVault', () => ({
  retrieveMnemonicsPayload: (...args: unknown[]) =>
    mockRetrieveMnemonicsPayload(...args),
  storeMnemonicsPayload: jest.fn(),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: {
    show: (...args: unknown[]) => mockToastShow(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/hooks/navigation', () => ({
  resetNavigationOnTopOfHome: jest.fn(),
}));
jest.mock('@/utils/navigation', () => ({
  replace: jest.fn(),
}));
jest.mock('@/utils/walletUnlock', () => ({
  ensureWalletUnlockedForAction: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/assets2024/icons/common/setting-cc.svg', () => () => null);
jest.mock('../WalletIcon/WalletIcon', () => ({
  WalletIcon: () => null,
}));
jest.mock('../Button', () => ({
  Button: () => null,
}));
jest.mock('./LoadFailedSheet', () => ({ LoadFailedSheet: () => null }));
jest.mock('./LoadingSkeleton', () => {
  const ReactLib = require('react');
  const { View: RNView } = require('react-native');
  return {
    LoadingSkeleton: () =>
      ReactLib.createElement(RNView, { testID: 'list-loading-skeleton' }),
  };
});
jest.mock('./PlaceholderView', () => {
  const ReactLib = require('react');
  const { View: RNView } = require('react-native');
  return {
    PlaceholderView: () =>
      ReactLib.createElement(RNView, { testID: 'list-footer-placeholder' }),
  };
});
const mockRowRender = jest.fn();

jest.mock('../SelectableAddressItem', () => {
  const ReactLib = require('react');
  const {
    Text: RNText,
    TouchableOpacity: RNTouchable,
    View: RNView,
  } = require('react-native');
  return {
    SelectableAddressItem: ({
      title,
      balance,
      balanceLoading,
      onPress,
    }: {
      title: string;
      balance?: string;
      balanceLoading?: boolean;
      onPress?: () => void;
    }) => {
      mockRowRender(title);
      return ReactLib.createElement(
        RNTouchable,
        { onPress, testID: `address-item-${title}` },
        ReactLib.createElement(RNText, null, title),
        balanceLoading
          ? ReactLib.createElement(RNView, {
              testID: `balance-loading-${title}`,
            })
          : balance
          ? ReactLib.createElement(
              RNText,
              { testID: `balance-text-${title}` },
              balance,
            )
          : null,
      );
    },
  };
});

function makeDerivedAddresses(start: number, end: number) {
  const items: Array<{ address: string; index: number }> = [];
  for (let i = start; i < end; i++) {
    const hex = (i + 1).toString(16).padStart(40, '0');
    items.push({
      address: `0x${hex}`,
      index: i + 1,
    });
  }
  return items;
}

async function flushMicrotasks(rounds = 15) {
  for (let i = 0; i < rounds; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  (global as any).requestIdleCallback = (cb: () => void) => {
    cb();
    return 1;
  };
  mockRetrieveMnemonicsPayload.mockReturnValue({
    mnemonics: 'test test test',
    passphrase: '',
  });
  mockMnemonicGetAccounts.mockResolvedValue([]);
  mockMnemonicGetAddresses.mockImplementation(
    async (start: number, end: number) => makeDerivedAddresses(start, end),
  );
  mockLedgerGetCurrentAccounts.mockResolvedValue([]);
  mockLedgerGetMaxAccountLimit.mockResolvedValue(undefined);
  mockLedgerGetAddresses.mockImplementation(
    async (start: number, end: number) => makeDerivedAddresses(start, end),
  );
  mockTrezorGetCurrentAccounts.mockResolvedValue([]);
  mockTrezorGetMaxAccountLimit.mockResolvedValue(undefined);
  mockTrezorGetAddresses.mockImplementation(
    async (start: number, end: number) => makeDerivedAddresses(start, end),
  );
  mockGetAccountBalance.mockResolvedValue(12.34);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('ImportMoreAddress lazy balance loading', () => {
  it('keeps HD address derivation intact while fetching balances only for the first 8 and newly visible rows', async () => {
    const view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
          mnemonicsVaultId: 'vault-1',
        }}
        onCancel={jest.fn()}
      />,
    );

    await flushMicrotasks(25);

    expect(INITIAL_BALANCE_FETCH_COUNT).toBe(8);
    expect(BALANCE_FETCH_INTERVAL_CAP).toBe(8);
    // Original 10-step derivation up to 50 is untouched.
    expect(mockMnemonicGetAddresses).toHaveBeenCalledTimes(5);
    const flatList = view.UNSAFE_getByType(FlatList);
    expect(flatList.props.data).toHaveLength(MAX_ACCOUNT_COUNT);
    expect(flatList.props.viewabilityConfig).toEqual(VIEWABILITY_CONFIG);
    expect(VIEWABILITY_CONFIG.minimumViewTime).toBeGreaterThanOrEqual(200);

    // Only the first 8 addresses trigger balance requests initially.
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);

    // Scrolling items #8, #9, #10 into view within the same 1s window is rate-limited by PQueue.
    const visibleBatch = flatList.props.data.slice(7, 11);
    await act(async () => {
      flatList.props.onViewableItemsChanged?.({
        viewableItems: visibleBatch.map((item: unknown) => ({
          item,
          isViewable: true,
        })),
        changed: [],
      });
    });
    await flushMicrotasks();

    // Still capped at 8 within the first 1s window.
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);

    // After the 1s rate-limit window elapses, only newly visible #8, #9, #10 fire (+3 = 11).
    await act(async () => {
      jest.advanceTimersByTime(BALANCE_FETCH_INTERVAL_MS);
    });
    await flushMicrotasks();

    expect(mockGetAccountBalance).toHaveBeenCalledTimes(11);
  });

  it('clears queued balance requests on unmount so closed popups stop sending traffic', async () => {
    const view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
          mnemonicsVaultId: 'vault-unmount',
        }}
        onCancel={jest.fn()}
      />,
    );

    await flushMicrotasks(25);
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);

    const flatList = view.UNSAFE_getByType(FlatList);
    const nextBatch = flatList.props.data.slice(8, 16);
    await act(async () => {
      flatList.props.onViewableItemsChanged?.({
        viewableItems: nextBatch.map((item: unknown) => ({
          item,
          isViewable: true,
        })),
        changed: [],
      });
    });
    await flushMicrotasks();
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);

    // Unmount before next rate-limit window; queued items must not fire.
    view.unmount();
    await act(async () => {
      jest.advanceTimersByTime(BALANCE_FETCH_INTERVAL_MS * 2);
    });
    await flushMicrotasks();

    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);
  });

  it('renders derived addresses immediately with per-item balance loading and updates each balance independently', async () => {
    const resolvers = new Map<
      string,
      { resolve: (val: number) => void; reject: (err: Error) => void }
    >();
    mockGetAccountBalance.mockImplementation(
      (address: string) =>
        new Promise<number>((resolve, reject) => {
          resolvers.set(address.toLowerCase(), { resolve, reject });
        }),
    );

    const view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
          mnemonicsVaultId: 'vault-progressive',
        }}
        onCancel={jest.fn()}
      />,
    );

    await flushMicrotasks(25);

    // Addresses are already shown without full-list loading even while every balance request is pending.
    expect(view.queryByTestId('list-loading-skeleton')).toBeNull();
    expect(view.queryByTestId('list-footer-placeholder')).toBeNull();

    const data = view.UNSAFE_getByType(FlatList).props.data;
    expect(data).toHaveLength(MAX_ACCOUNT_COUNT);
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);

    const firstTitle = ellipsisAddress(data[0].address);
    const secondTitle = ellipsisAddress(data[1].address);
    const thirdTitle = ellipsisAddress(data[2].address);

    expect(view.getByTestId(`balance-loading-${firstTitle}`)).toBeTruthy();
    expect(view.getByTestId(`balance-loading-${secondTitle}`)).toBeTruthy();

    mockRowRender.mockClear();
    // Resolving address #1 updates only address #1; others keep their balance skeleton.
    await act(async () => {
      resolvers.get(data[0].address.toLowerCase())?.resolve(42.5);
    });
    await flushMicrotasks();

    expect(mockRowRender.mock.calls).toEqual([[firstTitle]]);
    expect(view.queryByTestId(`balance-loading-${firstTitle}`)).toBeNull();
    expect(view.getByTestId(`balance-text-${firstTitle}`).props.children).toBe(
      '$42.50',
    );
    expect(view.getByTestId(`balance-loading-${secondTitle}`)).toBeTruthy();

    // Rejecting address #2 clears its balance skeleton instead of sticking forever.
    await act(async () => {
      resolvers.get(data[1].address.toLowerCase())?.reject(new Error('429'));
    });
    await flushMicrotasks();

    expect(view.queryByTestId(`balance-loading-${secondTitle}`)).toBeNull();
    expect(view.queryByTestId(`balance-text-${secondTitle}`)).toBeNull();
    expect(view.getByTestId(`balance-loading-${thirdTitle}`)).toBeTruthy();
  });

  it('keeps Trezor LedgerLive single 50-address derivation intact while fetching only first 8 balances initially', async () => {
    const view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.TrezorKeyring,
          brandName: KEYRING_CLASS.HARDWARE.TREZOR,
        }}
        onCancel={jest.fn()}
      />,
    );

    await flushMicrotasks();

    expect(mockTrezorGetAddresses).toHaveBeenCalledTimes(1);
    expect(mockTrezorGetAddresses).toHaveBeenCalledWith(0, MAX_ACCOUNT_COUNT);
    expect(view.UNSAFE_getByType(FlatList).props.data).toHaveLength(
      MAX_ACCOUNT_COUNT,
    );
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);
  });

  it('does not block Ledger 1-by-1 address derivation on slow balance requests', async () => {
    // Balance requests never resolve during derivation.
    mockGetAccountBalance.mockImplementation(() => new Promise(() => {}));

    const view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.LedgerKeyring,
          brandName: KEYRING_CLASS.HARDWARE.LEDGER,
        }}
        onCancel={jest.fn()}
      />,
    );

    await flushMicrotasks(25);

    // Ledger kept deriving addresses without blocking on pending balance HTTP calls,
    // and balance requests are still capped to the first 8 initially.
    expect(mockLedgerGetAddresses.mock.calls.length).toBeGreaterThanOrEqual(8);
    expect(
      view.UNSAFE_getByType(FlatList).props.data.length,
    ).toBeGreaterThanOrEqual(8);
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(8);
  });
});
