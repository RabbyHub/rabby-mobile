import { act, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { Account } from '@/core/startupServices/preference';
import type { AccountSwitcherScene } from './sceneAccountInfoAtom';

let mockAccStore: any;

jest.mock('@/core/storage/mmkv', () => {
  const { create } = require('zustand');
  return {
    MMKVStorageStrategy: { compatJson: 'compatJson' },
    zustandByMMKV: (_k: string, init: unknown) => create(() => init),
  };
});
jest.mock('@/utils/sortAccountList', () => ({
  sortAccountList: <T>(list: T[]) => list,
}));
jest.mock('@/store/account', () => {
  const { create } = require('zustand');
  mockAccStore = create(() => ({ accounts: [], hasFetchedAccounts: false }));
  return {
    __esModule: true,
    default: {
      getState: () => mockAccStore.getState(),
      useStore: mockAccStore,
    },
  };
});
jest.mock('./account', () => ({
  useAccounts: () => ({
    accounts: mockAccStore((s: { accounts: Account[] }) => s.accounts),
    fetchAccounts: jest.fn(),
  }),
  usePinAddresses: () => ({
    pinAddresses: [],
    getPinAddressesAsync: jest.fn(),
  }),
  useIsPinnedAccount: () => () => false,
  storeApiAccounts: {
    getAccounts: () => mockAccStore.getState().accounts,
    getPinAddresses: () => [],
  },
}));
jest.mock('@/databases/entities/tokenitem', () => ({
  TokenItemEntity: {
    queryTokensByOwner: jest.fn().mockResolvedValue([]),
    getAddressesAmount: jest
      .fn()
      .mockResolvedValue({ amount: 0, success: false }),
  },
}));
jest.mock('@/core/apis', () => ({
  apisAccount: { getAllAccountsToDisplay: jest.fn().mockResolvedValue([]) },
}));
jest.mock('@/core/utils/perf', () => ({
  perfEvents: { subscribe: jest.fn(() => ({ remove: jest.fn() })) },
}));

import {
  storeApiAccountsSwitcher,
  useSceneAccountInfo,
} from './accountsSwitcher';
import { zResetSceneAccountInfo } from './sceneAccountInfoAtom';
import { useAccountSceneVisible } from '@/components/AccountSwitcher/hooks';

const mk = (address: string, type = KEYRING_CLASS.PRIVATE_KEY): Account => ({
  address,
  type,
  brandName: type,
});
const acc1 = mk('0xAaAa000000000000000000000000000000000001');
const acc2 = mk('0xBbBb000000000000000000000000000000000002');
const watchAcc = mk(
  '0xCcCc000000000000000000000000000000000003',
  KEYRING_CLASS.WATCH,
);
const safeAcc = mk(
  '0xDdDd000000000000000000000000000000000004',
  KEYRING_CLASS.GNOSIS,
);
const setAccs = (accounts: Account[], hasFetched = true) =>
  mockAccStore.setState({ accounts, hasFetchedAccounts: hasFetched });
const snap = (forScene: AccountSwitcherScene) =>
  storeApiAccountsSwitcher.getSceneAccountInfo({ forScene });

beforeEach(() => {
  zResetSceneAccountInfo();
  setAccs([], false);
});

describe('accountsSwitcher single-account & hydration rules', () => {
  it('handles 0(cold)->2->1->2->0(fetched) and mirrors snapshot API', () => {
    storeApiAccountsSwitcher.toggleUseAllAccountsOnScene('MultiHistory', true);
    const { result, unmount } = renderHook(() =>
      useSceneAccountInfo({ forScene: 'MultiHistory' }),
    );

    // 冷启动未拉取保留全部账户支持，避免调用方崩溃或清空状态
    expect(result.current.isSceneSupportAllAccounts).toBe(true);
    expect(result.current.sceneCurrentAccountDepKey).toBe('all');
    expect(snap('MultiHistory').isSceneSupportAllAccounts).toBe(true);

    // 0 -> 2 -> 1 -> 2 -> 0(已拉取)
    act(() => setAccs([acc1, acc2]));
    expect(result.current.isSceneUsingAllAccounts).toBe(true);

    act(() => setAccs([acc1]));
    expect(result.current.isSceneSupportAllAccounts).toBe(false);
    expect(result.current.finalSceneCurrentAccount?.address).toBe(acc1.address);
    expect(result.current.sceneCurrentAccountDepKey).toBe(
      `${acc1.address}-${acc1.brandName}-${acc1.type}`,
    );

    act(() => setAccs([acc1, acc2]));
    expect(result.current.sceneCurrentAccountDepKey).toBe('all');

    act(() => setAccs([]));
    expect(result.current.isSceneSupportAllAccounts).toBe(false);
    expect(result.current.finalSceneCurrentAccount).toBeNull();
    unmount();
  });

  it('falls back to sole Watch/Safe and disables All Accounts on single-only scenes', () => {
    storeApiAccountsSwitcher.toggleUseAllAccountsOnScene('MultiHistory', true);
    setAccs([watchAcc]);
    const { result, unmount } = renderHook(() =>
      useSceneAccountInfo({ forScene: 'MultiHistory' }),
    );
    expect(result.current.finalSceneCurrentAccount?.address).toBe(
      watchAcc.address,
    );
    expect(result.current.shouldWatchAddressesExpanded).toBe(true);

    act(() => setAccs([safeAcc]));
    expect(result.current.finalSceneCurrentAccount?.address).toBe(
      safeAcc.address,
    );
    expect(result.current.shouldSafeAddressesExpanded).toBe(true);
    unmount();

    // 非多账户场景即便 2+ 账户也禁用全部账户
    setAccs([acc1, acc2]);
    (
      ['Receive', 'Approvals', 'MakeTransactionAbout'] as AccountSwitcherScene[]
    ).forEach(scene => {
      storeApiAccountsSwitcher.toggleUseAllAccountsOnScene(scene, true);
      expect(snap(scene).isSceneSupportAllAccounts).toBe(false);
    });
  });

  it('defaults Receive, Approvals, and missing scenes to collapsed (false) in useAccountSceneVisible', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const recv = renderHook(() => useAccountSceneVisible('Receive'));
    const appr = renderHook(() => useAccountSceneVisible('Approvals'));
    const missing = renderHook(() => useAccountSceneVisible('HistoryDetail'));

    expect([
      recv.result.current.isVisible,
      appr.result.current.isVisible,
    ]).toEqual([false, false]);
    // 未在 DefaultStates 配置的场景也默认折叠，无参 toggle 可正常展开/收起
    expect(missing.result.current.isVisible).toBe(false);
    expect(missing.result.current.getSceneVisible('HistoryDetail')).toBe(false);
    act(() => missing.result.current.toggleSceneVisible('HistoryDetail'));
    expect(missing.result.current.isVisible).toBe(true);
    act(() => missing.result.current.toggleSceneVisible('HistoryDetail'));
    expect(missing.result.current.isVisible).toBe(false);
    spy.mockRestore();
  });
});
