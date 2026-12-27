import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { DRAWER_TOP_BAR_HEIGHT } from './constants';
import { HomeDrawerTabBar } from './HomeDrawerTabBar';

// Component unit coverage: the real underline style callback at controlled
// pager positions. Timing, Fabric mounting and the UI thread are not
// simulated.
jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  // Piecewise-linear and clamped, like Reanimated's `Extrapolate.CLAMP`.
  const interpolate = (value: number, input: number[], output: number[]) => {
    if (value <= input[0]) {
      return output[0];
    }
    for (let i = 1; i < input.length; i++) {
      if (value <= input[i]) {
        const t = (value - input[i - 1]) / (input[i] - input[i - 1]);
        return output[i - 1] + t * (output[i] - output[i - 1]);
      }
    }
    return output[output.length - 1];
  };
  return {
    __esModule: true,
    default: { View: NativeView },
    interpolate,
    Extrapolate: { CLAMP: 'clamp' },
    useDerivedValue: (callback: () => unknown) => ({ value: callback() }),
    useAnimatedStyle: (callback: () => object) => callback(),
    useSharedValue: (value: unknown) => ReactModule.useRef({ value }).current,
    // Shared layout values made when modules load.
    makeMutable: (value: unknown) => ({ value }),
    useAnimatedReaction: jest.fn(),
    runOnJS: (fn: unknown) => fn,
  };
});

// A first-floor header taller than the default one (54 instead of 46, title
// line at 22 instead of 26, indicator 32 under it), as a Home header redesign
// may make it. The row arithmetic must hold away from the defaults.
jest.mock('@/constant/home', () => {
  const actual = jest.requireActual('@/constant/home');
  return {
    ...actual,
    HOME_TOP_HEADER_SIZES: {
      ...actual.HOME_TOP_HEADER_SIZES,
      headerHeight: 54,
      headerTitleCenterY: 22,
      topHeaderHeight: 58,
    },
  };
});

jest.mock('react-native-gesture-handler', () => {
  const chainable: Record<string, unknown> = new Proxy(
    {},
    {
      get: (_target, key) => (key === 'then' ? undefined : () => chainable),
    },
  );
  return {
    Gesture: { Pan: () => chainable },
    GestureDetector: ({ children }: { children?: React.ReactNode }) => children,
  };
});

jest.mock('@/hooks/theme', () => ({
  useTheme2024: (opts?: { getStyle?: { getStyles?: Function } }) => {
    const colors2024 = new Proxy(
      {},
      { get: (_target, key) => (key === 'toJSON' ? undefined : '#000000') },
    );
    return {
      colors2024,
      isLight: true,
      styles:
        opts?.getStyle?.getStyles?.({
          colors2024,
          isLight: true,
          safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
        }) ?? {},
    };
  },
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/assets2024/icons/home/favorite-chip-cc.svg', () => () => null);

const tabs = [
  { name: 'more', label: 'More Features' },
  { name: 'favorite', label: 'Favorites', favorite: true },
];

// Each tab is its label plus 8 of padding on either side.
const layoutTabs = (view: ReturnType<typeof render>) => {
  fireEvent(view.getByTestId('home-drawer-tab-more'), 'layout', {
    nativeEvent: { layout: { x: 12, y: 0, width: 80, height: 46 } },
  });
  fireEvent(view.getByTestId('home-drawer-tab-favorite'), 'layout', {
    nativeEvent: { layout: { x: 92, y: 0, width: 48, height: 46 } },
  });
};

const renderBar = (position: number) => {
  const props = {
    tabs,
    index: { value: Math.round(position) } as any,
    indexDecimal: { value: position } as any,
    onTabPress: jest.fn(),
  };
  const view = render(<HomeDrawerTabBar {...props} />);
  layoutTabs(view);
  // The style callbacks read the measured labels on their next run.
  view.rerender(<HomeDrawerTabBar {...props} />);
  const styleOf = (testID: string) =>
    StyleSheet.flatten(view.getByTestId(testID).props.style);
  return {
    bar: styleOf('home-drawer-tab-underline'),
    start: styleOf('home-drawer-tab-underline-start'),
    middle: styleOf('home-drawer-tab-underline-middle'),
    end: styleOf('home-drawer-tab-underline-end'),
  };
};

describe('HomeDrawerTabBar row', () => {
  it("puts the labels on the first floor's title line and the underline 14 under them", () => {
    const view = render(
      <HomeDrawerTabBar
        tabs={tabs}
        index={{ value: 0 } as any}
        indexDecimal={{ value: 0 } as any}
        onTabPress={jest.fn()}
      />,
    );
    const tab = StyleSheet.flatten(
      view.getByTestId('home-drawer-tab-more').props.style,
    );
    const underline = StyleSheet.flatten(
      view.getByTestId('home-drawer-tab-underline').props.style,
    );
    // The label is centred in the part of the tab under its top padding.
    const labelCenter = tab.paddingTop + (tab.height - tab.paddingTop) / 2;
    expect(labelCenter).toBe(22);
    expect(underline.top).toBe(36);
    // The strip ends with the underline instead of on the indicator line 18
    // lower, so the pages start 12 under it.
    expect(DRAWER_TOP_BAR_HEIGHT).toBe(39);
  });
});

describe('HomeDrawerTabBar underline', () => {
  it('stays hidden until the labels are measured', () => {
    const view = render(
      <HomeDrawerTabBar
        tabs={tabs}
        index={{ value: 0 } as any}
        indexDecimal={{ value: 0 } as any}
        onTabPress={jest.fn()}
      />,
    );
    expect(
      StyleSheet.flatten(
        view.getByTestId('home-drawer-tab-underline').props.style,
      ).opacity,
    ).toBe(0);
  });

  it('sits under the selected label', () => {
    const { start, middle, end } = renderBar(1);
    // The favorites label: x 100, 32 wide. Caps 4 wide at both ends, the
    // 48-wide middle stretched over the 28 between their centres.
    expect(start.transform).toEqual([{ translateX: 100 }]);
    expect(end.transform).toEqual([{ translateX: 100 + 32 - 3 }]);
    expect(middle.transform).toEqual([
      { translateX: 100 + 1.5 + (29 - 48) / 2 },
      { scaleX: 29 / 48 },
    ]);
  });

  it('follows the swipe with transforms only, never a new width', () => {
    const { bar, start, middle, end } = renderBar(0.25);
    // A quarter of the way from the first label (x 20, 64 wide) to the
    // second (x 100, 32 wide): left edge 40, 56 wide.
    expect(bar.opacity).toBe(1);
    expect(start.width).toBe(3);
    expect(end.width).toBe(3);
    expect(middle.width).toBe(48);
    expect(start.transform).toEqual([{ translateX: 40 }]);
    expect(end.transform).toEqual([{ translateX: 40 + 56 - 3 }]);
    expect(middle.transform).toEqual([
      { translateX: 40 + 1.5 + (53 - 48) / 2 },
      { scaleX: 53 / 48 },
    ]);
  });

  it('keeps its ends round however much the bar is stretched', () => {
    const { start, end } = renderBar(0);
    // Round caps that are only moved: no scale ever reaches them.
    for (const cap of [start, end]) {
      expect(cap.borderRadius).toBe(cap.height / 2);
      expect(cap.width).toBe(cap.height);
      expect(cap.transform).toHaveLength(1);
      expect(cap.transform[0]).not.toHaveProperty('scaleX');
    }
  });
});
