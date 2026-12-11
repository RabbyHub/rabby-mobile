import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { intToHex } from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';

export const PRE_EXEC_RETRY_INTERVAL = 1000;

type PreExecResult = { pre_exec: { success: boolean } };

export function buildPreExecRetryParams({
  tx,
  originalNonce,
  realNonce,
  isGnosisAccount,
  manualGasLimit,
  dappGasLimit,
  support1559,
  maxPriorityFee,
  updateNonce,
}: {
  tx: Tx;
  originalNonce: string;
  realNonce: string;
  isGnosisAccount: boolean;
  manualGasLimit?: string;
  dappGasLimit?: string;
  support1559: boolean;
  maxPriorityFee: number;
  updateNonce: boolean;
}) {
  // Safe's editable nonce belongs to the inner transaction.
  const nonce = (!isGnosisAccount && realNonce) || originalNonce;
  const retryTx: Tx = {
    ...tx,
    value: tx.value || '0x0',
    nonce,
    gas: manualGasLimit ?? dappGasLimit ?? '',
    ...(support1559 && {
      maxPriorityFeePerGas:
        maxPriorityFee < 0
          ? tx.maxFeePerGas
          : intToHex(Math.round(maxPriorityFee)),
    }),
  };
  return { tx: retryTx, updateNonce: updateNonce && nonce === originalNonce };
}

export function createPreExecRetry<Request, Result extends PreExecResult>(
  preExec: (request: Request) => Promise<Result>,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;

  const cancel = () => {
    generation++;
    clearTimeout(timer);
    timer = undefined;
  };

  const schedule = ({
    getRequest,
    isCurrent,
    onSuccess,
  }: {
    getRequest: () => Promise<Request>;
    isCurrent: () => boolean;
    onSuccess: (
      result: Result,
      request: Request,
      isActive: () => boolean,
    ) => Promise<boolean>;
  }) => {
    cancel();
    const current = generation;
    const isActive = () => current === generation && isCurrent();

    const attempt = async () => {
      if (!isActive()) {
        return;
      }
      try {
        const request = await getRequest();
        if (!isActive()) {
          return;
        }
        const result = await preExec(request);
        if (!isActive()) {
          return;
        }
        if (
          result.pre_exec.success &&
          (await onSuccess(result, request, isActive))
        ) {
          return;
        }
      } catch {
        // Transient request or result-preparation failures leave the current UI intact.
      }
      if (isActive()) {
        timer = setTimeout(attempt, PRE_EXEC_RETRY_INTERVAL);
      }
    };
    timer = setTimeout(attempt, PRE_EXEC_RETRY_INTERVAL);
  };

  return { schedule, cancel };
}
