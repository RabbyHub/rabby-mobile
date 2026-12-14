import BigNumber from 'bignumber.js';

/**
 * Send can only submit a positive amount, so an empty or zero amount must not
 * be built into a direct-submit tx or prefetched (pre-executed) either.
 */
export function isPositiveSendAmount(amount?: string | null) {
  if (!amount) {
    return false;
  }
  const value = new BigNumber(amount);
  return value.isFinite() && value.gt(0);
}

/**
 * The page prefetches the direct-submit tx from the debounced amount, but
 * builds it from the latest amount. Only prefetch once the debounced amount has
 * caught up: while they differ, the tx would carry an amount the user has not
 * settled on. Right after a send, the latest amount is already cleared while
 * the debounced one still holds the sent amount, which used to prefetch a
 * zero-amount transfer on the next nonce with the just-sent tx as pending.
 */
export function isSendAmountSettledForPrefetch({
  latestAmount,
  stableAmount,
}: {
  latestAmount?: string | null;
  stableAmount?: string | null;
}) {
  return (
    (latestAmount || '') === (stableAmount || '') &&
    isPositiveSendAmount(latestAmount)
  );
}
