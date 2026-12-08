import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import type { Account } from '@/core/startupServices/preference';
import {
  isAccountSupportMiniApproval,
  isHardWareAccountAccountSupportMiniApproval,
} from '@/utils/miniApprovalAccount';
import { resolveStoredGasSelection } from '@/components2024/MiniSignV2/domain/gasSelection';
import { useSignatureStoreOf } from '@/components2024/MiniSignV2/state/useSignatureStore';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import type { SignatureFlowState } from '@/components2024/MiniSignV2/state/types';
import { useMiniSigner, type SimpleSignConfig } from './useSigner';

export function useDepositSigner({
  account,
  txs,
  active,
  ga,
}: {
  account?: Account | null;
  txs: Tx[];
  active: boolean;
  ga?: SimpleSignConfig['ga'];
}) {
  const supported = isAccountSupportMiniApproval(account?.type);
  const { instance, prefetch, openDirect, openUI } = useMiniSigner({
    account: account!,
    isolateGasStore: true,
  });
  const request = useMemo(
    () =>
      active && account && supported && txs.length
        ? {
            txs,
            ga,
            inlineDeposit: true,
            autoUseGasFree: true,
          }
        : undefined,
    [active, account, supported, txs, ga],
  );
  const current = useRef(request);
  const [gasResult, setGasResult] = useState<{
    batch: NonNullable<typeof request>;
    prepared: boolean;
  }>();
  const lastPrefetch = useRef<typeof request>(undefined);
  const inFlight = useRef(false);
  useLayoutEffect(() => {
    current.current = request;
    return () => {
      current.current = undefined;
      // A hardware approval may remain open while the underlying form changes.
      if (instance.getState().status === 'ui-open') {
        instance.close();
      }
    };
  }, [instance, request]);

  const retry = useMemoizedFn(() => {
    if (current.current && !inFlight.current) {
      // SignatureManager publishes preparation failures to the inline row.
      const batch = current.current;
      const previousContext =
        lastPrefetch.current === batch ? instance.getState().ctx : undefined;
      const selectedGas = previousContext?.selectedGas;
      if (lastPrefetch.current !== batch) {
        instance.clearManualGasMethod();
        lastPrefetch.current = batch;
      }
      setGasResult(undefined);
      const config = selectedGas
        ? {
            ...batch,
            txs: previousContext?.txs ?? batch.txs,
            gasSelection: {
              lastSelection: resolveStoredGasSelection({
                gasLevel: selectedGas.level,
                gasPrice: selectedGas.price,
              }),
            },
          }
        : batch;
      const finish = (prepared: boolean) => {
        if (current.current === batch) {
          setGasResult({ batch, prepared });
        }
      };
      prefetch(config).then(
        () => finish(true),
        () => finish(false),
      );
    }
  });
  useEffect(() => {
    if (request) {
      retry();
    } else if (!inFlight.current) {
      instance.close();
    }
  }, [instance, request, retry]);

  const hasCurrentGasResult = !!request && gasResult?.batch === request;
  const canSubmit = (state: SignatureFlowState) =>
    hasCurrentGasResult &&
    !!gasResult?.prepared &&
    state.status === 'ready' &&
    !!state.ctx?.txsCalc.length &&
    !state.ctx.disabledProcess;
  const ready = useSignatureStoreOf(instance, canSubmit);
  const submit = useMemoizedFn(async () => {
    if (!request || inFlight.current || !canSubmit(instance.getState())) {
      throw MINI_SIGN_ERROR.CANT_PROCESS;
    }
    inFlight.current = true;
    const hardware = isHardWareAccountAccountSupportMiniApproval(account?.type);
    try {
      const sign = hardware ? openUI : openDirect;
      const ctx = instance.getState().ctx;
      return await sign(request, () => {
        const state = instance.getState();
        return (
          current.current === request && state.ctx === ctx && canSubmit(state)
        );
      });
    } finally {
      inFlight.current = false;
      if (
        current.current &&
        (current.current !== request ||
          (!hardware && instance.getState().status === 'idle'))
      ) {
        retry();
      }
    }
  });
  return {
    instance,
    supported,
    disabled: !ready,
    retry,
    submit,
    hasCurrentGasResult,
  };
}
