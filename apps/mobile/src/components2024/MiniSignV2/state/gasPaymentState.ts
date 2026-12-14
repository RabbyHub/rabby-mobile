import { shouldAutoSwitchToApprovalGasAccount } from '@/components/Approval/components/TxComponents/GasSelector/approvalGasDisplay';

import BigNumber from 'bignumber.js';
import type { SignerConfig } from '../domain/types';
import type { SignerCtx } from '../domain/ctx';
import { isAccountSupportMiniApproval } from '@/utils/miniApprovalAccount';

type MiniSignGasState = {
  gasMethod?: 'native' | 'gasAccount';
  manualGasMethod?: 'native' | 'gasAccount';
  useGasless?: boolean;
  noCustomRPC?: boolean;
  isGasNotEnough?: boolean;
  gasless?: {
    is_gasless?: boolean;
    promotion?: { config?: unknown } | null;
  } | null;
  gasAccount?: {
    chain_not_support?: boolean;
    balance_is_enough?: boolean;
    is_gas_account?: boolean;
    err_msg?: string;
  } | null;
};

export type MiniSignSubmitGasMode = 'native' | 'gasAccount' | 'gasless';

export const isMiniSignGasAccountChainSupported = (
  state: Pick<MiniSignGasState, 'gasAccount'>,
) => !!state.gasAccount && !state.gasAccount.chain_not_support;

export const canPayWithMiniSignGasAccount = (state: MiniSignGasState) =>
  !!state.noCustomRPC &&
  !!state.gasAccount?.balance_is_enough &&
  !state.gasAccount.chain_not_support &&
  !!state.gasAccount.is_gas_account &&
  !state.gasAccount.err_msg;

const shouldAutoSwitchToGasAccount = (state: MiniSignGasState) => {
  return shouldAutoSwitchToApprovalGasAccount({
    nativeTokenInsufficient: !!state.isGasNotEnough,
    freeGasAvailable: !!state.gasless?.is_gasless,
    gasAccountChainSupported: isMiniSignGasAccountChainSupported(state),
    noCustomRPC: !!state.noCustomRPC,
  });
};

export const canUseDepositGasless = (
  state: MiniSignGasState,
  config?: SignerConfig,
) =>
  !!state.noCustomRPC &&
  !!state.gasless?.is_gasless &&
  isAccountSupportMiniApproval(config?.account?.type);

export const getMiniSignGaslessDisplay = (
  ctx?: SignerCtx,
  config?: SignerConfig,
) => {
  const canUseGasLess =
    ctx && config?.inlineDeposit
      ? canUseDepositGasless(ctx, config)
      : !!ctx?.gasless?.is_gasless;
  const promotion = canUseGasLess ? ctx?.gasless?.promotion : undefined;
  const gasLessConfig =
    promotion?.config && promotion.id === '0ca5aaa5f0c9217e6f45fe1d109c24fb'
      ? { ...promotion.config, dark_color: '', theme_color: '' }
      : promotion?.config;
  const offerGasless = !!ctx?.isGasNotEnough || !!gasLessConfig;
  return {
    canUseGasLess,
    gasLessConfig,
    showGasLess: !!ctx?.txsCalc.length && offerGasless,
    useGasLess: offerGasless && canUseGasLess && !!ctx?.useGasless,
  };
};

export const normalizeMiniSignGasState = <T extends MiniSignGasState>(
  state: T,
  config?: SignerConfig,
): T => {
  const useGasless = config?.inlineDeposit
    ? !!state.useGasless &&
      !state.manualGasMethod &&
      (state.isGasNotEnough || !!state.gasless?.promotion?.config) &&
      canUseDepositGasless(state, config)
    : !!state.useGasless;

  if (state.manualGasMethod) {
    const nextUseGasless =
      state.manualGasMethod === 'gasAccount' ? false : useGasless;

    if (
      state.gasMethod === state.manualGasMethod &&
      nextUseGasless === !!state.useGasless
    ) {
      return state;
    }

    return {
      ...state,
      gasMethod: state.manualGasMethod,
      useGasless: nextUseGasless,
    };
  }

  const currentGasMethod = state.gasMethod ?? 'native';
  const nextGasMethod = shouldAutoSwitchToGasAccount(state)
    ? 'gasAccount'
    : 'native';
  const nextUseGasless = nextGasMethod === 'gasAccount' ? false : useGasless;

  if (
    nextGasMethod === currentGasMethod &&
    nextUseGasless === !!state.useGasless
  ) {
    return state;
  }

  return {
    ...state,
    gasMethod: nextGasMethod,
    useGasless: nextUseGasless,
  };
};

export const canSubmitDepositWithGas = (
  ctx: SignerCtx,
  gasAccountCanPay: boolean,
) => {
  if (
    !ctx.txsCalc.length ||
    ctx.txsCalc.length !== ctx.txs.length ||
    ctx.isBlocked ||
    ctx.gasPaymentPending ||
    ctx.txsCalc.some(item => !item.preExecResult?.pre_exec?.success)
  ) {
    return false;
  }
  const sponsored =
    ctx.gasMethod === 'gasAccount' ? gasAccountCanPay : !!ctx.useGasless;
  if (ctx.gasMethod === 'gasAccount' && !gasAccountCanPay) {
    return false;
  }
  if (
    ctx.checkErrors?.some(
      error =>
        error.level === 'forbidden' && !(sponsored && error.code === 3001),
    )
  ) {
    return false;
  }
  if (!sponsored || !ctx.isGasNotEnough) {
    return true;
  }

  // Sponsorship covers only the network fee. The sender still funds the native
  // value across all transactions in the batch.
  const totalValue = ctx.txsCalc.reduce(
    (sum, item) => sum.plus(item.tx.value || 0),
    new BigNumber(0),
  );
  return (
    totalValue.isZero() ||
    totalValue
      .shiftedBy((ctx.gasToken?.decimals ?? 18) - 18)
      .lte(ctx.nativeTokenBalance || 0)
  );
};

export const resolveMiniSignSubmitGasMode = ({
  gasMethod = 'native',
  useGasless = false,
}: Pick<
  MiniSignGasState,
  'gasMethod' | 'useGasless'
>): MiniSignSubmitGasMode => {
  if (gasMethod === 'gasAccount') {
    return 'gasAccount';
  }

  return useGasless ? 'gasless' : 'native';
};
