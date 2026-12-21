import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { Account } from '@/core/startupServices/preference';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { useDepositSigner } from './useDepositSigner';

const mockReady: {
  status: string;
  ctx: {
    txsCalc: unknown[];
    gasFeeTooHigh: boolean;
    selectedGas?: { level: string; price: number } | null;
  };
} = {
  status: 'ready',
  ctx: { txsCalc: [{}], gasFeeTooHigh: false },
};
const mockInstance = {
  close: jest.fn(),
  clearManualGasMethod: jest.fn(),
  getState: () => mockReady,
};
const mockSigner = {
  instance: mockInstance,
  prefetch: jest.fn(),
  openDirect: jest.fn(),
  openUI: jest.fn(),
  resetGasStore: jest.fn(),
};
const mockUseMiniSigner = jest.fn((_opts?: unknown) => mockSigner);
jest.mock('./useSigner', () => ({
  useMiniSigner: (opts: unknown) => mockUseMiniSigner(opts),
}));
jest.mock('@/components2024/MiniSignV2/state/useSignatureStore', () => ({
  useSignatureStoreOf: (_instance: unknown, selector: Function) =>
    selector(mockReady),
}));
jest.mock('@/components2024/MiniSignV2/state/SignatureManager', () => ({
  MINI_SIGN_ERROR: { CANT_PROCESS: 'Can not process' },
}));
jest.mock('@/utils/miniApprovalAccount', () => ({
  isAccountSupportMiniApproval: (type: string) =>
    ['local', 'hardware'].includes(type),
  isHardWareAccountAccountSupportMiniApproval: (type: string) =>
    type === 'hardware',
}));

const local = { type: 'local' } as Account;
const hardware = { type: 'hardware' } as Account;
const batch = [{ chainId: 1, data: '0x01' }] as Tx[];
const nextBatch = [{ chainId: 1, data: '0x02' }] as Tx[];
const bscBatch = [{ chainId: 56, data: '0x03' }] as Tx[];
const mount = (initialAccount = local, initialChainServerId?: string) =>
  renderHook(
    ({
      account,
      txs,
      chainServerId,
    }: {
      account: Account;
      txs: Tx[];
      chainServerId?: string;
    }) =>
      useDepositSigner({
        account,
        txs,
        active: true,
        chainServerId,
      }),
    {
      initialProps: {
        account: initialAccount,
        txs: batch,
        chainServerId: initialChainServerId,
      },
    },
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockUseMiniSigner.mockImplementation(() => mockSigner);
  mockReady.status = 'ready';
  mockReady.ctx = { txsCalc: [{}], gasFeeTooHigh: false };
  mockSigner.prefetch.mockResolvedValue(undefined);
  mockSigner.openDirect.mockResolvedValue(['hash']);
  mockSigner.openUI.mockResolvedValue(['hash']);
});

it.each([local, hardware])(
  'signs the same prepared deposit for a $type wallet',
  async account => {
    const { result } = mount(account);
    await waitFor(() => expect(result.current.disabled).toBe(false));
    await expect(result.current.submit()).resolves.toEqual(['hash']);
    const open = account === local ? mockSigner.openDirect : mockSigner.openUI;
    expect(open.mock.calls[0][0]).toBe(mockSigner.prefetch.mock.calls[0][0]);
    expect(open.mock.calls[0][0]).toMatchObject({
      inlineDeposit: true,
      autoUseGasFree: true,
    });
  },
);

it('invalidates an authorization if the deposit changes during unlock', async () => {
  let finishUnlock!: () => void;
  mockSigner.openDirect.mockImplementation(
    (_cfg, isCurrent) =>
      new Promise((resolve, reject) => {
        finishUnlock = () =>
          isCurrent() ? resolve(['stale']) : reject('cancelled');
      }),
  );
  const { result, rerender } = mount();
  await waitFor(() => expect(result.current.disabled).toBe(false));
  expect(result.current.hasCurrentGasResult).toBe(true);
  const pending = result.current.submit();
  rerender({ account: local, txs: nextBatch });
  expect(result.current.disabled).toBe(true);
  expect(result.current.hasCurrentGasResult).toBe(false);
  await act(async () => {
    finishUnlock();
    await expect(pending).rejects.toBe('cancelled');
  });
  await waitFor(() => expect(result.current.disabled).toBe(false));
  expect(mockSigner.prefetch.mock.lastCall?.[0].txs).toBe(nextBatch);
});

it('can retry a preparation failure without opening either signer', async () => {
  mockSigner.prefetch.mockRejectedValueOnce(new Error('offline'));
  const { result } = mount();
  await act(async () => {});
  expect(result.current.disabled).toBe(true);
  expect(result.current.hasCurrentGasResult).toBe(true);
  await act(async () => result.current.retry());
  expect(result.current.disabled).toBe(false);
  expect(mockSigner.openDirect).not.toHaveBeenCalled();
  expect(mockSigner.openUI).not.toHaveBeenCalled();
});

it('dismisses a pending hardware confirmation when the form changes', async () => {
  const { result, rerender } = mount(hardware);
  await waitFor(() => expect(result.current.disabled).toBe(false));
  mockSigner.openUI.mockImplementation(() => {
    mockReady.status = 'ui-open';
    return new Promise((_resolve, reject) => {
      mockInstance.close.mockImplementationOnce(() => {
        mockReady.status = 'ready';
        reject('cancelled');
      });
    });
  });
  const pending = result.current.submit();
  rerender({ account: hardware, txs: nextBatch });
  await act(async () => {
    await expect(pending).rejects.toBe('cancelled');
  });
  expect(mockInstance.close).toHaveBeenCalledTimes(1);
  expect(mockSigner.prefetch.mock.lastCall?.[0].txs).toBe(nextBatch);
});

it('does not re-estimate the dismissed hardware deposit after cancellation', async () => {
  const { result } = mount(hardware);
  await waitFor(() => expect(result.current.disabled).toBe(false));
  mockSigner.openUI.mockImplementationOnce(async () => {
    mockReady.status = 'idle';
    throw new Error('cancelled');
  });
  await expect(result.current.submit()).rejects.toThrow('cancelled');
  expect(mockSigner.prefetch).toHaveBeenCalledTimes(1);
});

it('forwards chainServerId with autoResetGasStoreOnChainChange and resets custom gas across chains without overriding target fixed gas', async () => {
  const { result, rerender } = mount(local, 'eth');
  await waitFor(() => expect(result.current.disabled).toBe(false));
  expect(mockUseMiniSigner).toHaveBeenCalledWith({
    account: local,
    chainServerId: 'eth',
    autoResetGasStoreOnChainChange: true,
    isolateGasStore: true,
  });

  mockReady.ctx = {
    txsCalc: [{}],
    gasFeeTooHigh: false,
    selectedGas: { level: 'custom', price: 510_000_000_000 },
  };
  mockSigner.prefetch.mockClear();

  rerender({ account: local, txs: bscBatch, chainServerId: 'bsc' });
  await waitFor(() => expect(result.current.disabled).toBe(false));

  expect(mockSigner.resetGasStore).toHaveBeenCalledTimes(1);
  expect(mockInstance.close).toHaveBeenCalledTimes(1);
  expect(mockSigner.prefetch).toHaveBeenCalledTimes(1);
  expect(mockSigner.prefetch.mock.calls[0][0]).toEqual({
    txs: bscBatch,
    ga: undefined,
    inlineDeposit: true,
    autoUseGasFree: true,
  });
});
