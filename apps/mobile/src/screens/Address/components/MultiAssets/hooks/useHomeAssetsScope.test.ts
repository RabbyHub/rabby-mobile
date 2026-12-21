import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { renderHook } from '@testing-library/react-native';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import type { EffectiveHomeAddress } from '@/store/homeActiveAddress';

const ADDR_HD = '0x1111111111111111111111111111111111111111';
const ADDR_SIMPLE = '0x2222222222222222222222222222222222222222';
const ADDR_WATCH = '0x3333333333333333333333333333333333333333';

const HD_ACCOUNT: KeyringAccountWithAlias = {
  address: ADDR_HD,
  type: KEYRING_TYPE.HdKeyring,
  brandName: 'HDKeyring',
  aliasName: 'Main HD',
};

const SIMPLE_ACCOUNT: KeyringAccountWithAlias = {
  address: ADDR_SIMPLE,
  type: KEYRING_TYPE.SimpleKeyring,
  brandName: 'SimpleKeyring',
  aliasName: 'Simple',
};

const WATCH_ACCOUNT: KeyringAccountWithAlias = {
  address: ADDR_WATCH,
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: 'WatchAddress',
  aliasName: 'Watch Wallet',
};

const WATCH_SAME_AS_HD: KeyringAccountWithAlias = {
  address: ADDR_HD,
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: 'WatchAddress',
  aliasName: 'Watch Duplicate',
};

let mockEffectiveHome: EffectiveHomeAddress<KeyringAccountWithAlias> = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};

let mockHomeAssetAccountInfo = {
  myTop10Accounts: [WATCH_SAME_AS_HD, HD_ACCOUNT, SIMPLE_ACCOUNT],
  myTop10Addresses: [ADDR_HD.toLowerCase(), ADDR_SIMPLE.toLowerCase()],
};

jest.mock('@/core/apis/account', () => ({}));
jest.mock('@/core/serviceApi/contact', () => ({
  getContactAliasSnapshot: jest.fn(),
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () => mockEffectiveHome,
}));
jest.mock('./index', () => ({
  useHomeAssetAccountInfo: () => mockHomeAssetAccountInfo,
}));

import { useHomeAssetsScope } from './useHomeAssetsScope';

describe('useHomeAssetsScope', () => {
  beforeEach(() => {
    mockEffectiveHome = {
      mode: 'all',
      singleAccount: null,
      canUseAllMode: true,
      isUsingAllMode: true,
    };
    mockHomeAssetAccountInfo = {
      myTop10Accounts: [WATCH_SAME_AS_HD, HD_ACCOUNT, SIMPLE_ACCOUNT],
      myTop10Addresses: [ADDR_HD.toLowerCase(), ADDR_SIMPLE.toLowerCase()],
    };
  });

  it('在全部钱包模式下返回 TopN 地址，且同地址按优先级命中高优账户', () => {
    const { result } = renderHook(() => useHomeAssetsScope());

    expect(result.current.isSingleMode).toBe(false);
    expect(result.current.singleAccount).toBeNull();
    expect(result.current.scopedAddresses).toEqual([
      ADDR_HD.toLowerCase(),
      ADDR_SIMPLE.toLowerCase(),
    ]);
    expect(result.current.getAccountByAddress(ADDR_HD.toUpperCase())).toEqual(
      HD_ACCOUNT,
    );
    expect(result.current.getAccountByAddress(ADDR_WATCH)).toBeUndefined();
  });

  it('在单地址（含 Watch 地址）模式下仅暴露当前单地址并能解析出该账户', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: WATCH_ACCOUNT,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    const { result } = renderHook(() => useHomeAssetsScope());

    expect(result.current.isSingleMode).toBe(true);
    expect(result.current.singleAccount).toEqual(WATCH_ACCOUNT);
    expect(result.current.scopedAccounts).toEqual([WATCH_ACCOUNT]);
    expect(result.current.scopedAddresses).toEqual([ADDR_WATCH.toLowerCase()]);
    expect(
      result.current.getAccountByAddress(ADDR_WATCH.toUpperCase()),
    ).toEqual(WATCH_ACCOUNT);
  });

  it('从单地址 A 切换到单地址 B 时，scopedAddresses 与 scopeKey 都会变更', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: HD_ACCOUNT,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    const { result, rerender } = renderHook(() => useHomeAssetsScope());
    const firstAddresses = result.current.scopedAddresses;
    const firstKey = result.current.scopeKey;

    mockEffectiveHome = {
      mode: 'single',
      singleAccount: WATCH_ACCOUNT,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    rerender({});

    expect(result.current.scopedAddresses).not.toBe(firstAddresses);
    expect(result.current.scopedAddresses).toEqual([ADDR_WATCH.toLowerCase()]);
    expect(result.current.scopeKey).not.toBe(firstKey);
  });

  it('单地址模式下 myTop10 列表抖动不影响 scopedAccounts/scopedAddresses/getAccountByAddress 引用稳定', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: WATCH_ACCOUNT,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    const { result, rerender } = renderHook(() => useHomeAssetsScope());
    const initialAccounts = result.current.scopedAccounts;
    const initialAddresses = result.current.scopedAddresses;
    const initialScopeKey = result.current.scopeKey;
    const initialLookup = result.current.getAccountByAddress;

    mockHomeAssetAccountInfo = {
      myTop10Accounts: [SIMPLE_ACCOUNT, HD_ACCOUNT],
      myTop10Addresses: [ADDR_SIMPLE.toLowerCase(), ADDR_HD.toLowerCase()],
    };
    rerender({});

    expect(result.current.scopedAccounts).toBe(initialAccounts);
    expect(result.current.scopedAddresses).toBe(initialAddresses);
    expect(result.current.scopeKey).toBe(initialScopeKey);
    expect(result.current.getAccountByAddress).toBe(initialLookup);
  });

  it('keeps scopeKey stable in All mode when the same Top-10 addresses only change order', () => {
    mockEffectiveHome = {
      mode: 'all',
      singleAccount: null,
      canUseAllMode: true,
      isUsingAllMode: true,
    };
    mockHomeAssetAccountInfo = {
      myTop10Accounts: [HD_ACCOUNT, SIMPLE_ACCOUNT],
      myTop10Addresses: [ADDR_HD.toLowerCase(), ADDR_SIMPLE.toLowerCase()],
    };

    const { result, rerender } = renderHook(() => useHomeAssetsScope());
    const initialScopeKey = result.current.scopeKey;

    // 同一组 Top-10 仅顺序调整（如余额/置顶微调）时 scopeKey 不变，避免重置折叠与滚动位置
    mockHomeAssetAccountInfo = {
      myTop10Accounts: [SIMPLE_ACCOUNT, HD_ACCOUNT],
      myTop10Addresses: [ADDR_SIMPLE.toLowerCase(), ADDR_HD.toLowerCase()],
    };
    rerender({});

    expect(result.current.scopeKey).toBe(initialScopeKey);
    expect(result.current.scopedAddresses).toEqual([
      ADDR_SIMPLE.toLowerCase(),
      ADDR_HD.toLowerCase(),
    ]);
  });
});
