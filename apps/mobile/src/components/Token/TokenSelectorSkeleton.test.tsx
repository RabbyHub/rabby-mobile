import React from 'react';
import { render } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { TokenSelectorSkeleton } from './TokenSelectorSkeleton';

const mockBackground = 'rgba(255, 255, 255, 0.06)';
jest.mock('@rneui/themed', () => ({
  useTheme: () => ({ theme: { colors: { grey4: mockBackground } } }),
}));
jest.mock('@rneui/base', () => ({
  color: () => ({
    darken: () => ({
      rgb: () => ({ string: () => 'rgba(230, 230, 230, 0.06)' }),
    }),
  }),
}));

const styles = StyleSheet.create({
  tokenItem: { flexDirection: 'row', height: 70 },
  tokenLeft: { flexDirection: 'row' },
  tokenInfoCol: { flexDirection: 'column' },
  tokenInfoColRight: { alignItems: 'flex-end' },
});

afterEach(() => jest.restoreAllMocks());

it('paints ten rows without measuring the fixed placeholders and stops the single pulse on unmount', () => {
  const start = jest.fn();
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, 'timing');
  const loop = jest.spyOn(Animated, 'loop').mockReturnValue({
    start,
    stop,
    reset: jest.fn(),
  });
  const view = render(<TokenSelectorSkeleton styles={styles} />);
  const placeholders = view.getAllByTestId('RNE__Skeleton');
  expect(placeholders).toHaveLength(50);
  expect(placeholders.every(node => !node.props.onLayout)).toBe(true);
  expect(
    placeholders.slice(0, 5).map(node => StyleSheet.flatten(node.props.style)),
  ).toEqual([
    {
      width: 36,
      height: 36,
      borderRadius: 50,
      backgroundColor: mockBackground,
    },
    { width: 34, height: 20, borderRadius: 2, backgroundColor: mockBackground },
    { width: 70, height: 20, borderRadius: 2, backgroundColor: mockBackground },
    { width: 70, height: 18, borderRadius: 2, backgroundColor: mockBackground },
    { width: 34, height: 18, borderRadius: 2, backgroundColor: mockBackground },
  ]);
  expect(timing).toHaveBeenCalledWith(expect.anything(), {
    delay: 400,
    duration: 1500,
    toValue: 2,
    useNativeDriver: true,
  });
  view.rerender(<TokenSelectorSkeleton styles={{ ...styles }} />);
  expect(loop).toHaveBeenCalledTimes(1);
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).not.toHaveBeenCalled();
  view.unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});

it('keeps the empty header out of layout and pauses its pulse until reuse', () => {
  const start = jest.fn();
  const stop = jest.fn();
  jest
    .spyOn(Animated, 'loop')
    .mockReturnValue({ start, stop, reset: jest.fn() });
  const header = (active: boolean) => (
    <TokenSelectorSkeleton styles={styles} active={active} />
  );
  const view = render(header(true));
  const placeholder = view.getAllByTestId('RNE__Skeleton')[0];
  expect(start).toHaveBeenCalledTimes(1);
  view.rerender(header(false));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(view.queryByLabelText('loading...')).toBeNull();
  expect(view.root.props.importantForAccessibility).toBe('no-hide-descendants');
  expect(StyleSheet.flatten(view.root.props.style)).toEqual({
    height: 0,
    overflow: 'hidden',
  });
  view.rerender(header(true));
  expect(view.getAllByTestId('RNE__Skeleton')[0]).toBe(placeholder);
  expect(start).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(stop).toHaveBeenCalledTimes(2);
});
