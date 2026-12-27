import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

const offset = { value: 0 };
const pullPercent = { value: 0 };
const dispatch = jest.fn();
const ref = jest.fn();
let step: () => void;

function loadMotion(os: 'android' | 'ios', available: boolean) {
  let Motion!: typeof import('./HomeBottomBarMotion').HomeBottomBarMotion;
  jest.isolateModules(() => {
    jest.doMock('react', () => React);
    jest.doMock('react-native', () => ({
      Platform: { OS: os },
      UIManager: { hasViewManagerConfig: () => available },
      requireNativeComponent: () => View,
    }));
    jest.doMock('react-native-reanimated', () => ({
      __esModule: true,
      default: { View },
      clamp: (y: number, min: number, max: number) =>
        Math.max(min, Math.min(max, y)),
      useAnimatedRef: () => ref,
      dispatchCommand: dispatch,
      useSharedValue: (value: boolean) => React.useRef({ value }).current,
      useAnimatedReaction: (
        read: () => unknown,
        apply: (value: unknown, prev: unknown) => void,
      ) => {
        const previous = React.useRef<unknown>(null);
        step = () => {
          const frame = read();
          apply(frame, previous.current);
          previous.current = frame;
        };
      },
      useAnimatedStyle: (read: () => unknown) => read(),
    }));
    jest.doMock('@/components2024/GlassSurface', () => ({
      hasGlass: os === 'ios',
    }));
    jest.doMock('@/screens/Home/hooks/useHomeBottomBarScroll', () => ({
      homeBottomBarOffset: offset,
    }));
    jest.doMock('@/screens/Home/hooks/useHomeDrawerAnimate', () => ({
      homeDrawerAnimateMutable: { pullPercent },
    }));
    Motion = require('./HomeBottomBarMotion').HomeBottomBarMotion;
  });
  return Motion;
}

beforeEach(() => {
  offset.value = 0;
  pullPercent.value = 0;
  ref.mockImplementation(arg => (arg === undefined ? true : undefined));
  dispatch.mockClear();
});

it('follows scroll before layout, retries once and seeds each mount', () => {
  const Motion = loadMotion('android', true);
  offset.value = 100;
  const view = render(<Motion travel={80} />);
  const host = () => screen.root;
  const initial = host().props.initialMotion;
  expect(initial).toEqual([80, 0, 'none']);
  offset.value = 0.5;
  step();
  expect(dispatch).toHaveBeenCalledTimes(1);
  fireEvent(host(), 'layout');
  step();
  expect(dispatch).toHaveBeenCalledTimes(2);
  expect(dispatch).toHaveBeenLastCalledWith(
    ref,
    'rabbySetHomeBottomBarMotion',
    [0.5, 1 - 0.5 / 68, 'box-none'],
  );
  pullPercent.value = -50;
  step();
  expect(dispatch).toHaveBeenLastCalledWith(
    ref,
    'rabbySetHomeBottomBarMotion',
    [40, 1 - 40 / 68, 'none'],
  );
  view.rerender(<Motion travel={80} style={{ width: 320 }} />);
  step();
  expect(dispatch).toHaveBeenCalledTimes(3);
  expect(host().props.initialMotion).toBe(initial);
  view.rerender(<Motion travel={100} />);
  step();
  expect(dispatch).toHaveBeenLastCalledWith(
    ref,
    'rabbySetHomeBottomBarMotion',
    [50, 1 - 50 / 85, 'none'],
  );
  view.unmount();
  pullPercent.value = 0;
  offset.value = 0;
  render(<Motion travel={100} />);
  expect(host().props.initialMotion).toEqual([0, 1, 'box-none']);
});

it('resyncs at first layout if the initial reaction had no host', () => {
  const Motion = loadMotion('android', true);
  render(<Motion travel={80} />);
  ref.mockReturnValueOnce(null);
  step();
  expect(dispatch).not.toHaveBeenCalled();
  fireEvent(screen.root, 'layout');
  step();
  expect(dispatch).toHaveBeenCalledWith(ref, 'rabbySetHomeBottomBarMotion', [
    0,
    1,
    'box-none',
  ]);
});

it.each(['android', 'ios'] as const)(
  'retains the animated fallback on %s',
  os => {
    const Motion = loadMotion(os, os === 'ios');
    offset.value = 34;
    render(<Motion travel={80} />);
    expect(StyleSheet.flatten(screen.root.props.style)).toEqual({
      transform: [{ translateY: 34 }],
      opacity: os === 'ios' ? 1 : 0.5,
      pointerEvents: 'none',
    });
  },
);
