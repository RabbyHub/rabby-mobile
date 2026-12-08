import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type BigNumber from 'bignumber.js';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import type { SignatureManager } from '@/components2024/MiniSignV2/state/SignatureManager';
import { canPayWithMiniSignGasAccount } from '@/components2024/MiniSignV2/state/gasPaymentState';

/** Quote MAX at full balance first. Reserve fees only when this batch needs them. */
export function watchDepositNativeMaxFee(
  instance: Pick<SignatureManager, 'subscribe' | 'getState'>,
  txs: Tx[],
  tokenId: string,
  onReserve: (fee: BigNumber) => void,
) {
  const fingerprint = buildFingerprint(txs);
  let applied = false;
  const checkFee = () => {
    const { status, ctx } = instance.getState();
    if (
      applied ||
      status !== 'ready' ||
      ctx?.fingerprint !== fingerprint ||
      ctx.gasPaymentPending ||
      !ctx.isGasNotEnough ||
      ctx.useGasless
    ) {
      return;
    }
    if (
      ctx.gasMethod === 'gasAccount' &&
      (ctx.manualGasMethod === 'gasAccount' ||
        canPayWithMiniSignGasAccount(ctx))
    ) {
      return;
    }
    if (ctx.gasToken && !isSameAddress(ctx.gasToken.tokenId, tokenId)) {
      return;
    }
    const fee = ctx.selectedGasCost?.maxGasCostAmount;
    if (!fee?.gt(0)) {
      return;
    }
    applied = true;
    onReserve(fee);
  };
  const unsubscribe = instance.subscribe(checkFee);
  checkFee();
  return unsubscribe;
}
