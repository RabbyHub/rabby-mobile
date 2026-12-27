import { USD_CURRENCY } from '@/constant/currency';
import { CurveDayType } from '@/utils/curveDayType';
import {
  coerceFloat,
  formatCurrency,
  formatUsdValue,
  splitNumberByStep,
} from '@/utils/number';
import { CurrencyItem } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import dayjs from 'dayjs';

export type CurveList = Array<{ timestamp: number; usd_value: number }>;

export type CurvePoint = {
  value: number;
  netWorth: string;
  change: string;
  rawChange: number;
  isLoss: boolean;
  changePercent: string;
  timestamp: number;
  dateString: string;
  clockTimeString: string;
  dateTimeString: string;
};

export function computeCurveBalanceChange(
  realtimeValue: number,
  baseValue: number,
) {
  const assetsChange = realtimeValue - baseValue;

  const changePercent =
    baseValue !== 0
      ? `${Math.abs((assetsChange * 100) / baseValue).toFixed(2)}%`
      : `${realtimeValue === 0 ? '0' : '100.00'}%`;

  return {
    assetsChange,
    changePercent,
  };
}

export const formatSmallUsdValue = (value: number) => {
  if (!value) {
    return '$0';
  }
  if (value < 0.01) {
    return '<$0.01';
  }
  if (value <= 10) {
    return `$${splitNumberByStep(value.toFixed(2))}`;
  }
  return formatUsdValue(value, value > 1000000 ? 2 : 0, true);
};

export const formatSmallCurrencyValue = (
  value: number,
  options?: {
    currency?: CurrencyItem;
  },
) => {
  const { currency = USD_CURRENCY } = options || {};
  const val = new BigNumber(value).times(currency.usd_rate);
  if (val.isZero() || val.isNaN()) {
    return `${currency.symbol}0`;
  }

  if (val.isLessThan(0.01)) {
    return `${currency.symbol}0.00`;
  }
  if (val.isLessThanOrEqualTo(10)) {
    return `${currency.symbol}${splitNumberByStep(val.toFixed(2))}`;
  }
  return formatCurrency(value, {
    decimal: val.isGreaterThan(1000000) ? 2 : 0,
    formatMillion: true,
    currency,
  });
};

function formatCurveTime(timestamp: number) {
  const time = dayjs.unix(timestamp);
  const dateTimeString = time.format('MM DD, HH:mm');
  return {
    dateString: dateTimeString,
    clockTimeString: time.format('HH:mm'),
    dateTimeString,
  };
}

export const formChartData = (
  data: CurveList,
  options: {
    realtimeNetWorth: number;
    realtimeTimestamp?: number;
    type?: CurveDayType;
    staticBalance?: number | null;
    baseUsdValue?: number | null;
  },
) => {
  const {
    realtimeNetWorth = 0,
    realtimeTimestamp,
    type = CurveDayType.DAY,
    staticBalance = null,
    baseUsdValue = null,
  } = options;
  const startData = data[0] || { value: 0, timestamp: 0, usd_value: 0 };
  const startUsdValue =
    typeof baseUsdValue === 'number'
      ? coerceFloat(baseUsdValue, 0)
      : coerceFloat(startData.usd_value, 0);
  const step = type === CurveDayType.DAY ? 30 * 60 : 3 * 60 * 60;

  const list =
    data
      ?.reduce((acc: CurveList, curr) => {
        if (acc.length === 0) {
          return [curr];
        }
        const lastItem = acc[acc.length - 1];
        if (lastItem) {
          if (curr.timestamp - lastItem.timestamp >= step) {
            acc.push(curr);
          }
        } else {
          acc.push(curr);
        }
        return acc;
      }, [])
      .map(x => {
        const { assetsChange: change, changePercent } =
          computeCurveBalanceChange(x.usd_value, startUsdValue);

        return {
          value: x.usd_value || 0,
          netWorth: formatSmallUsdValue(x.usd_value),
          change: `${formatUsdValue(Math.abs(change))}`,
          rawChange: Math.abs(change),
          isLoss: change < 0,
          changePercent,
          timestamp: x.timestamp,
          ...formatCurveTime(x.timestamp),
        };
      }) || [];

  if (realtimeTimestamp) {
    const {
      assetsChange: realtimeChange,
      changePercent: realtimeChangePercent,
    } = computeCurveBalanceChange(realtimeNetWorth, startUsdValue);

    list.push({
      value: realtimeNetWorth || 0,
      netWorth: formatSmallUsdValue(realtimeNetWorth),
      change: `${formatUsdValue(Math.abs(realtimeChange))}`,
      rawChange: Math.abs(realtimeChange),
      isLoss: realtimeChange < 0,
      changePercent: realtimeChangePercent,
      timestamp: Math.floor(realtimeTimestamp / 1000),
      ...formatCurveTime(realtimeTimestamp / 1000),
    });
  }

  const endNetWorth = list?.length ? list[list.length - 1]?.value || 0 : 0;
  const isEmptyAssets = endNetWorth === 0 && startUsdValue === 0;
  const { assetsChange, changePercent } = computeCurveBalanceChange(
    endNetWorth,
    startUsdValue,
  );

  return {
    list,
    rawNetWorth: staticBalance || endNetWorth,
    netWorth: formatSmallUsdValue(staticBalance || endNetWorth),
    rawChange: assetsChange,
    change: `${formatUsdValue(Math.abs(assetsChange))}`,
    changePercent: changePercent,
    isLoss: assetsChange < 0,
    isEmptyAssets,
  };
};

export function makeDefaultSelectData(): ReturnType<typeof formChartData> {
  return {
    list: [],
    rawNetWorth: 0,
    rawChange: 0,
    netWorth: '',
    change: '',
    changePercent: '',
    isLoss: false,
    isEmptyAssets: false,
  };
}

export function combineMultiCurve(curves: CurveList[]) {
  if (!curves.length) {
    return [];
  }

  const startTime = curves[0]?.[0]?.timestamp ?? 0;
  const interval = 30 * 60;
  const lastIndex = 47;
  // The two endpoints use the original samples, not the latest sample in
  // their window. Interior points are labelled by the end of their window.
  const result: CurveList = Array.from(
    { length: lastIndex + 1 },
    (_, index) => ({
      timestamp: startTime + index * interval + interval,
      usd_value: 0,
    }),
  );
  result[0]!.timestamp = startTime;
  result[lastIndex]!.timestamp = startTime + lastIndex * interval;

  curves.forEach(curve => {
    result[0]!.usd_value += curve[0]?.usd_value ?? 0;
    result[lastIndex]!.usd_value += curve[curve.length - 1]?.usd_value ?? 0;

    // Each point belongs to just one half-open window. Keep the first
    // occurrence of a tied timestamp, even for out-of-order samples.
    const latest = new Array<CurveList[number]>(lastIndex);
    curve.forEach(point => {
      const index = Math.floor((point.timestamp - startTime) / interval);
      if (index > 0 && index < lastIndex) {
        const previous = latest[index];
        if (!previous || point.timestamp > previous.timestamp) {
          latest[index] = point;
        }
      }
    });

    // Add each address separately to preserve floating-point summation order.
    latest.forEach((point, index) => {
      result[index]!.usd_value += point.usd_value;
    });
  });

  return result;
}
