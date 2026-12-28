import type { RootStackParamsList } from '@/navigation-type';

/** One page per token and entry kind: opening the same one again reuses it. */
export function getTokenPageRouteId({
  params,
}: {
  params: RootStackParamsList['TokenDetail' | 'TokenMarketInfo'];
}) {
  const idStr = [
    params.token.id,
    params.isSwapToTokenDetail ? 'swapTo' : 'normal',
    params.tokenSelectType,
  ]
    .filter(Boolean)
    .join('-');
  return idStr || undefined;
}
