import { act, renderHook } from '@testing-library/react-native';

const mockApprovalStatus = jest.fn();
let mockHasFetchedAccounts = true;
let mockStoreAccounts: Array<{
  address: string;
  type: string;
  brandName: string;
}> = [];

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

import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import {
  triggerApprovalAlertCounts,
  useApprovalAlert,
  useApprovalAlertTotal,
} from './approvals';

describe('useApprovalAlert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasFetchedAccounts = true;
    mockStoreAccounts = [];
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
});
