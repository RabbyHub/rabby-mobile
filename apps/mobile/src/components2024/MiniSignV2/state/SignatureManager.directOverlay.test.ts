import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { GasLevel } from '@rabby-wallet/rabby-api/dist/types';
import type { SignerCtx } from '../domain/ctx';
import { signatureService } from '../services/SignatureService';
import { getDirectOverlayPhase } from './directOverlay';
import { getMiniSignGaslessDisplay } from './gasPaymentState';
import { MINI_SIGN_ERROR, SignatureManager } from './SignatureManager';
import type { SignatureRequest } from './types';

// Only process boundaries are replaced: the signing service (network and
// keyring), hardware transports and the transaction history store.
jest.mock('../services/SignatureService', () => ({
  signatureService: {
    fingerprint: (txs: unknown) => JSON.stringify(txs),
    prepare: jest.fn(),
    updateGas: jest.fn(),
    openUI: jest.fn(),
    send: jest.fn(),
  },
}));
jest.mock('@/core/apis', () => ({ apiLedger: {}, apiOneKey: {} }));
jest.mock('@/hooks/ledger/useLedgerStatus', () => ({
  callConnectLedgerModal: jest.fn(),
  setLedgerStatus: jest.fn(),
}));
jest.mock('@/hooks/onekey/useOneKeyStatus', () => ({
  callConnectOneKeyModal: jest.fn(),
  setOneKeyStatus: jest.fn(),
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    removeSigningTx: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('./MiniSignGasPanelController', () => ({
  getMiniSignGasPanelController: () => ({ reset: jest.fn() }),
}));
jest.mock('./blockedAddressDialog', () => ({
  showBlockedAddressDialog: jest.fn(),
}));
jest.mock('@/utils/chain', () => ({ findChain: jest.fn() }));

const prepare = signatureService.prepare as jest.Mock;
const send = signatureService.send as jest.Mock;

const request = {
  txs: [{ chainId: 56, from: '0x1', to: '0x2' }],
  config: { account: { type: KEYRING_CLASS.PRIVATE_KEY, address: '0x1' } },
} as unknown as SignatureRequest;

const preparedCtx = {
  mode: 'ui',
  txs: request.txs,
  chainId: 56,
  txsCalc: [{ preExecResult: { pre_exec: { success: true } } }],
  gasMethod: 'native',
  checkErrors: [],
} as unknown as SignerCtx;

beforeEach(() => {
  prepare.mockReset();
  send.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('SignatureManager direct overlay', () => {
  it('drops the overlay when a prefetch fails after direct signing started', async () => {
    let failPrepare: (error: Error) => void = () => undefined;
    prepare.mockReturnValue(
      new Promise((_, reject) => {
        failPrepare = reject;
      }),
    );
    const manager = new SignatureManager();

    manager.prefetch(request).catch(() => undefined);
    const result = manager.openDirect(request);
    // The user tapped Confirm while the prefetch was still running.
    expect(getDirectOverlayPhase(manager.getState())).toBe('prefetching');

    failPrepare(new Error('rpc down'));
    await expect(result).rejects.toThrow(MINI_SIGN_ERROR.PREFETCH_FAILURE);

    expect(manager.getState().status).toBe('prefetch_failure');
    expect(getDirectOverlayPhase(manager.getState())).toBeNull();
  });

  it('drops the overlay when sending fails with the error UI hidden', async () => {
    prepare.mockResolvedValue(preparedCtx);
    let failSend: (value: unknown) => void = () => undefined;
    send.mockReturnValue(
      new Promise(resolve => {
        failSend = resolve;
      }),
    );
    const manager = new SignatureManager();

    await manager.prefetch(request);
    const result = manager.openDirect(request, { isHideErrorUI: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(getDirectOverlayPhase(manager.getState())).toBe('signing');

    failSend({ error: { description: 'user rejected' } });
    await expect(result).rejects.toBe('user rejected');

    expect(manager.getState().status).toBe('ready');
    expect(getDirectOverlayPhase(manager.getState())).toBeNull();
  });

  it('retries a failed direct signing in place, without opening the signing sheet', async () => {
    prepare.mockResolvedValue(preparedCtx);
    send.mockResolvedValueOnce({
      error: { status: 'FAILED', description: 'Transaction is rejected' },
    });
    const manager = new SignatureManager();

    await manager.prefetch(request);
    const result = manager.openDirect(request);
    await new Promise(resolve => setTimeout(resolve, 0));

    // The error sheet is up: no blocker, but the flow is still direct.
    expect(manager.getState().status).toBe('error');
    expect(manager.getState().ctx?.mode).toBe('direct');
    expect(getDirectOverlayPhase(manager.getState())).toBeNull();

    let finishRetry: (value: unknown) => void = () => undefined;
    send.mockReturnValueOnce(
      new Promise(resolve => {
        finishRetry = resolve;
      }),
    );
    const retried = manager.retry();

    // Retrying signs again under the direct blocker; the signing sheet only
    // opens for mode 'ui'.
    expect(manager.getState().status).toBe('signing');
    expect(manager.getState().ctx?.mode).toBe('direct');
    expect(getDirectOverlayPhase(manager.getState())).toBe('signing');
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ retry: true }),
    );

    finishRetry([{ txHash: '0xabc' }]);
    await retried;
    await expect(result).resolves.toEqual(['0xabc']);
    expect(manager.getState().status).toBe('idle');
  });

  it('leaves direct mode when a failed direct signing is cancelled', async () => {
    prepare.mockResolvedValue(preparedCtx);
    send.mockResolvedValueOnce({
      error: { status: 'FAILED', description: 'Transaction is rejected' },
    });
    const manager = new SignatureManager();

    await manager.prefetch(request);
    const result = manager.openDirect(request);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(manager.getState().status).toBe('error');

    manager.close();

    await expect(result).rejects.toBe(MINI_SIGN_ERROR.USER_CANCELLED);
    expect(manager.getState().status).toBe('idle');
    expect(getDirectOverlayPhase(manager.getState())).toBeNull();
  });

  it('keeps the overlay for the whole of a successful direct signing', async () => {
    prepare.mockResolvedValue(preparedCtx);
    let finishSend: (value: unknown) => void = () => undefined;
    send.mockReturnValue(
      new Promise(resolve => {
        finishSend = resolve;
      }),
    );
    const manager = new SignatureManager();

    await manager.prefetch(request);
    const result = manager.openDirect(request);
    await Promise.resolve();
    await Promise.resolve();
    expect(getDirectOverlayPhase(manager.getState())).toBe('signing');

    finishSend([{ txHash: '0xabc' }]);
    await expect(result).resolves.toEqual(['0xabc']);

    expect(manager.getState().status).toBe('idle');
  });
});

describe('SignatureManager Perps deposit gas payment', () => {
  const deposit = {
    ...request,
    config: { ...request.config, inlineDeposit: true, autoUseGasFree: true },
  };
  const gasAccount = {
    balance_is_enough: true,
    is_gas_account: true,
    chain_not_support: false,
  };
  const eligibleCtx = {
    ...preparedCtx,
    txsCalc: [
      { tx: request.txs[0], preExecResult: { pre_exec: { success: true } } },
    ],
    noCustomRPC: true,
    nativeTokenBalance: '100',
    gasless: { is_gasless: true },
    gasAccount,
  } as unknown as SignerCtx;

  async function startHardwareDeposit() {
    const manager = new SignatureManager();
    const hardwareDeposit = {
      ...deposit,
      config: {
        ...deposit.config,
        account: {
          ...deposit.config.account,
          type: KEYRING_CLASS.HARDWARE.LEDGER,
        },
      },
    };
    prepare.mockResolvedValue(eligibleCtx);
    (signatureService.openUI as jest.Mock).mockResolvedValue(eligibleCtx);
    await manager.prefetch(hardwareDeposit);
    const result = manager.startUI(hardwareDeposit);
    await Promise.resolve();
    await Promise.resolve();
    expect(manager.getState().status).toBe('ui-open');
    return { manager, result };
  }

  it('continues the same hardware deposit when Retry succeeds', async () => {
    const { manager, result } = await startHardwareDeposit();
    send
      .mockResolvedValueOnce({
        error: { status: 'REJECTED', description: 'Rejected on device' },
      })
      .mockResolvedValueOnce([{ txHash: '0xdeposit' }]);
    await manager.send();
    expect(manager.getState()).toMatchObject({
      status: 'error',
      error: { description: 'Rejected on device' },
      ctx: { signInfo: { status: 'signing' } },
    });
    await manager.retry();
    expect(send.mock.lastCall?.[0].retry).toBe(true);
    await expect(result).resolves.toEqual(['0xdeposit']);
    expect(manager.getState().status).toBe('idle');
  });

  it('keeps a repeated failure available until the user chooses Cancel', async () => {
    const { manager, result } = await startHardwareDeposit();
    send.mockRejectedValue(new Error('Device refused'));
    await manager.send();
    await manager.retry();
    expect(send).toHaveBeenCalledTimes(2);
    expect(manager.getState()).toMatchObject({
      status: 'error',
      error: { description: 'Device refused' },
    });
    manager.close();
    await expect(result).rejects.toBe(MINI_SIGN_ERROR.USER_CANCELLED);
    expect(manager.getState().status).toBe('idle');
  });

  it('pays natively when gas is sufficient even if eligible for Free Gas', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(eligibleCtx);
    send.mockResolvedValue([{ txHash: '0xabc' }]);
    await manager.prefetch(deposit);
    expect(
      getMiniSignGaslessDisplay(manager.getState().ctx, deposit.config),
    ).toMatchObject({ showGasLess: false, useGasLess: false });
    await manager.openDirect(deposit);
    expect(send.mock.calls[0][0].ctx.useGasless).toBeFalsy();
  });

  it('offers a promotion without automatically selecting it when native gas is sufficient', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue({
      ...eligibleCtx,
      gasless: {
        is_gasless: true,
        promotion: { config: { theme_color: 'blue' } },
      },
    });
    await manager.prefetch(deposit);
    expect(
      getMiniSignGaslessDisplay(manager.getState().ctx, deposit.config),
    ).toMatchObject({
      showGasLess: true,
      useGasLess: false,
    });
    manager.toggleGasless(true);
    expect(manager.getState().ctx?.useGasless).toBe(true);
  });

  const shortCtx = {
    ...eligibleCtx,
    isGasNotEnough: true,
    checkErrors: [{ code: 3001, level: 'forbidden', msg: 'Insufficient gas' }],
  } as SignerCtx;

  it('automatically covers a gas shortage unless a payment is explicitly chosen', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(shortCtx);
    send.mockResolvedValue([{ txHash: '0xabc' }]);
    await manager.prefetch(deposit);
    expect(manager.getState().ctx).toMatchObject({
      useGasless: true,
      disabledProcess: false,
    });
    manager.setGasMethod('gasAccount', { manual: true });
    expect(manager.getState().ctx).toMatchObject({
      useGasless: false,
      gasMethod: 'gasAccount',
    });
    manager.setGasMethod('native', { manual: true });
    expect(manager.getState().ctx).toMatchObject({
      useGasless: false,
      gasMethod: 'native',
    });
    manager.toggleGasless(true);
    await manager.openDirect(deposit);
    expect(send.mock.calls[0][0].ctx).toMatchObject({
      useGasless: true,
      gasMethod: 'native',
    });
  });

  it.each([KEYRING_CLASS.HARDWARE.LEDGER, KEYRING_CLASS.HARDWARE.ONEKEY])(
    'shows %s the selected Free Gas when gas is insufficient',
    async type => {
      const manager = new SignatureManager();
      prepare.mockResolvedValue(shortCtx);
      const config = {
        ...deposit.config,
        account: { ...deposit.config.account, type },
      };
      await manager.prefetch({ ...deposit, config });
      expect(
        getMiniSignGaslessDisplay(manager.getState().ctx, config),
      ).toMatchObject({ showGasLess: true, useGasLess: true });
      manager.setGasMethod('native', { manual: true });
      expect(
        getMiniSignGaslessDisplay(manager.getState().ctx, config),
      ).toMatchObject({ showGasLess: true, useGasLess: false });
      manager.toggleGasless(true);
      expect(
        getMiniSignGaslessDisplay(manager.getState().ctx, config).useGasLess,
      ).toBe(true);
    },
  );

  it('keeps the existing native default for other signers and for a custom RPC', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(shortCtx);
    await manager.prefetch(request);
    expect(manager.getState().ctx?.useGasless).toBeFalsy();
    prepare.mockResolvedValue({ ...shortCtx, noCustomRPC: false });
    await manager.prefetch(deposit);
    expect(manager.getState().ctx?.useGasless).toBeFalsy();
  });

  it('rechecks subsidy after a price edit and disables submission while recalculating', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(shortCtx);
    await manager.prefetch(deposit);
    let resolveGas: (ctx: SignerCtx) => void = () => undefined;
    const updateGas = jest.mocked(signatureService.updateGas);
    updateGas.mockReturnValueOnce(
      new Promise(resolve => {
        resolveGas = resolve;
      }),
    );
    const gas = { level: 'fast', price: 200 } as GasLevel;
    const pending = manager.updateGas(gas);
    expect(manager.getState().ctx?.disabledProcess).toBe(true);
    resolveGas({
      ...eligibleCtx,
      gasless: { ...eligibleCtx.gasless!, is_gasless: false },
      selectedGas: gas,
    });
    await pending;
    expect(manager.getState().ctx).toMatchObject({
      useGasless: false,
      disabledProcess: false,
    });
    updateGas.mockResolvedValueOnce({
      ...eligibleCtx,
      gasless: undefined,
      gasAccount: undefined,
      isGasNotEnough: true,
      checkErrors: [{ code: 3001, level: 'forbidden', msg: 'insufficient' }],
    });
    await manager.updateGas(gas);
    expect(manager.getState().ctx).toMatchObject({
      disabledProcess: true,
      useGasless: false,
    });
    updateGas.mockResolvedValueOnce(shortCtx);
    await manager.updateGas(gas);
    expect(manager.getState().ctx?.useGasless).toBe(true);
  });

  it.each([
    ['funded', { balance_is_enough: true }, false],
    ['insufficient', { balance_is_enough: false }, true],
    ['failed check', { err_msg: 'unavailable' }, true],
  ] as const)(
    'allows a Perps deposit to use GasAccount when it can pay (%s)',
    async (_, availability, disabledProcess) => {
      const manager = new SignatureManager();
      prepare.mockResolvedValue({
        ...eligibleCtx,
        gasAccount: { ...gasAccount, ...availability },
        gasless: { is_gasless: false },
        isGasNotEnough: true,
        checkErrors: [{ code: 3001, level: 'forbidden' }],
      });
      await manager.prefetch(deposit);
      expect(manager.getState().ctx).toMatchObject({
        gasMethod: 'gasAccount',
        disabledProcess,
      });
    },
  );

  it('routes failure after an inline gas edit back to prefetch and never sends the stale quote', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(shortCtx);
    await manager.prefetch(deposit);
    jest
      .mocked(signatureService.updateGas)
      .mockRejectedValueOnce(new Error('quote unavailable'));
    await expect(
      manager.updateGas({ level: 'fast', price: 200 } as GasLevel),
    ).rejects.toThrow('quote unavailable');
    expect(manager.getState()).toMatchObject({
      status: 'prefetch_failure',
      ctx: { disabledProcess: true, useGasless: false },
    });
    await manager.prefetch(deposit);
    expect(manager.getState()).toMatchObject({
      status: 'ready',
      ctx: { disabledProcess: false, useGasless: true },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('retries a failed gas edit in an open signing sheet without submitting', async () => {
    const manager = new SignatureManager();
    prepare.mockResolvedValue(shortCtx);
    await manager.prefetch(deposit);
    jest.mocked(signatureService.openUI).mockResolvedValueOnce(shortCtx);
    await manager.openUI(deposit);
    const updateGas = jest.mocked(signatureService.updateGas);
    updateGas.mockRejectedValueOnce(new Error('quote unavailable'));
    await expect(
      manager.updateGas({ level: 'fast', price: 200 } as GasLevel),
    ).rejects.toThrow('quote unavailable');
    expect(manager.getState()).toMatchObject({
      status: 'error',
      ctx: { disabledProcess: true },
    });
    updateGas.mockResolvedValueOnce(shortCtx);
    await manager.retry();
    expect(manager.getState()).toMatchObject({
      status: 'ui-open',
      ctx: { disabledProcess: false, useGasless: true },
    });
    await manager.retry();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['fee only', '0x64', [3001], true, false],
    ['insufficient transfer value', '0x65', [3001], true, true],
    ['insufficient gas limit', '0x0', [3001, 3006], true, true],
    ['failed simulation', '0x0', [], false, true],
  ] as const)(
    'keeps deposit checks for %s',
    async (_, value, codes, success, disabled) => {
      const manager = new SignatureManager();
      prepare.mockResolvedValue({
        ...eligibleCtx,
        isGasNotEnough: codes.some(code => code === 3001),
        checkErrors: codes.map(code => ({ code, level: 'forbidden' })),
        txsCalc: [
          {
            tx: { ...request.txs[0], value },
            preExecResult: { pre_exec: { success } },
          },
        ],
      });
      await manager.prefetch(deposit);
      expect(manager.getState().ctx?.disabledProcess).toBe(disabled);
    },
  );
});


it.each([true, false])('returns expiry to the caller for quote refresh, hidden UI=%s', async isHideErrorUI => {
  prepare.mockResolvedValue(preparedCtx);
  send.mockResolvedValue({ error: { code: 'QUOTE_EXPIRED', status: 'FAILED', description: 'expired' } });
  const manager = new SignatureManager();
  await manager.prefetch(request);
  await expect(manager.openDirect(request, { isHideErrorUI })).rejects.toMatchObject({ code: 'QUOTE_EXPIRED' });
  expect(getDirectOverlayPhase(manager.getState())).toBeNull();
});
