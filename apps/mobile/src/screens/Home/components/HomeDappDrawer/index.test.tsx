import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import React from 'react';

import { HomeDappDrawer } from './index';

// Duo: `screen` reports the 678pt cover display, the panel must use the
// 979pt window.
const mockCoverScreenHeight = 678;
let mockWindowHeight = 979;
const mockScreenTop = 59;
// Read inside the drawer's worklets, like the repositioning reactions do.
const mockAppHeight = { value: mockWindowHeight };

jest.mock('@/core/dimensions', () => ({
  getDimensionsSnapshot: (dim: 'window' | 'screen') => ({
    width: 673,
    height: dim === 'screen' ? mockCoverScreenHeight : mockWindowHeight,
    scale: 3,
    fontScale: 1,
  }),
  useWindowDimensions: () => ({
    width: 673,
    height: mockWindowHeight,
    scale: 3,
    fontScale: 1,
  }),
  getAppHeight: () => mockAppHeight.value,
}));

jest.mock('react-native-gesture-handler', () => {
  const chainable: Record<string, unknown> = new Proxy(
    {},
    {
      get: (_target, key) => (key === 'then' ? undefined : () => chainable),
    },
  );
  return {
    Gesture: {
      Pan: () => chainable,
      Native: () => chainable,
    },
    GestureDetector: ({ children }: { children?: React.ReactNode }) => children,
  };
});

jest.mock('@/hooks/theme', () => ({
  // Mirrors the real hook's shape: `getStyle` is a `createGetStylesTurbo` result.
  useThemeTurbo: (opts?: { getStyle?: { getStyles?: Function } }) => {
    const colorsTurbo = new Proxy(
      {},
      { get: (_target, key) => (key === 'toJSON' ? undefined : '#000000') },
    );
    const safeAreaInsets = {
      top: mockScreenTop,
      bottom: 34,
      left: 0,
      right: 0,
    };
    const getStyles = opts?.getStyle?.getStyles;
    return {
      colorsTurbo,
      isLight: true,
      styles: getStyles
        ? getStyles({
            classicalColors: colorsTurbo,
            colors: colorsTurbo,
            colorsTurbo,
            isLight: true,
            language: 'en',
            safeAreaInsets,
            windowHeight: mockWindowHeight,
            windowWidth: 673,
          })
        : {},
    };
  },
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/assets/icons/common', () => ({
  RcNextSearchCC: () => null,
}));

jest.mock('@/assets2024/icons/browser', () => ({
  ReactIconHome: () => null,
}));

jest.mock('@/assets2024/icons/common/delete-cc.svg', () => () => null);
jest.mock('@/assets/icons/dapp/dapp-favorite-empty.svg', () => () => null);
jest.mock('@/assets/icons/dapp/dapp-favorite-empty-dark.svg', () => () => null);

jest.mock('./HomeDappDrawerContent', () => ({
  HomeDappDrawerContent: () => null,
}));

jest.mock('./DappDrawerTabsButton', () => ({
  DappDrawerTabsButton: () => null,
}));

jest.mock('@/components2024/Button', () => ({
  Button: () => null,
}));

jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowser: () => ({ setPartialBrowserState: jest.fn() }),
}));

jest.mock('@/hooks/useAppLayout', () => ({
  ...jest.requireActual('@/hooks/useAppLayout'),
  useSafeSizes: () => ({
    safeTop: mockScreenTop,
    safeHeaderTop: mockScreenTop,
    headerHeight: 52,
    safeOffHeader: 52 + mockScreenTop,
    safeOffScreenTop: mockWindowHeight - mockScreenTop,
    safeOffBottom: 34,
    systembarOffsetBottom: 34,
    androidOnlyBottomOffset: 0,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({
    top: mockScreenTop,
    bottom: 34,
    left: 0,
    right: 0,
  }),
}));

const flattenStyle = (style: unknown) => StyleSheet.flatten(style as any) || {};

const publishWindowHeight = (height: number) => {
  mockWindowHeight = height;
  mockAppHeight.value = height;
};

describe('HomeDappDrawer screen sizing', () => {
  beforeEach(() => {
    mockWindowHeight = 979;
    mockAppHeight.value = 979;
  });

  it('sizes the panel to the window, not the cover-display screen', () => {
    const screen = render(<HomeDappDrawer />);

    const panelStyle = flattenStyle(
      screen.getByTestId('home-dapp-drawer-panel').props.style,
    );
    const pageStyle = flattenStyle(
      screen.getByTestId('home-dapp-drawer-page').props.style,
    );

    expect(panelStyle.height).toBe(mockWindowHeight);
    // Filling the panel pins the footer to the bottom edge.
    expect(pageStyle.flex).toBe(1);
  });

  it('reads the height through the same source the reactions use', () => {
    publishWindowHeight(841);
    const view = render(<HomeDappDrawer />);

    expect(
      flattenStyle(view.getByTestId('home-dapp-drawer-panel').props.style)
        .height,
    ).toBe(841);
  });
});
