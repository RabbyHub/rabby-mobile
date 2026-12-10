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
  gasReserve?: Pick<SliderGasReserve, 'decimals' | 'limit' | 'normalPrice'>,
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
    const gas = convert18RawToTokenRaw(
      new BigNumber(gasReserve.limit).times(gasReserve.normalPrice),
      gasReserve.decimals,
    ).div(new BigNumber(10).pow(gasReserve.decimals));
    if (balance.gte(gas)) {
      return { amount: balance.minus(gas).toString(10), useGasPrice: true };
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
  getQuoteRequestId?: () => number;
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
  getQuoteRequestId,
}: Options) {
  const {
    decimals: gasTokenDecimals,
    limit: gasLimit,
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
  const dragGenerationRef = useRef(0);
  // 实时读取 store 中最新的 quoteRequestId（拖动期间或新一轮询价尚未开始时返回 true，
  // 松手并开始新询价后返回 false）；需要在松手后继续拦截拖动前旧回调的调用方须配合 getQuoteDragGeneration() 校验。
  const isQuoteBlockedBySlider = useCallback(
    () =>
      sliderPending ||
      (getQuoteRequestId ? getQuoteRequestId() : 0) <=
        lastQuoteIdBeforeDrag.current,
    [getQuoteRequestId, sliderPending],
  );

  const resolveSliderAmount = useCallback(
    (percent: number) =>
      calculateSliderAmount(percent, balanceToken, {
        decimals: gasTokenDecimals,
        limit: gasLimit,
        normalPrice: normalGasPrice,
      }),
    [balanceToken, gasTokenDecimals, normalGasPrice, gasLimit],
  );

  const startSlider = useCallback(() => {
    if (!scope) {
      return false;
    }
    dragGenerationRef.current += 1;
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

  const getQuoteDragGeneration = useCallback(
    () => dragGenerationRef.current,
    [],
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
    /**
     * Generation of the last drag start. A consumer that captured this value
     * when its callback was created can detect a newer drag and must then
     * reject the stale quote selection.
     */
    getQuoteDragGeneration,
  };
}
