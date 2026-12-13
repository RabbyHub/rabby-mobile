import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import {
  KEYRING_CLASS,
  type KeyringAccount,
} from '@rabby-wallet/keyring-utils';
import { createStoreActivityScope } from '@/core/state/storeActivity';
import { StoreActivityProvider } from '@/hooks/storeActivity/StoreActivityProvider';
import type { KeyringAccountWithAlias } from '@/types/account';

jest.mock('@/core/storage/mmkv', () => {
  const { create } = require('zustand');
  const setItemSpy = jest.fn();
  return {
    MMKVStorageStrategy: { compatJson: 'compatJson' },
    __mockSetItem: setItemSpy,
    zustandByMMKV: (key: string, init: unknown) => {
      const store = create(() => init);
      const orig = store.setState;
      store.setState = (...args: unknown[]) => {
        setItemSpy(key, args[0]);
        return orig(...args);
      };
      return store;
    },
  };
});

const { __mockSetItem: mockSetItem } = require('@/core/storage/mmkv') as {
  __mockSetItem: jest.Mock;
};

let mockAccStore: any;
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

import {
  getHomeActiveStateKey,
  getHomeEffectiveAddressSnapshot,
  homeActiveAddressStore,
  reconcileHomeActiveAddress,
  resolveEffectiveHomeAddress,
  resolveSingleAddressFeatureEntry,
  setHomeActiveAll,
  setHomeActiveSingle,
  useHomeEffectiveAddress,
} from './homeActiveAddress';

const mk = (
  address: string,
  type: KeyringAccount['type'] = KEYRING_CLASS.PRIVATE_KEY,
  brandName: string = type,
  extra?: Partial<KeyringAccountWithAlias>,
): KeyringAccountWithAlias => ({ address, type, brandName, ...extra });

const A = '0xAaAa000000000000000000000000000000000001';
const B = '0xBbBb000000000000000000000000000000000002';
const W = '0xCcCc000000000000000000000000000000000003';
const S = '0xDdDd000000000000000000000000000000000004';
const accA = mk(A, KEYRING_CLASS.PRIVATE_KEY, 'PK', { aliasName: 'Wallet A' });
const accB = mk(B, KEYRING_CLASS.PRIVATE_KEY, 'PK', { aliasName: 'Wallet B' });
const watchAcc = mk(W, KEYRING_CLASS.WATCH);
const safeAcc = mk(S, KEYRING_CLASS.GNOSIS);

const resolve = (accs: readonly KeyringAccountWithAlias[], fetched?: boolean) =>
  resolveEffectiveHomeAddress(
    homeActiveAddressStore.getState(),
    accs,
    fetched === undefined ? undefined : { hasFetchedAccounts: fetched },
  );
const setAccs = (accounts: KeyringAccountWithAlias[], hasFetched = true) =>
  mockAccStore.setState({ accounts, hasFetchedAccounts: hasFetched });

beforeEach(() => {
  homeActiveAddressStore.setState({ mode: 'all', singleAccount: null });
  setAccs([], false);
  mockSetItem.mockClear();
});

describe('homeActiveAddress', () => {
  it('resolves 0/1/2+, Watch/Safe single mode, cold-start hydration, and active state key', () => {
    // 已拉取 0/1 账户固定单地址并隐藏全部钱包
    expect(resolve([])).toMatchObject({
      mode: 'single',
      singleAccount: null,
      canUseAllMode: false,
    });
    expect(resolve([accA])).toEqual({
      mode: 'single',
      singleAccount: accA,
      canUseAllMode: false,
      isUsingAllMode: false,
    });

    // 冷启动未拉取保留持久化 all/single
    const coldAll = resolve([], false);
    expect(coldAll.isUsingAllMode).toBe(true);
    expect(getHomeActiveStateKey(homeActiveAddressStore.getState())).toBe(
      'all',
    );
    setHomeActiveSingle(accA);
    expect(resolve([], false)).toMatchObject({
      mode: 'single',
      singleAccount: {
        address: A,
        type: KEYRING_CLASS.PRIVATE_KEY,
        brandName: 'PK',
      },
      isUsingAllMode: false,
    });
    expect(getHomeActiveStateKey(homeActiveAddressStore.getState())).toBe(
      `single:${KEYRING_CLASS.PRIVATE_KEY}:PK:${A.toLowerCase()}`,
    );
    expect(getHomeActiveStateKey({ mode: 'single', singleAccount: null })).toBe(
      'all',
    );

    // Watch/Safe 单地址、大小写匹配与 keyring 类型隔离
    const list = [accA, watchAcc, safeAcc];
    setHomeActiveSingle(watchAcc);
    expect(resolve(list).singleAccount).toEqual(watchAcc);
    setHomeActiveSingle(safeAcc);
    expect(resolve(list).singleAccount).toEqual(safeAcc);
    setHomeActiveSingle(mk(W.toUpperCase(), KEYRING_CLASS.WATCH));
    expect(resolve(list).singleAccount).toEqual(watchAcc);
    setHomeActiveSingle(mk(W, KEYRING_CLASS.PRIVATE_KEY));
    expect(resolve(list).isUsingAllMode).toBe(true);
  });

  it('guards corrupted MMKV, strips extra fields, and short-circuits no-op writes', () => {
    setHomeActiveAll();
    expect(mockSetItem).not.toHaveBeenCalled();

    // 剥离 aliasName/balance；重复写入同账户短路
    setHomeActiveSingle({ ...accA, balance: 999 });
    expect(mockSetItem).toHaveBeenCalledTimes(1);
    expect(homeActiveAddressStore.getState().singleAccount).toEqual({
      address: A,
      type: KEYRING_CLASS.PRIVATE_KEY,
      brandName: 'PK',
    });
    setHomeActiveSingle(mk(A.toLowerCase(), KEYRING_CLASS.PRIVATE_KEY, 'PK'));
    expect(mockSetItem).toHaveBeenCalledTimes(1);

    // 损坏存储不抛错，非法入参忽略，合法写入与 reconcile 可修复
    homeActiveAddressStore.setState({
      mode: 'single',
      singleAccount: {} as any,
    });
    mockSetItem.mockClear();
    expect(resolve([accA, accB]).isUsingAllMode).toBe(true);
    setHomeActiveSingle({} as any);
    expect(mockSetItem).not.toHaveBeenCalled();
    setHomeActiveSingle(accA);
    expect(homeActiveAddressStore.getState().singleAccount?.address).toBe(A);

    homeActiveAddressStore.setState({
      mode: 'broken' as any,
      singleAccount: {} as any,
    });
    reconcileHomeActiveAddress([accA, accB], { hasFetchedAccounts: true });
    expect(homeActiveAddressStore.getState()).toEqual({
      mode: 'all',
      singleAccount: null,
    });
  });

  it('reconciles safely across cold start, deleted accounts, and 1->2 default all', () => {
    // 冷启动未拉取不清空 MMKV
    setHomeActiveSingle(watchAcc);
    mockSetItem.mockClear();
    reconcileHomeActiveAddress([], { hasFetchedAccounts: false });
    expect(mockSetItem).not.toHaveBeenCalled();
    expect(homeActiveAddressStore.getState().singleAccount?.address).toBe(W);

    // 删除当前单地址：剩 2+ 回退 all；剩 1 落唯一账户；剩 0 清理为 all
    reconcileHomeActiveAddress([accA, accB], { hasFetchedAccounts: true });
    expect(homeActiveAddressStore.getState().mode).toBe('all');
    setHomeActiveSingle(accB);
    reconcileHomeActiveAddress([accA], { hasFetchedAccounts: true });
    expect(homeActiveAddressStore.getState().singleAccount?.address).toBe(A);
    reconcileHomeActiveAddress([], { hasFetchedAccounts: true });
    expect(homeActiveAddressStore.getState().mode).toBe('all');

    // 单钱包默认 all 不覆写 MMKV，导入第 2 个钱包自然进入 all
    mockSetItem.mockClear();
    reconcileHomeActiveAddress([accA], { hasFetchedAccounts: true });
    expect(mockSetItem).not.toHaveBeenCalled();
    expect(resolve([accA, accB]).isUsingAllMode).toBe(true);
  });

  it('decides single-address feature entry and reads live snapshot', () => {
    const entry = resolveSingleAddressFeatureEntry;
    expect(entry({ isUsingAllMode: true, singleAccount: accA })).toEqual({
      action: 'select-wallet',
    });
    expect(entry({ isUsingAllMode: false, singleAccount: null })).toEqual({
      action: 'select-wallet',
    });
    expect(entry({ isUsingAllMode: false, singleAccount: accA })).toEqual({
      action: 'direct',
      account: accA,
    });
    expect(
      entry(
        { isUsingAllMode: false, singleAccount: watchAcc },
        { excludeKeyringTypes: [KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS] },
      ),
    ).toEqual({
      action: 'select-wallet',
    });
    expect(
      entry(
        { isUsingAllMode: false, singleAccount: safeAcc },
        { excludeKeyringTypes: [KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS] },
      ),
    ).toEqual({
      action: 'select-wallet',
    });
    expect(
      entry(
        { isUsingAllMode: false, singleAccount: accA },
        { excludeKeyringTypes: [KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS] },
      ),
    ).toEqual({
      action: 'direct',
      account: accA,
    });

    setHomeActiveSingle(accA);
    expect(getHomeEffectiveAddressSnapshot().singleAccount?.address).toBe(A);
    expect(getHomeEffectiveAddressSnapshot([]).singleAccount).toBeNull();
  });

  it('keeps useHomeEffectiveAddress reactive, ref-stable on churn, and activity-aware', () => {
    const scope = createStoreActivityScope({ active: true, label: 'home' });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(StoreActivityProvider, { scope, children });
    let renders = 0;
    const { result, unmount } = renderHook(
      () => {
        renders += 1;
        return useHomeEffectiveAddress();
      },
      { wrapper },
    );

    // 0(冷启动) -> 1 -> 2 -> 余额/无关账户变更 0 重渲染
    expect(result.current.isUsingAllMode).toBe(true);
    act(() => setAccs([accA]));
    expect(result.current.singleAccount).toEqual(accA);
    act(() => setAccs([accA, accB]));
    const allRef = result.current;
    const rAll = renders;
    act(() =>
      setAccs([{ ...accA, balance: 999 }, { ...accB, balance: 888 }, watchAcc]),
    );
    expect(renders).toBe(rAll);
    expect(result.current).toBe(allRef);

    // 单地址模式：余额变化 0 重渲染，改名更新；失活暂停，激活追平
    act(() => setHomeActiveSingle(accA));
    const singleRef = result.current;
    const rSingle = renders;
    act(() =>
      setAccs([
        { ...accA, balance: 1234 },
        { ...accB, aliasName: 'B2' },
      ]),
    );
    expect(renders).toBe(rSingle);
    expect(result.current).toBe(singleRef);
    act(() => setAccs([{ ...accA, aliasName: 'Renamed A' }, accB]));
    expect(result.current.singleAccount?.aliasName).toBe('Renamed A');

    const rPause = renders;
    act(() => {
      scope.setActive(false);
      setHomeActiveSingle(accB);
    });
    expect(renders).toBe(rPause);
    act(() => scope.setActive(true));
    expect(result.current.singleAccount).toEqual(accB);
    unmount();
    scope.dispose();
  });
});
