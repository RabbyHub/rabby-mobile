import { useCallback, useMemo, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { trigger } from 'react-native-haptic-feedback';
import type { SliderBubbleHandle } from '@/screens/Swap/components/Slider';
import type { AmountSliderControl } from './useAmountSlider';

export type AmountSlider = AmountSliderControl & { disabled: boolean };

/** 开始拖动前检查滑块是否可用，以及是否正在签名认证。 */
export function useAmountSliderInput(
  control: AmountSliderControl,
  disabled: boolean,
  canStart: () => boolean,
): AmountSlider {
  const canStartNow = useMemoizedFn(canStart);
  return useMemo(
    () => ({
      ...control,
      disabled,
      start: () => !disabled && canStartNow() && control.start(),
    }),
    [control, disabled, canStartNow],
  );
}

/** 拖动时卡片显示预览，松手后显示用于询价的金额。 */
export function useAmountSliderPreview(
  slider: AmountSlider | undefined,
  sceneActive: boolean,
  hasBalance: boolean,
) {
  const [draftPercent, setDraftPercent] = useState<number | null>(null);
  const visible = !!slider?.pending && sceneActive && draftPercent !== null;
  const displayPercent = visible ? draftPercent : slider?.percent ?? 0;
  const lastPercent = useRef<number | null>(null);
  const bubbleRef = useRef<SliderBubbleHandle>(null);
  const onSlidingStart = useCallback(
    (initial: number) => {
      setDraftPercent(initial);
      lastPercent.current = slider?.start() ? initial : null;
    },
    [slider],
  );

  const onSliderValueChange = useCallback(
    (percent: number) => {
      if (lastPercent.current === null || percent === lastPercent.current) {
        return;
      }
      lastPercent.current = percent;
      bubbleRef.current?.setProgress(percent);
      setDraftPercent(percent);
      if (hasBalance && (percent === 0 || percent === 50 || percent === 100)) {
        trigger('impactLight', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }
    },
    [hasBalance],
  );

  const onAfterChangeSlider = useCallback(
    (percent: number) => {
      setDraftPercent(null);
      if (lastPercent.current !== null) {
        lastPercent.current = null;
        slider?.finish(percent);
      }
    },
    [slider],
  );

  return {
    amount: visible ? slider.previewAmount(displayPercent) : undefined,
    percent: displayPercent,
    visible,
    bubbleRef,
    gestureProps: {
      value: displayPercent,
      // 手势中断后，忽略排队的原生拖动事件。
      interactive: sceneActive && (draftPercent === null || !!slider?.pending),
      onSlidingStart,
      onValueChange: onSliderValueChange,
      onSlidingComplete: onAfterChangeSlider,
    },
  };
}
