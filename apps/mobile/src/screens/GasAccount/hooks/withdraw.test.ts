import { renderHook, waitFor } from '@testing-library/react-native';
import { useWithdrawData } from './withdraw';

const mockAddress = '0x1111111111111111111111111111111111111111';
const mockSig = 'synthetic-gas-session';
const mockGetWithdrawList = jest.fn();

jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: [{ address: mockAddress }] }),
}));
jest.mock('./atom', () => ({
  useGasAccountSign: () => ({ sig: mockSig, accountId: mockAddress }),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getWithdrawList: (params: unknown) => mockGetWithdrawList(params),
  },
}));

it('uses the Gas Account session to fetch withdrawals without logging it', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const list = [{ recharge_addr: mockAddress, total_withdraw_limit: 12 }];
  mockGetWithdrawList.mockResolvedValueOnce(list);

  try {
    const { result } = renderHook(useWithdrawData);
    await waitFor(() => expect(result.current.withdrawList).toEqual(list));
    expect(mockGetWithdrawList).toHaveBeenCalledWith({
      id: mockAddress,
      sig: mockSig,
    });
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
