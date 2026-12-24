import type { PerpsConfirmedOrder } from '@/hooks/perps/actions/confirmedOrder';
import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';
import BigNumber from 'bignumber.js';

type Position = AssetPosition['position'];

export type HomePerpsCloseResult = Readonly<{
  isPartial: boolean;
  /** Realized PnL of this close, before fees. */
  pnl: number;
  /** PnL over the margin behind the closed part; null without a margin. */
  pnlPercent: number | null;
  /** That margin with its PnL: what the close gives back, before fees. */
  returned: number;
}>;

/**
 * The margin a position was opened on, as its ROE on the Perps pages counts
 * it. An isolated `marginUsed` floats with the PnL, and a cross one is only
 * the requirement at the mark price.
 */
const getOpeningMargin = (
  position: Pick<
    Position,
    'entryPx' | 'leverage' | 'marginUsed' | 'szi' | 'unrealizedPnl'
  >,
) =>
  position.leverage.type === 'isolated'
    ? new BigNumber(position.marginUsed).minus(position.unrealizedPnl || 0)
    : new BigNumber(position.entryPx || 0)
        .times(position.szi)
        .abs()
        .div(position.leverage.value);

/** What the close actually did, from its fill and the position it closed. */
export const buildHomePerpsCloseResult = (
  position: Pick<
    Position,
    'entryPx' | 'leverage' | 'marginUsed' | 'szi' | 'unrealizedPnl'
  >,
  fill: Pick<PerpsConfirmedOrder, 'price' | 'size'>,
): HomePerpsCloseResult => {
  const signedSize = new BigNumber(position.szi);
  const positionSize = signedSize.abs();
  const filledSize = new BigNumber(fill.size);
  const priceChange = new BigNumber(fill.price).minus(position.entryPx || 0);
  const pnl = priceChange
    .times(filledSize)
    .times(signedSize.isNegative() ? -1 : 1);
  const openingMargin = getOpeningMargin(position);
  const closedMargin = openingMargin.isFinite()
    ? openingMargin.times(filledSize).div(positionSize)
    : new BigNumber(0);

  return {
    isPartial: filledSize.lt(positionSize),
    pnl: pnl.toNumber(),
    pnlPercent: closedMargin.gt(0)
      ? pnl.div(closedMargin).times(100).toNumber()
      : null,
    returned: BigNumber.max(closedMargin.plus(pnl), 0).toNumber(),
  };
};
