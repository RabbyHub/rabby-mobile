import { act, renderHook } from '@testing-library/react-native';

const mockApprovalStatus = jest.fn();
let mockHasFetchedAccounts = true;
let mockStoreAccounts: Array<{
  address: string;
  type: string;
  brandName: string;
}> = [];
let mockEffectiveHome: {
  isUsingAllMode: boolean;
  singleAccount: { address: string; type: string; brandName: string } | null;
} = {
  isUsingAllMode: true,
  singleAccount: null,
};

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

jest.mock('@/core/request', () => ({
  openapi: {
    approvalStatus: (...args: unknown[]) => mockApprovalStatus(...args),
  },
}));

jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    getState: () => ({ hasFetchedAccounts: mockHasFetchedAccounts }),
  },
}));

jest.mock('@/hooks/account', () => ({
  storeApiAccounts: {
    getAccounts: () => mockStoreAccounts,
  },
  useAccounts: jest.fn(),
}));

jest.mock('@/store/homeActiveAddress', () => ({
  getHomeEffectiveAddressSnapshot: () => mockEffectiveHome,
  useHomeEffectiveAddress: () => mockEffectiveHome,
}));

import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import {
  forceUpdateApprovalAlertCounts,
  triggerApprovalAlertCounts,
  useApprovalAlert,
  useApprovalAlertTotal,
  useHomeApprovalAlertCount,
} from './approvals';

describe('useApprovalAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasFetchedAccounts = true;
    mockStoreAccounts = [];
    mockEffectiveHome = {
      isUsingAllMode: true,
      singleAccount: null,
    };
  });

  it('loads only on demand and never exposes another account result', async () => {
    mockApprovalStatus.mockResolvedValue([
      {
        nft_approval_danger_cnt: 2,
        token_approval_danger_cnt: 3,
      },
    ]);
    const account = {
      address: '0x0000000000000000000000000000000000000001',
      type: KEYRING_TYPE.SimpleKeyring,
      brandName: 'Rabby',
    };
    const { result, rerender } = renderHook(
      ({ currentAccount }) => useApprovalAlert({ account: currentAccount }),
      { initialProps: { currentAccount: account } },
    );

    expect(mockApprovalStatus).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.loadApprovalStatus();
    });

    expect(mockApprovalStatus).toHaveBeenCalledTimes(1);
    expect(mockApprovalStatus).toHaveBeenCalledWith(account.address);
    expect(result.current.approvalRiskAlert).toBe(5);

    rerender({
      currentAccount: {
        ...account,
        address: '0x0000000000000000000000000000000000000002',
      },
    });
    expect(result.current.approvalRiskAlert).toBe(0);
    expect(mockApprovalStatus).toHaveBeenCalledTimes(1);
  });

  it('does not poison cooldown timestamp when accounts are not hydrated yet', async () => {
    mockApprovalStatus.mockResolvedValue([
      {
        nft_approval_danger_cnt: 1,
        token_approval_danger_cnt: 0,
      },
    ]);
    mockHasFetchedAccounts = false;
    mockStoreAccounts = [];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    expect(mockApprovalStatus).not.toHaveBeenCalled();

    mockHasFetchedAccounts = true;
    mockStoreAccounts = [
      {
        address: '0x0000000000000000000000000000000000000009',
        type: KEYRING_TYPE.SimpleKeyring,
        brandName: 'Rabby',
      },
    ];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    await Promise.resolve();
    expect(mockApprovalStatus).toHaveBeenCalledWith(
      '0x0000000000000000000000000000000000000009',
    );
  });

  it('deduplicates same address, bypasses TTL for newly imported accounts, and clears when only Watch/Safe remain', async () => {
    const addr1 = '0x00000000000000000000000000000000000000a1';
    const addr2 = '0x00000000000000000000000000000000000000b2';
    mockApprovalStatus.mockResolvedValue([
      {
        nft_approval_danger_cnt: 2,
        token_approval_danger_cnt: 1,
      },
    ]);

    // 同一地址不同大小写/类型只查一次且不重复累加 total
    mockStoreAccounts = [
      {
        address: addr1,
        type: KEYRING_TYPE.SimpleKeyring,
        brandName: 'Private Key',
      },
      {
        address: addr1.toUpperCase().replace('0X', '0x'),
        type: KEYRING_TYPE.HdKeyring,
        brandName: 'Mnemonic',
      },
    ];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(mockApprovalStatus).toHaveBeenCalledTimes(1);
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(3);

    // 10 分钟内导入新钱包，应绕过 TTL 补拉新地址告警
    mockStoreAccounts = [
      ...mockStoreAccounts,
      {
        address: addr2,
        type: KEYRING_TYPE.SimpleKeyring,
        brandName: 'Private Key',
      },
    ];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(mockApprovalStatus).toHaveBeenCalledWith(addr2);
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(6);

    // 10 分钟内删除其中一个可签名钱包，仍应绕过 TTL 重新计算告警总数（6 -> 3）
    mockStoreAccounts = [
      {
        address: addr1,
        type: KEYRING_TYPE.HdKeyring,
        brandName: 'Mnemonic',
      },
    ];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(3);

    // 删除可签名钱包只剩 Watch 地址时，清空旧告警红点
    mockStoreAccounts = [
      {
        address: '0x00000000000000000000000000000000000000c3',
        type: KEYRING_TYPE.WatchAddressKeyring,
        brandName: 'Watch Address',
      },
    ];
    triggerApprovalAlertCounts(10 * 60 * 1000);
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(0);
  });

  it('scopes home approval badge count to the active single address while keeping total for All Wallets', async () => {
    const addr1 = '0x00000000000000000000000000000000000000d1';
    const addr2 = '0x00000000000000000000000000000000000000d2';
    const watchAddr = '0x00000000000000000000000000000000000000d3';
    const safeAddr = '0x00000000000000000000000000000000000000d4';

    let safeDangerCnt = 4;
    mockApprovalStatus.mockImplementation(async (addr: string) => {
      if (addr === addr1) {
        return [{ nft_approval_danger_cnt: 2, token_approval_danger_cnt: 1 }];
      }
      if (addr === safeAddr) {
        return [
          {
            nft_approval_danger_cnt: safeDangerCnt,
            token_approval_danger_cnt: 0,
          },
        ];
      }
      return [{ nft_approval_danger_cnt: 0, token_approval_danger_cnt: 0 }];
    });

    mockStoreAccounts = [
      {
        address: addr1,
        type: KEYRING_TYPE.SimpleKeyring,
        brandName: 'Private Key',
      },
      {
        address: addr2,
        type: KEYRING_TYPE.HdKeyring,
        brandName: 'Mnemonic',
      },
      {
        address: watchAddr,
        type: KEYRING_TYPE.WatchAddressKeyring,
        brandName: 'Watch Address',
      },
      {
        address: safeAddr,
        type: KEYRING_TYPE.GnosisKeyring,
        brandName: 'Safe',
      },
    ];

    triggerApprovalAlertCounts(10 * 60 * 1000);
    await new Promise(resolve => setTimeout(resolve, 20));

    // All Wallets 模式展示全部自有钱包总数
    mockEffectiveHome = { isUsingAllMode: true, singleAccount: null };
    expect(renderHook(() => useHomeApprovalAlertCount()).result.current).toBe(
      3,
    );

    // 切到有风险的普通单地址（含混合大小写），展示该地址自身数量
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: {
        address: addr1.toUpperCase().replace('0X', '0x'),
        type: KEYRING_TYPE.SimpleKeyring,
        brandName: 'Private Key',
      },
    };
    expect(renderHook(() => useHomeApprovalAlertCount()).result.current).toBe(
      3,
    );

    // 切到无风险的普通单地址，必须显示 0，不能串入其他钱包的告警
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockStoreAccounts[1]!,
    };
    expect(renderHook(() => useHomeApprovalAlertCount()).result.current).toBe(
      0,
    );

    // 切到 Watch 单地址（即使同地址存在其他自有钱包），不展示告警红标，也不串其他钱包总数
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockStoreAccounts[2]!,
    };
    expect(renderHook(() => useHomeApprovalAlertCount()).result.current).toBe(
      0,
    );

    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: {
        address: addr1,
        type: KEYRING_TYPE.WatchAddressKeyring,
        brandName: 'Watch Address',
      },
    };
    expect(renderHook(() => useHomeApprovalAlertCount()).result.current).toBe(
      0,
    );

    // 切到 Safe 单地址时按需拉取该 Safe 地址自己的危险授权数（4），不污染 All Wallets total（仍为 3）
    mockApprovalStatus.mockClear();
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockStoreAccounts[3]!,
    };
    const safeHook = renderHook(() => useHomeApprovalAlertCount());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(mockApprovalStatus).toHaveBeenCalledTimes(1);
    expect(mockApprovalStatus).toHaveBeenCalledWith(safeAddr);
    expect(safeHook.result.current).toBe(4);
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(3);

    // TTL 内重新挂载不会重复请求同一 Safe 地址
    mockApprovalStatus.mockClear();
    const cachedSafeHook = renderHook(() => useHomeApprovalAlertCount());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(mockApprovalStatus).not.toHaveBeenCalled();
    expect(cachedSafeHook.result.current).toBe(4);

    // 首页下拉强刷时同步刷新当前 Safe 单地址的危险授权数（4 -> 1）
    safeDangerCnt = 1;
    await act(async () => {
      await forceUpdateApprovalAlertCounts();
    });
    expect(cachedSafeHook.result.current).toBe(1);
    expect(renderHook(() => useApprovalAlertTotal()).result.current).toBe(3);

    // 竞态验证：自动请求 A 晚于下拉强刷请求 B 返回时，旧结果不得覆盖新结果
    const raceSafeAddr = '0x00000000000000000000000000000000000000d5';
    let resolveStaleAuto!: (
      v: Array<{
        nft_approval_danger_cnt: number;
        token_approval_danger_cnt: number;
      }>,
    ) => void;
    let resolveFreshManual!: (
      v: Array<{
        nft_approval_danger_cnt: number;
        token_approval_danger_cnt: number;
      }>,
    ) => void;
    let raceCall = 0;
    mockApprovalStatus.mockImplementation(async (addr: string) => {
      if (addr === raceSafeAddr) {
        raceCall += 1;
        return new Promise(resolve => {
          if (raceCall === 1) {
            resolveStaleAuto = resolve;
          } else {
            resolveFreshManual = resolve;
          }
        });
      }
      return [{ nft_approval_danger_cnt: 0, token_approval_danger_cnt: 0 }];
    });
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: {
        address: raceSafeAddr,
        type: KEYRING_TYPE.GnosisKeyring,
        brandName: 'Safe',
      },
    };
    const raceHook = renderHook(() => useHomeApprovalAlertCount());
    const forcePromise = forceUpdateApprovalAlertCounts();

    // B（下拉强刷）先返回 3
    await act(async () => {
      resolveFreshManual([
        { nft_approval_danger_cnt: 3, token_approval_danger_cnt: 0 },
      ]);
      await forcePromise;
    });
    expect(raceHook.result.current).toBe(3);

    // A（旧自动请求）后返回 0，不能覆盖最新结果 3
    await act(async () => {
      resolveStaleAuto([
        { nft_approval_danger_cnt: 0, token_approval_danger_cnt: 0 },
      ]);
      await Promise.resolve();
    });
    expect(raceHook.result.current).toBe(3);
  });
});
