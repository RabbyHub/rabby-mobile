import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import { MultiAddressHomeHeader } from './MultiAddressHomeHeader';

// Component contract only. The native Paper/Fabric interop border composition
// still requires visual validation on iOS; the gradient is an external boundary.
let mockIsLight = true;
let mockNetWorthPress: () => void;
let mockToggleCurve: (expanded: boolean) => void;
const mockSetHomeTabIndex = jest.fn();
let mockChartTabName: string;
jest.mock('react-native-linear-gradient', () => {
  const ReactModule = require('react');
  return (props: object) =>
    ReactModule.createElement(require('react-native').View, props);
});
jest.mock('@react-native-community/blur', () => ({
  BlurView: require('react-native').View,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (theme: object) => object }) => {
    const theme = {
      isLight: mockIsLight,
      colors2024: {
        'neutral-black': '#000000',
        'neutral-bg-2': '#232428',
        'neutral-bg-5': 'rgba(47, 49, 53, 0.5)',
      },
    };
    return { ...theme, styles: getStyle(theme) };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/useGlobalStatus', () => ({
  useGlobalStatus: () => ({ isDisConnect: false }),
}));
jest.mock('@/components2024/GlobalWarning/Warining', () => ({
  GlobalWarning: () => null,
}));
jest.mock('../hooks/useHideBalance', () => ({
  useHideBalance: () => ['SHOW'],
}));
jest.mock(
  '@/screens/Address/components/MultiAssets/RenderRow/CurveChart',
  () => ({
    MultiChart: ({ onPressNetWorth, onToggleCurve, tabName }: any) => {
      mockNetWorthPress = onPressNetWorth;
      mockToggleCurve = onToggleCurve;
      mockChartTabName = tabName;
      return null;
    },
  }),
);
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: {
    homeTabScrollerRef: {
      current: { setIndex: (index: number) => mockSetHomeTabIndex(index) },
    },
  },
  HomeTabName: { overview: 'overview' },
}));
jest.mock('../utils/homeEntryAnalytics', () => ({
  trackHomeControlClick: jest.fn(),
}));

it.each([true, false])(
  'preserves the light gradient and dark card surface (light=%s)',
  isLight => {
    mockIsLight = isLight;
    render(<MultiAddressHomeHeader />);
    expect(mockChartTabName).toBe('overview');
    const borderWidth = isLight ? 1 : 2;
    const frames = screen.UNSAFE_getAllByType(View).filter(view => {
      const style = StyleSheet.flatten(view.props.style);
      return (
        style?.borderWidth === borderWidth && style?.position === 'absolute'
      );
    });
    expect(frames).toHaveLength(1);
    expect(StyleSheet.flatten(frames[0].props.style)).toMatchObject({
      borderRadius: 20,
      overflow: isLight ? 'hidden' : 'visible',
      borderColor: isLight ? 'rgba(255, 255, 255, 1)' : 'rgba(47, 49, 53, 0.5)',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
    if (isLight) {
      const gradient = screen.UNSAFE_getByType(LinearGradient);
      expect(gradient.props).toMatchObject({
        colors: ['rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, .54)'],
        start: { x: 0.25, y: 0.5 },
        end: { x: 0.75, y: 0.5 },
      });
      const gradientStyle = StyleSheet.flatten(gradient.props.style);
      expect(gradientStyle.borderWidth).toBeUndefined();
      expect(gradientStyle.borderRadius).toBeUndefined();
      expect(frames[0].findByType(LinearGradient)).toBe(gradient);
    } else {
      expect(StyleSheet.flatten(frames[0].props.style)).toMatchObject({
        backgroundColor: '#232428',
      });
      expect(screen.UNSAFE_queryByType(LinearGradient)).toBeNull();
    }
  },
);

describe('balance card clicks', () => {
  beforeEach(() => {
    jest.mocked(trackHomeControlClick).mockClear();
    mockSetHomeTabIndex.mockClear();
  });

  it('reports a tap on the balance or arrow and opens the second Home tab', () => {
    render(<MultiAddressHomeHeader />);
    act(() => mockNetWorthPress());
    expect(trackHomeControlClick).toHaveBeenCalledWith('portfolio_expand');
    expect(mockSetHomeTabIndex).toHaveBeenCalledWith(1);
  });

  it('reports the 24h chart state after each tap', () => {
    render(<MultiAddressHomeHeader />);
    act(() => mockToggleCurve(true));
    act(() => mockToggleCurve(false));
    expect(jest.mocked(trackHomeControlClick).mock.calls).toEqual([
      ['balance_change_24h', { balance_change_24h_after: 'expanded' }],
      ['balance_change_24h', { balance_change_24h_after: 'collapsed' }],
    ]);
  });
});
