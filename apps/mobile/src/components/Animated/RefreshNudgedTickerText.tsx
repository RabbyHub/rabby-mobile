// 刷新后如果数字没变，就临时把最后一位可见数字减 1”的效果。

import React, { useLayoutEffect } from 'react';
import {
  makeMutable,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';

import AnimatedTickerText from './AnimatedTickerText';
import { areAnimatedTickerPropsEqual } from './AnimatedTickerText.utils';
import {
  nudgeLastVisibleDigitText,
  shouldNudgeRefreshText,
} from './RefreshNudgedTickerText.utils';
import { useOptionalScreenFocused } from './useOptionalScreenFocused';

const FLASH_DURATION = 320;
const svRefreshCaptureToken = makeMutable(0);
const svRefreshFlashToken = makeMutable(0);
const svRefreshFlashActive = makeMutable(false);
let refreshToken = 0;
let flashTimer: ReturnType<typeof setTimeout> | undefined;

export const startAnimatedTickerRefreshNudge = () => {
  refreshToken += 1;
  svRefreshCaptureToken.value = refreshToken;
  return refreshToken;
};

export const endAnimatedTickerRefreshNudge = (token?: number) => {
  svRefreshFlashToken.value = token ?? svRefreshCaptureToken.value;
  svRefreshFlashActive.value = true;

  if (flashTimer) {
    clearTimeout(flashTimer);
  }
  flashTimer = setTimeout(() => {
    svRefreshFlashActive.value = false;
    flashTimer = undefined;
  }, FLASH_DURATION);
};

export const withAnimatedTickerRefreshNudge = async <T,>(
  task: () => T | Promise<T>,
) => {
  const token = startAnimatedTickerRefreshNudge();
  const result = await task();
  endAnimatedTickerRefreshNudge(token);
  return result;
};

type Props = React.ComponentProps<typeof AnimatedTickerText>;

const RefreshNudgedTickerText = ({
  value,
  maxLength = 16,
  active = true,
  animate = true,
  ...props
}: Props) => {
  const isScreenFocused = useOptionalScreenFocused();
  const isNudgeActive = active && animate && isScreenFocused;

  const isNudgeEnabled = useSharedValue(isNudgeActive);
  const capturedText = useSharedValue('');
  const capturedToken = useSharedValue(0);

  useLayoutEffect(() => {
    if (isNudgeEnabled.value !== isNudgeActive) {
      isNudgeEnabled.value = isNudgeActive;
    }
  }, [isNudgeActive, isNudgeEnabled]);

  useAnimatedReaction(
    () => svRefreshCaptureToken.value,
    token => {
      if (!token || !isNudgeEnabled.value) {
        return;
      }
      capturedToken.value = token;
      capturedText.value = value.value || '';
    },
    [isNudgeEnabled, value],
  );

  const displayValue = useDerivedValue(() => {
    const text = value.value || '';

    if (
      !isNudgeEnabled.value ||
      !svRefreshFlashActive.value ||
      capturedToken.value !== svRefreshFlashToken.value ||
      !shouldNudgeRefreshText(capturedText.value, text, maxLength)
    ) {
      return text;
    }

    return nudgeLastVisibleDigitText(text, maxLength);
  }, [isNudgeEnabled, maxLength, value]);

  return (
    <AnimatedTickerText
      {...props}
      value={displayValue}
      maxLength={maxLength}
      active={active}
      animate={animate}
    />
  );
};

export default React.memo(RefreshNudgedTickerText, areAnimatedTickerPropsEqual);
