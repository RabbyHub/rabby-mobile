import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { BrowserHandler } from './BrowserHandler';

// Component contract: the history entry is always in the browser's top bar and
// only opens the layer. Everything around it is a test double.
const mockSetState = jest.fn();
const mockDismissKeyboard = jest.fn();
let mockUrl = '';
let mockBrowserState: Record<string, boolean>;

jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowser: () => ({
    browserState: mockBrowserState,
    setPartialBrowserState: mockSetState,
    closeTab: jest.fn(),
    onHideBrowser: jest.fn(),
    activeTabId: 'tab',
  }),
  useBrowserActiveTabState: () => [{ url: mockUrl, isDapp: true }],
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardController: { dismiss: () => mockDismissKeyboard() },
}));
jest.mock('@/hooks/browser/browserServiceDependencies', () => ({
  withBrowserDappServices: (component: unknown) => component,
}));
jest.mock('@/hooks/useDapps', () => ({ useDapps: () => ({ dapps: {} }) }));
jest.mock('@/core/apis', () => ({ apisDapp: { disconnect: jest.fn() } }));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: false, IS_IOS: true }));
jest.mock('@/components2024/Toast', () => ({ toast: { success: jest.fn() } }));
jest.mock('@/utils/events', () => ({
  EVENT_BROWSER_ACTION: 'EVENT_BROWSER_ACTION',
  eventBus: { emit: jest.fn() },
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {}, isLight: true }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/assets2024/icons/browser', () => ({
  RcIconClose1CC: () => null,
  RcIconMore1CC: () => null,
}));
jest.mock('@/assets2024/icons/browser/favorite-cc.svg', () => () => null);
jest.mock('../BrowserScreen/components/BrowserTab/DropdownMenuView', () => ({
  DropdownMenuView: () => null,
}));
jest.mock('./BrowserHistoryEntryIcon', () => ({
  BrowserHistoryEntryIcon: () => null,
}));
jest.mock('./HyperliquidPerpsEntry', () => {
  const RN = require('react-native');
  return {
    HyperliquidPerpsEntry: () => <RN.Text>Open in Rabby Perps</RN.Text>,
  };
});
jest.mock('./hyperliquidPerpsAccount', () => ({
  isHyperliquidAppUrl: (url: string) => url.includes('hyperliquid'),
}));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
  TouchableWithoutFeedback: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockUrl = 'https://app.uniswap.org';
  mockBrowserState = { isShowBrowser: true };
});

it('opens the history layer and closes the page keyboard', () => {
  render(<BrowserHandler />);
  fireEvent.press(screen.getByTestId('browser-history-entry'));

  expect(mockSetState.mock.calls).toEqual([[{ isShowHistory: true }]]);
  expect(mockDismissKeyboard).toHaveBeenCalledTimes(1);
});

it('stays left of the Hyperliquid entry', () => {
  mockUrl = 'https://app.hyperliquid.xyz/trade';
  render(<BrowserHandler />);

  const tree = JSON.stringify(screen.toJSON());
  const history = tree.indexOf('browser-history-entry');
  expect(history).toBeGreaterThan(-1);
  expect(history).toBeLessThan(tree.indexOf('Open in Rabby Perps'));
});

it.each(['isShowSearch', 'isShowManage'])('is hidden during %s', overlay => {
  mockBrowserState = { isShowBrowser: true, [overlay]: true };
  render(<BrowserHandler />);

  expect(screen.queryByTestId('browser-history-entry')).toBeNull();
});
