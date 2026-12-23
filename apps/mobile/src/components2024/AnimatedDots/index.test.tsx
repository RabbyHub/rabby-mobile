import { render } from '@testing-library/react-native';
import React from 'react';

const mockCancelAnimation = jest.fn();

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        ReactModule.createElement('View', props),
    },
    Easing: {
      bezier: () => () => 0,
    },
    cancelAnimation: (...args: unknown[]) => mockCancelAnimation(...args),
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useSharedValue: (initial: unknown) => ({ value: initial }),
    withDelay: (_delay: number, animation: unknown) => animation,
    withRepeat: (animation: unknown) => animation,
    withSequence: (...animations: unknown[]) => animations,
    withTiming: (value: unknown) => value,
  };
});

jest.mock('@/components/Typography', () => {
  const { Text: RNText } = require('react-native');
  return { Text: RNText };
});

import { AnimatedDots } from './index';

describe('AnimatedDots', () => {
  beforeEach(() => {
    mockCancelAnimation.mockClear();
  });

  it('cancels every repeating dot animation when unmounted', () => {
    const { unmount } = render(<AnimatedDots count={3} />);

    expect(mockCancelAnimation).not.toHaveBeenCalled();

    unmount();

    expect(mockCancelAnimation).toHaveBeenCalledTimes(3);
  });
});
