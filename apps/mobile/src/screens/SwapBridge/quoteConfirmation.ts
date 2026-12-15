import type { SignatureFlowState } from '@/components2024/MiniSignV2/state/types';
import { GAS_ACCOUNT_INSUFFICIENT_TIP } from '../GasAccount/utils/gasAccountErrors';
import type { QuoteStatus } from './quoteDisplay';

export const confirmLabels = {
  approving: 'page.swap.confirmDisabled.approving',
  processing: 'page.swap.confirmDisabled.processing',
  noDapps: 'component.externalSwapBrideDappPopup.noDapps',
  marketClosed: 'page.swap.market-closed',
  selectTokens: 'page.swap.confirmDisabled.selectTokens',
  differentTokens: 'page.swap.confirmDisabled.differentTokens',
  insufficient: 'page.swap.insufficient-balance',
  loading: 'page.swap.fetchingQuotes',
  noQuote: 'page.swap.no-quote-found',
  notEnoughGas: 'page.swap.confirmDisabled.notEnoughGas',
  gasAccountUnavailable: 'page.swap.confirmDisabled.gasAccountUnavailable',
  customRPC: 'page.signFooterBar.gasAccount.customRPC',
  chainNotSupported: 'page.signFooterBar.gasAccount.chainNotSupported',
  gasLimit: 'page.signTx.gasLimitNotEnough',
  signingUnavailable: 'page.swap.confirmDisabled.signingUnavailable',
  risk: 'page.bridge.showMore.signWarning',
  unavailable: 'page.swap.confirmDisabled.unavailable',
} as const;

export type QuoteConfirmReason = keyof typeof confirmLabels;

// Only explain the final MiniSign decision. Native funds may be insufficient
// even when Free Gas or GasAccount covers the fee. Keep the snapshot primitive.
export function selectQuoteSignBlock({ ctx }: SignatureFlowState) {
  if (!ctx?.disabledProcess) {
    return;
  }
  if (ctx.gasMethod === 'gasAccount') {
    const account = ctx.gasAccount;
    if (ctx.noCustomRPC === false) {
      return 'customRPC';
    }
    if (account?.chain_not_support) {
      return 'chainNotSupported';
    }
    const insufficient = account?.err_msg
      ? account.err_msg.toLowerCase() ===
        GAS_ACCOUNT_INSUFFICIENT_TIP.toLowerCase()
      : account?.balance_is_enough === false;
    return insufficient ? 'notEnoughGas' : 'gasAccountUnavailable';
  }
  if (ctx.checkErrors?.some(e => e.level === 'forbidden' && e.code === 3006)) {
    return 'gasLimit';
  }
  if (
    ctx.isGasNotEnough ||
    ctx.checkErrors?.some(e => e.level === 'forbidden' && e.code === 3001)
  ) {
    return 'notEnoughGas';
  }
  return 'signingUnavailable';
}

type ConfirmationState = {
  disabled: boolean;
  submitting: boolean;
  approving?: boolean;
  noDapps: boolean;
  marketClosed: boolean;
  hasTokens: boolean;
  sameToken?: boolean;
  hasAmount: boolean;
  insufficient: boolean;
  status?: QuoteStatus;
  hasQuote: boolean;
  signBlock?: ReturnType<typeof selectQuoteSignBlock>;
  riskUnchecked: boolean;
};

// Never authorize a submit from a message. Prefer the current form and quote
// over any previous quote's signing result.
export function getQuoteConfirmReason(
  state: ConfirmationState,
): QuoteConfirmReason | undefined {
  if (!state.disabled) {
    return;
  }
  if (state.approving) {
    return 'approving';
  }
  if (state.submitting) {
    return 'processing';
  }
  if (state.noDapps) {
    return 'noDapps';
  }
  if (state.marketClosed) {
    return 'marketClosed';
  }
  if (!state.hasTokens) {
    return 'selectTokens';
  }
  if (state.sameToken) {
    return 'differentTokens';
  }
  // An empty amount is the idle form, even if the last quote was blocked.
  if (!state.hasAmount) {
    return;
  }
  if (state.insufficient) {
    return 'insufficient';
  }
  if (state.status === 'loading') {
    return 'loading';
  }
  if (state.status === 'noQuote' || !state.hasQuote) {
    return 'noQuote';
  }
  if (state.signBlock) {
    return state.signBlock;
  }
  if (state.riskUnchecked) {
    return 'risk';
  }
  return 'unavailable';
}

// These reasons have actionable rows inside the sheet.
export function hasGasTip(reason?: QuoteConfirmReason) {
  return (
    reason === 'notEnoughGas' ||
    reason === 'customRPC' ||
    reason === 'chainNotSupported'
  );
}
