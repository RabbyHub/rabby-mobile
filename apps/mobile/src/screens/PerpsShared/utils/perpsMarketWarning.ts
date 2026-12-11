import BigNumber from 'bignumber.js';

const LOW_VOLUME_THRESHOLD = 50_000;

export type PerpsMarketWarning = 'region' | 'lowVolume';

export const PERPS_MARKET_WARNING_MESSAGES = {
  region: 'page.perps.regionNotSupport',
  lowVolume: 'page.perps.lowTradingVolume',
} as const satisfies Record<PerpsMarketWarning, string>;

export const resolvePerpsMarketWarning = ({
  hasPermission,
  dayNtlVlm,
}: {
  hasPermission: boolean;
  /** Only pass the current market's live display context, never metadata placeholders. */
  dayNtlVlm: string | null | undefined;
}): PerpsMarketWarning | null => {
  if (!hasPermission) {
    return 'region';
  }
  if (!dayNtlVlm?.trim()) {
    return null;
  }

  const volume = new BigNumber(dayNtlVlm);
  // Zero can indicate an abnormal feed value. It is intentionally excluded.
  return volume.isFinite() && volume.gt(0) && volume.lt(LOW_VOLUME_THRESHOLD)
    ? 'lowVolume'
    : null;
};
