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
  /** Filled size at the average fill price. */
  value: number;
}>;

/** What the close actually did, from its fill and the position it closed. */
export const buildHomePerpsCloseResult = (
  position: Pick<Position, 'entryPx' | 'marginUsed' | 'szi'>,
  fill: Pick<PerpsConfirmedOrder, 'price' | 'size'>,
): HomePerpsCloseResult => {
  const signedSize = new BigNumber(position.szi);
  const positionSize = signedSize.abs();
  const filledSize = new BigNumber(fill.size);
  const priceChange = new BigNumber(fill.price).minus(position.entryPx || 0);
  const pnl = priceChange
    .times(filledSize)
    .times(signedSize.isNegative() ? -1 : 1);
  const closedMargin = new BigNumber(position.marginUsed)
    .times(filledSize)
    .div(positionSize);

  return {
    isPartial: filledSize.lt(positionSize),
    pnl: pnl.toNumber(),
    pnlPercent: closedMargin.gt(0)
      ? pnl.div(closedMargin).times(100).toNumber()
      : null,
    value: filledSize.times(fill.price).toNumber(),
  };
};
