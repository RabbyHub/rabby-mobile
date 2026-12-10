import BigNumber from 'bignumber.js';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import type { SignatureFlowState } from '@/components2024/MiniSignV2/state/types';
import { watchDepositNativeMaxFee } from './depositNativeMax';

describe('native deposit MAX', () => {
  const txs = [{ chainId: 1, value: '0x20' }] as Tx[];
  const maxGasCostAmount = new BigNumber('0.002');
  const base = {
    fingerprint: buildFingerprint(txs),
    isGasNotEnough: true,
    noCustomRPC: true,
    selectedGasCost: { maxGasCostAmount },
  };

  it.each<[string, object]>([
    ['gasless', { useGasless: true }],
    [
      'funded GasAccount',
      {
        gasMethod: 'gasAccount',
        gasAccount: { balance_is_enough: true, is_gas_account: true },
      },
    ],
    [
      'manually selected GasAccount',
      { gasMethod: 'gasAccount', manualGasMethod: 'gasAccount' },
    ],
    ['another fee token', { gasToken: { tokenId: 'other' } }],
    ['sufficient balance after MAX rounding', { isGasNotEnough: false }],
    ['outdated quote', { fingerprint: 'old' }],
    ['pending sponsorship check', { gasPaymentPending: true }],
  ])('keeps the full input for %s', (_, overrides) => {
    const onReserve = jest.fn();
    watchDepositNativeMaxFee(
      {
        getState: () =>
          ({
            status: 'ready',
            ctx: { ...base, ...overrides },
          } as SignatureFlowState),
        subscribe: () => () => {},
      },
      txs,
      'eth',
      onReserve,
    );
    expect(onReserve).not.toHaveBeenCalled();
  });

  it.each(['native', 'gasAccount'] as const)(
    'reserves once for %s when no sponsor can pay',
    gasMethod => {
      const onReserve = jest.fn();
      let checking = true;
      let notify = () => {};
      const unsubscribe = jest.fn();
      const stop = watchDepositNativeMaxFee(
        {
          getState: () =>
            ({
              status: 'ready',
              ctx: {
                ...base,
                gasPaymentPending: checking,
                gasMethod,
                gasAccount: { balance_is_enough: false },
              },
            } as SignatureFlowState),
          subscribe(listener) {
            notify = () => listener({ status: 'ready' });
            return unsubscribe;
          },
        },
        txs,
        'eth',
        onReserve,
      );
      checking = false;
      notify();
      notify();
      expect(onReserve).toHaveBeenCalledTimes(1);
      expect(onReserve).toHaveBeenCalledWith(maxGasCostAmount);
      stop();
      expect(unsubscribe).toHaveBeenCalled();
    },
  );
});
