import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { HyperliquidPerpsEntry } from './HyperliquidPerpsEntry';

// Component contract: the real styles on a touchable double that has the two
// views of the real one, so the shrink rule is checked on the view that is the
// row item. Jest does no layout: whether the label fits is a device check.
let mockWidth = 393;

jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: () => ({ width: mockWidth, height: 800 }),
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true, IS_IOS: false }));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: unknown) => unknown }) => {
    const ctx = { colors2024: { 'neutral-bg-1': '#fff' }, isLight: true };
    return { ...ctx, styles: getStyle(ctx) };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowser: () => ({ activeTabId: 'tab', setPartialBrowserState: jest.fn() }),
  canBrowserTabOpenExternalUrl: () => true,
}));
jest.mock('@/hooks/browser/browserPerpsNavigation', () => ({
  browserPerpsNavigation: { begin: jest.fn() },
}));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({
  navigateToPerpsHome: jest.fn(),
  navigateToPreferredPerps: jest.fn(),
}));
jest.mock('@/utils/navigation', () => ({
  naviPush: jest.fn(),
  navigationRef: { isReady: () => true },
}));
jest.mock('@/hooks/account', () => ({
  storeApiAccounts: { getAccounts: () => [] },
}));
jest.mock('@/hooks/appSettings', () => ({
  useEnablePerpsWatchAddress: () => ({ enablePerpsWatchAddress: false }),
}));
jest.mock('@/hooks/useDapps', () => ({ useDapps: () => ({ dapps: {} }) }));
jest.mock('./hyperliquidPerpsAccount', () => ({
  HYPERLIQUID_APP_ORIGIN: 'https://app.hyperliquid.xyz',
  resolveHyperliquidPerpsAccount: jest.fn(),
}));
jest.mock('@/assets/icons/common', () => ({ RcIconJumpCC: () => null }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@react-native-community/blur', () => ({ BlurView: () => null }));
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    TouchableOpacity: ({
      containerStyle,
      style,
      children,
    }: {
      containerStyle?: object;
      style?: object;
      children: React.ReactNode;
    }) => (
      <View testID="button" style={containerStyle}>
        <View style={style}>{children}</View>
      </View>
    ),
  };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const label = () => screen.getByText('page.browser.openInRabbyPerps');

it('lets the button itself shrink, so it never covers the actions', () => {
  render(<HyperliquidPerpsEntry />);

  expect(screen.getByTestId('button')).toHaveStyle({ flexShrink: 1 });
  expect(label()).toHaveStyle({ flexShrink: 1 });
  expect(label().props.numberOfLines).toBe(1);
});

it.each([
  [320, 12, false],
  [360, 12, true],
  [389, 12, true],
  [390, 14, true],
])(
  'at a width of %i the label is %i and may shrink further: %s',
  (width, fontSize, mayShrink) => {
    mockWidth = width;
    render(<HyperliquidPerpsEntry />);

    expect(label()).toHaveStyle({ fontSize });
    expect(label().props.adjustsFontSizeToFit).toBe(mayShrink);
  },
);
