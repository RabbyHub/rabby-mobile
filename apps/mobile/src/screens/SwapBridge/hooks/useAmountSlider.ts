import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { tokenAmountBn } from '@/screens/Swap/utils';
import { convert18RawToTokenRaw } from '@/utils/tempo';

export type SliderGasReserve = {
  decimals?: number;
  limit: number;
  /** Smaller gas limit to reserve when the balance cannot cover `limit`. */
  fallbackLimit?: number;
  normalPrice?: number;
  ready: boolean;
};

export type AmountSliderControl = {
  key: string;
  percent: number;
  pending: boolean;
  start: () => boolean;
  finish: (percent: number) => void;
  previewAmount: (percent: number) => string;
};

/** 按余额和滑块比例计算金额，选 100% 时按需预留 Gas。 */
export function calculateSliderAmount(
  percent: number,
  balanceToken?: TokenItem,
  gasReserve?: Pick<
    SliderGasReserve,
    'decimals' | 'limit' | 'fallbackLimit' | 'normalPrice'
  >,
): { amount: string; useGasPrice: boolean } | null {
  if (!balanceToken) {
    return null;
  }
  const balance = tokenAmountBn(balanceToken);
  if (balance.isZero()) {
    return { amount: '', useGasPrice: false };
  }
  if (percent !== 100) {
    const amount = new BigNumber(percent).div(100).times(balance);
    return {
      amount: amount.lt(0.0001)
        ? amount.toString(10)
        : new BigNumber(amount.toFixed(4, 1)).toString(10),
      useGasPrice: false,
    };
  }
  if (gasReserve?.decimals !== undefined && gasReserve.normalPrice) {
    const { decimals, normalPrice } = gasReserve;
    const limits = [gasReserve.limit, gasReserve.fallbackLimit].filter(
      (limit): limit is number => !!limit,
    );
    for (const limit of limits) {
      // Round up to the token's smallest unit so the reserve never falls short.
      const gas = convert18RawToTokenRaw(
        new BigNumber(limit).times(normalPrice),
        decimals,
      )
        .integerValue(BigNumber.ROUND_CEIL)
        .div(new BigNumber(10).pow(decimals));
      if (balance.gte(gas)) {
        return { amount: balance.minus(gas).toString(10), useGasPrice: true };
      }
    }
  }
  return { amount: balance.toString(10), useGasPrice: false };
}

/** 根据输入金额反算当前滑块百分比（0-100）。 */
export function calculateSliderPercent(
  value: string,
  token?: TokenItem,
): number {
  if (!value || !token?.amount) {
    return 0;
  }
  const percent = Number(
    new BigNumber(value).div(tokenAmountBn(token)).times(100).toFixed(0),
  );
  return Math.max(0, Math.min(100, percent));
}

type Options = {
  sliderKey: string;
  enabled: boolean;
  balanceToken?: TokenItem;
  balanceError?: unknown;
  gasReserve: SliderGasReserve;
  setAmount: (amount: string) => void;
  quoteIdRef: RefObject<number>;
  quoteRequestId: number;
};

/** 拖动时拦住旧报价，松手后将最终金额交给表单询价。 */
export function useAmountSlider({
  sliderKey,
  enabled,
  balanceToken,
  balanceError,
  gasReserve,
  setAmount,
  quoteIdRef,
  quoteRequestId,
}: Options) {
  const {
    decimals: gasTokenDecimals,
    limit: gasLimit,
    fallbackLimit: fallbackGasLimit,
    normalPrice: normalGasPrice,
    ready: gasReady,
  } = gasReserve;
  const scope = enabled ? sliderKey : undefined;
  // 表单只处理按下和松手，卡片显示拖动预览。
  const [sliderGesture, setSliderGesture] = useState<{
    scope: string;
    releasedPercent: number | null;
  } | null>(null);
  const sliderPending = sliderGesture !== null;
  const cancelSlider = useCallback(() => setSliderGesture(null), []);
  const [committedPercent, setCommittedPercent] = useState(0);
  const [usingSlider, setUseSlider] = useState(false);
  const [passGasPrice, setUseGasPrice] = useState(false);

  const resetSlider = useCallback(() => {
    setSliderGesture(null);
    setCommittedPercent(0);
    setUseSlider(false);
    setUseGasPrice(false);
  }, []);

  // 键盘输入只同步滑块位置，避免重复提交金额。
  const syncToInput = useCallback((value: string, token?: TokenItem) => {
    setSliderGesture(null);
    setUseSlider(false);
    setUseGasPrice(false);
    if (token) {
      setCommittedPercent(calculateSliderPercent(value, token));
    }
  }, []);

  const lastQuoteIdBeforeDrag = useRef(-1);
  // 松手后，签名回调里的旧报价仍然无效。
  const isQuoteBlockedBySlider = useCallback(
    () => sliderPending || quoteRequestId <= lastQuoteIdBeforeDrag.current,
    [quoteRequestId, sliderPending],
  );

  const resolveSliderAmount = useCallback(
    (percent: number) =>
      calculateSliderAmount(percent, balanceToken, {
        decimals: gasTokenDecimals,
        limit: gasLimit,
        fallbackLimit: fallbackGasLimit,
        normalPrice: normalGasPrice,
      }),
    [
      balanceToken,
      gasTokenDecimals,
      normalGasPrice,
      gasLimit,
      fallbackGasLimit,
    ],
  );

  const startSlider = useCallback(() => {
    if (!scope) {
      return false;
    }
    lastQuoteIdBeforeDrag.current = quoteIdRef.current;
    setSliderGesture({ scope, releasedPercent: null });
    return true;
  }, [scope, quoteIdRef]);
  const finishSlider = useCallback((percent: number) => {
    // 输入、换币或切页后，原生松手事件可能才到。
    setSliderGesture(gesture =>
      gesture?.releasedPercent === null
        ? { ...gesture, releasedPercent: percent }
        : gesture,
    );
  }, []);

  const commitSlider = useCallback(
    (percent: number) => {
      const result = resolveSliderAmount(percent);
      if (!result) {
        return false;
      }
      setAmount(result.amount);
      setCommittedPercent(result.amount ? percent : 0);
      setUseSlider(!!result.amount);
      setUseGasPrice(result.useGasPrice);
      return true;
    },
    [resolveSliderAmount, setAmount],
  );

  useLayoutEffect(() => {
    if (!sliderGesture) {
      return;
    }
    if (sliderGesture.scope !== scope) {
      cancelSlider();
      return;
    }
    // 余额未返回时等待；余额确认为零或请求失败时结束本次拖动。
    const percent = sliderGesture.releasedPercent;
    if (percent === null) {
      return;
    }
    if (commitSlider(percent) || balanceError) {
      cancelSlider();
    }
  }, [sliderGesture, scope, commitSlider, balanceError, cancelSlider]);

  // 仅 100% 金额随余额和 Gas 费重算。
  const syncMax =
    !!scope &&
    !sliderPending &&
    usingSlider &&
    committedPercent === 100 &&
    !!balanceToken &&
    gasReady;
  useLayoutEffect(() => {
    if (syncMax) {
      commitSlider(100);
    }
  }, [syncMax, commitSlider]);

  const percent = sliderGesture?.releasedPercent ?? committedPercent;
  const amountSlider = useMemo<AmountSliderControl>(
    () => ({
      key: sliderKey,
      percent,
      pending: sliderPending,
      start: startSlider,
      finish: finishSlider,
      previewAmount: value => resolveSliderAmount(value)?.amount ?? '',
    }),
    [
      sliderKey,
      percent,
      sliderPending,
      startSlider,
      finishSlider,
      resolveSliderAmount,
    ],
  );

  return {
    amountSlider,
    dragging: sliderGesture?.releasedPercent === null,
    usingSlider,
    passGasPrice,
    cancelSlider,
    resetSlider,
    syncToInput,
    isQuoteBlockedBySlider,
  };
}
