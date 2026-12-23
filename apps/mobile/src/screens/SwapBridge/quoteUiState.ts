import {
  getQuoteConfirmReason,
  type QuoteConfirmReason,
  type selectQuoteSignBlock,
} from './quoteConfirmation';
import {
  getQuoteRisk,
  getQuoteStatus,
  type QuoteRisk,
  type QuoteStatus,
  type tokenPriceImpact,
} from './quoteDisplay';

export type QuoteImpact = ReturnType<typeof tokenPriceImpact>;
type SignBlock = ReturnType<typeof selectQuoteSignBlock>;

export type BridgeQuoteUiBaseInput = {
  noQuoteEnabled: boolean;
  btnDisabled: boolean;
  showRiskTips: boolean;
  miniSignLoading: boolean;
  fetchingBridgeQuote: boolean;
  riskChecked: boolean;
  amountAvailable: boolean;
  hasTokens: boolean;
  isSupportedChain: boolean;
  showClosedMarketTip: boolean;
  sliderPending: boolean;
  inSufficient: boolean;
  canShowDirectSubmit: boolean;
  canDirectSign: boolean;
  hasExternalDapps: boolean;
  hasSelectedBridgeQuote: boolean;
  signBlock?: SignBlock;
  showLoss: boolean;
  gasFeeTooHigh: boolean;
  isSlippageLow: boolean;
  isSlippageHigh: boolean;
};

export type BridgeQuoteUiState = {
  noQuote: boolean;
  submitDisabled: boolean;
  showRiskConfirm: boolean;
  quoteStatus?: QuoteStatus;
  confirmDisabled: boolean;
  confirmReason?: QuoteConfirmReason;
  risk?: QuoteRisk;
};

export function deriveBridgeQuoteUiState(
  input: BridgeQuoteUiBaseInput & {
    quoteLoading: boolean;
    hasQuoteList: boolean;
  },
): BridgeQuoteUiState {
  const noQuote =
    input.noQuoteEnabled && !input.quoteLoading && !input.hasQuoteList;
  const submitDisabled =
    input.btnDisabled || input.quoteLoading || !input.hasQuoteList;
  const showRiskConfirm =
    input.showRiskTips && !submitDisabled && !input.miniSignLoading;
  const riskConfirmDisabled = showRiskConfirm && !input.riskChecked;
  const quoteStatus = getQuoteStatus({
    hasAmount:
      input.amountAvailable &&
      input.hasTokens &&
      input.isSupportedChain &&
      !input.showClosedMarketTip &&
      !input.fetchingBridgeQuote &&
      !input.miniSignLoading,
    loading: input.quoteLoading || input.sliderPending,
    insufficient: input.inSufficient,
    noQuote,
    ready: !submitDisabled,
  });
  const confirmDisabled = input.canShowDirectSubmit
    ? submitDisabled ||
      !input.canDirectSign ||
      input.miniSignLoading ||
      riskConfirmDisabled
    : !input.isSupportedChain && input.hasExternalDapps
    ? riskConfirmDisabled
    : submitDisabled || riskConfirmDisabled;
  const submitting = input.canShowDirectSubmit
    ? input.miniSignLoading
    : input.fetchingBridgeQuote;
  const confirmReason = getQuoteConfirmReason({
    disabled: confirmDisabled,
    submitting,
    noDapps: !input.isSupportedChain && !input.hasExternalDapps,
    marketClosed: input.showClosedMarketTip,
    hasTokens: input.hasTokens,
    hasAmount: input.amountAvailable,
    insufficient: input.inSufficient,
    status: quoteStatus,
    hasQuote: input.hasSelectedBridgeQuote && input.hasQuoteList,
    signBlock: input.canShowDirectSubmit ? input.signBlock : undefined,
  });
  const risk = showRiskConfirm
    ? getQuoteRisk({
        showLoss: input.showLoss,
        gasFeeTooHigh: input.gasFeeTooHigh,
        isSlippageLow: input.isSlippageLow,
        isSlippageHigh: input.isSlippageHigh,
      })
    : undefined;

  return {
    noQuote,
    submitDisabled,
    showRiskConfirm,
    quoteStatus,
    confirmDisabled,
    confirmReason,
    risk,
  };
}

export type SwapQuoteUiBaseInput = {
  swapBtnDisabled: boolean;
  showRiskTips: boolean;
  riskChecked: boolean;
  isPreviewVisible: boolean;
  showClosedMarketTip: boolean;
  hasPositivePayAmount: boolean;
  isSubmitting: boolean;
  miniSignLoading: boolean;
  approveTxPending: boolean;
  sliderPending: boolean;
  inSufficient: boolean;
  canShowDirectSubmit: boolean;
  canDirectSign: boolean;
  isSupportedChain: boolean;
  hasExternalDapps: boolean;
  hasTokens: boolean;
  isSameTokenPair: boolean;
  hasUserInputAmount: boolean;
  hasPayTokenBalance: boolean;
  hasActiveProvider: boolean;
  signBlock?: SignBlock;
  showLoss: boolean;
  gasFeeTooHigh: boolean;
  isSlippageLow: boolean;
  isSlippageHigh: boolean;
  rawImpact?: QuoteImpact;
};

export type SwapQuoteUiState = {
  swapBtnDisabled: boolean;
  showRiskConfirm: boolean;
  quoteStatus?: QuoteStatus;
  confirmDisabled: boolean;
  confirmReason?: QuoteConfirmReason;
  risk?: QuoteRisk;
  impact?: QuoteImpact;
};

export function deriveSwapReceiveTokenQuoteDisplay(input: {
  swapBtnDisabled: boolean;
  showRiskTips: boolean;
  isPreviewVisible: boolean;
  showClosedMarketTip: boolean;
  hasPositivePayAmount: boolean;
  isSubmitting: boolean;
  miniSignLoading: boolean;
  approveTxPending: boolean;
  sliderPending: boolean;
  inSufficient: boolean;
  showLoss: boolean;
  gasFeeTooHigh: boolean;
  isSlippageLow: boolean;
  isSlippageHigh: boolean;
  rawImpact?: QuoteImpact;
  quoteLoading: boolean;
  noQuote: boolean;
}): {
  noQuote: boolean;
  impact?: string;
} {
  const swapBtnDisabled = input.swapBtnDisabled || input.quoteLoading;
  const showRiskConfirm = input.showRiskTips && !swapBtnDisabled;
  const quoteStatus = getQuoteStatus({
    hasAmount:
      input.isPreviewVisible &&
      !input.showClosedMarketTip &&
      input.hasPositivePayAmount &&
      !input.isSubmitting &&
      !input.miniSignLoading &&
      !input.approveTxPending,
    loading: input.quoteLoading || input.sliderPending,
    insufficient: input.inSufficient,
    noQuote: input.noQuote,
    ready: !swapBtnDisabled,
  });
  const risk = showRiskConfirm
    ? getQuoteRisk({
        showLoss: input.showLoss,
        gasFeeTooHigh: input.gasFeeTooHigh,
        isSlippageLow: input.isSlippageLow,
        isSlippageHigh: input.isSlippageHigh,
      })
    : undefined;
  const impact = input.quoteLoading ? undefined : input.rawImpact;

  return {
    noQuote: quoteStatus === 'noQuote',
    impact: risk === 'price' ? impact?.displayDiff : undefined,
  };
}

export function deriveSwapQuoteUiState(
  input: SwapQuoteUiBaseInput & {
    quoteLoading: boolean;
    noQuote: boolean;
  },
): SwapQuoteUiState {
  const swapBtnDisabled = input.swapBtnDisabled || input.quoteLoading;
  const showRiskConfirm = input.showRiskTips && !swapBtnDisabled;
  const riskConfirmDisabled = showRiskConfirm && !input.riskChecked;
  const quoteStatus = getQuoteStatus({
    hasAmount:
      input.isPreviewVisible &&
      !input.showClosedMarketTip &&
      input.hasPositivePayAmount &&
      !input.isSubmitting &&
      !input.miniSignLoading &&
      !input.approveTxPending,
    loading: input.quoteLoading || input.sliderPending,
    insufficient: input.inSufficient,
    noQuote: input.noQuote,
    ready: !swapBtnDisabled,
  });
  const confirmDisabled = input.canShowDirectSubmit
    ? swapBtnDisabled ||
      !input.canDirectSign ||
      input.miniSignLoading ||
      input.approveTxPending ||
      riskConfirmDisabled
    : input.isSupportedChain
    ? swapBtnDisabled || riskConfirmDisabled
    : !input.hasExternalDapps || riskConfirmDisabled;
  const confirmReason = getQuoteConfirmReason({
    disabled: confirmDisabled,
    submitting:
      input.isSubmitting ||
      (input.canShowDirectSubmit && input.miniSignLoading),
    approving: input.canShowDirectSubmit && input.approveTxPending,
    noDapps: !input.isSupportedChain && !input.hasExternalDapps,
    marketClosed: input.showClosedMarketTip,
    hasTokens: input.hasTokens,
    sameToken: input.isSameTokenPair,
    hasAmount: input.hasUserInputAmount,
    insufficient: input.inSufficient || !input.hasPayTokenBalance,
    status: quoteStatus,
    hasQuote: input.hasActiveProvider,
    signBlock: input.canShowDirectSubmit ? input.signBlock : undefined,
  });
  const risk = showRiskConfirm
    ? getQuoteRisk({
        showLoss: input.showLoss,
        gasFeeTooHigh: input.gasFeeTooHigh,
        isSlippageLow: input.isSlippageLow,
        isSlippageHigh: input.isSlippageHigh,
      })
    : undefined;
  const impact = input.quoteLoading ? undefined : input.rawImpact;

  return {
    swapBtnDisabled,
    showRiskConfirm,
    quoteStatus,
    confirmDisabled,
    confirmReason,
    risk,
    impact,
  };
}
