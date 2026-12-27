import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';

import { PerpsProMarketBarSkeleton } from './PerpsProSceneSkeleton';
import { PerpsProSkeletonBlock } from './PerpsProSkeletonBlock';

jest.mock('@/components2024/CustomSkeleton', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');

  return {
    CustomSkeleton: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'custom-skeleton',
      }),
  };
});

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => ({
    styles: getStyle({
      colors2024: {
        'neutral-bg-1': '#ffffff',
        'neutral-info': '#c5c5cf',
      },
    }),
  }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

jest.mock('../orderbook/PerpsProOrderBookSkeleton', () => ({
  PerpsProOrderBookSkeleton: require('react-native').View,
}));

describe('PerpsProSkeletonBlock', () => {
  it('pulses fixed Android shapes directly and keeps percentage layout nested', () => {
    const platform = Platform.OS;
    const loop = jest.spyOn(Animated, 'loop');
    const timing = jest.spyOn(Animated, 'timing');
    try {
      Platform.OS = 'android';
      const view = render(
        <PerpsProSkeletonBlock
          height={12}
          style={{ borderRadius: 4 }}
          testID="depth"
          width={52}
        />,
      );
      const shape = screen.getByTestId('depth');
      expect(screen.queryByTestId('custom-skeleton')).toBeNull();
      expect(StyleSheet.flatten(shape.props.style)).toMatchObject({
        backgroundColor: '#c5c5cf',
        borderRadius: 4,
        height: 12,
        overflow: 'hidden',
        width: 52,
      });
      expect(shape.props).toMatchObject({
        accessibilityLabel: 'loading...',
        accessible: false,
      });
      expect(shape.props.onLayout).toBeUndefined();
      expect(loop).toHaveBeenCalledTimes(1);
      expect(timing.mock.calls.map(([, config]) => config)).toEqual([
        { duration: 300, toValue: 1, useNativeDriver: true },
        { duration: 300, toValue: 0.3, useNativeDriver: true },
      ]);
      const stop = jest.spyOn(loop.mock.results[0]!.value, 'stop');
      view.rerender(<PerpsProSkeletonBlock height={4} width="100%" />);
      expect(stop).toHaveBeenCalled();
      expect(screen.getByTestId('custom-skeleton').props.width).toBe('100%');
    } finally {
      loop.mockRestore();
      timing.mockRestore();
      Platform.OS = platform;
    }
  });

  it('keeps one pulse animation and uses a visible token-backed base', () => {
    render(
      <PerpsProSkeletonBlock
        height={8}
        style={{ borderRadius: 4 }}
        width={24}
      />,
    );

    const skeleton = screen.getByTestId('custom-skeleton');
    expect(skeleton.props.animation).toBe('none');
    expect(StyleSheet.flatten(skeleton.props.style)).toMatchObject({
      backgroundColor: '#c5c5cf',
      borderRadius: 4,
    });
  });

  it('leaves the header divider as the only line above the skeleton market bar', () => {
    render(<PerpsProMarketBarSkeleton />);

    const style = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-bar-skeleton').props.style,
    );
    expect(style).toMatchObject({ backgroundColor: '#ffffff', height: 40 });
    expect(style.borderTopWidth).toBeUndefined();
  });
});
