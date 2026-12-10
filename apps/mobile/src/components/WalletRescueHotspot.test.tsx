import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { WalletRescueHotspot } from './WalletRescueHotspot';

const mockNavigate = jest.fn();
const mockNavigation = { navigate: mockNavigate };
let mockBlur: (() => void) | undefined;

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => mockNavigation,
}));
jest.mock('@/constant/layout', () => ({
  RootNames: { WalletRescue: 'WalletRescue' },
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (onFocus: () => () => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      mockBlur = onFocus();
      return () => {
        mockBlur?.();
        mockBlur = undefined;
      };
    }, [onFocus]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, right: 8, bottom: 16, left: 0 }),
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 25, right: 84 }),
}));

describe('WalletRescueHotspot', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNavigate.mockClear();
  });

  afterEach(() => jest.useRealTimers());

  function renderHotspot() {
    const view = render(<WalletRescueHotspot />);
    const target = view.getByTestId('wallet-rescue-hotspot', {
      includeHiddenElements: true,
    });
    return {
      target,
      view,
      tap(times: number) {
        for (let i = 0; i < times; i += 1) {
          fireEvent.press(target, { stopPropagation: jest.fn() });
        }
      },
    };
  }

  it('covers a quarter of the inset content width and height from the top left', () => {
    const { target, view } = renderHotspot();
    expect(StyleSheet.flatten(target.props.style)).toMatchObject({
      top: 0,
      left: 0,
      width: '25%',
      height: '25%',
    });
    const contentArea = view
      .UNSAFE_getAllByType(View)
      .find(node => node.props.pointerEvents === 'box-none');
    expect(StyleSheet.flatten(contentArea?.props.style)).toMatchObject({
      top: 20,
      right: 84,
      bottom: 16,
      left: 25,
    });
  });

  it('opens on the tenth consecutive press', () => {
    const { tap } = renderHotspot();
    tap(9);
    expect(mockNavigate).not.toHaveBeenCalled();
    tap(1);
    expect(mockNavigate).toHaveBeenCalledWith('WalletRescue');
  });

  it('clears its count on timeout and on navigation blur', () => {
    const { tap } = renderHotspot();
    tap(9);
    jest.advanceTimersByTime(1_501);
    tap(9);
    expect(mockNavigate).not.toHaveBeenCalled();
    act(() => mockBlur?.());
    tap(9);
    expect(mockNavigate).not.toHaveBeenCalled();
    tap(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });
});
