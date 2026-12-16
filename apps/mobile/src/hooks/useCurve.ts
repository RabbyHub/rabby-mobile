import { CurveDayType } from '@/utils/curveDayType';
import { useMemo } from 'react';
import { addressCurve24hStore } from '@/store/curve24h';
import {
  CurveList,
  CurvePoint,
  formChartData,
  formatSmallCurrencyValue,
  formatSmallUsdValue,
  makeDefaultSelectData,
} from '@/store/curveShared';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  getAddressCurveProjection,
  type AddressCurveProjectionOptions,
} from './addressCurveProjection';

export {
  formChartData,
  formatSmallCurrencyValue,
  formatSmallUsdValue,
  makeDefaultSelectData,
};
export type { CurveList, CurvePoint };

function lcAddr(address?: string) {
  return address?.toLowerCase() || '';
}

export function useIsLoadingCurve(address?: string) {
  const normalizedAddress = lcAddr(address);
  const isLoadingCurve = useActivityStore(
    addressCurve24hStore.useStore,
    state => {
      const meta = state.metaMap[normalizedAddress];
      return !!meta?.isHydrating || !!meta?.isFetchingRemote;
    },
    Object.is,
    { storeLabel: 'address-curve-24h' },
  );

  return {
    isLoadingCurve,
  };
}

export function useAddressCurveSelectData(
  address?: string,
  options?: AddressCurveProjectionOptions,
) {
  const normalizedAddress = lcAddr(address);
  const curveList = useActivityStore(
    addressCurve24hStore.useStore,
    state => state.valueMap[normalizedAddress],
    Object.is,
    { storeLabel: 'address-curve-24h' },
  );

  return useMemo(() => {
    return getAddressCurveProjection(curveList, {
      realtimeNetWorth: options?.realtimeNetWorth,
      staticBalance: options?.staticBalance,
      baseUsdValue: options?.baseUsdValue,
      type: options?.type,
    });
  }, [
    curveList,
    options?.baseUsdValue,
    options?.realtimeNetWorth,
    options?.staticBalance,
    options?.type,
  ]);
}

export function warmupCurveForAddress(
  addr: string,
  options?: {
    realtimeNetWorth?: number | null;
    staticBalance?: number | null;
    force?: boolean;
    days?: CurveDayType;
  },
) {
  const days = options?.days ?? CurveDayType.DAY;
  if (days !== CurveDayType.DAY) {
    return Promise.resolve(undefined);
  }

  return addressCurve24hStore.warmupAddressCurve(addr, {
    force: options?.force ?? true,
    trace: {
      scene: 'SingleAddress',
      requester: 'useCurve.warmupCurveForAddress',
      endpoint: 'openapi.getNetCurve',
    },
  });
}
