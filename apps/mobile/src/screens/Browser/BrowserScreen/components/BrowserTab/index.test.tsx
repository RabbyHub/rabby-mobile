import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { BrowserTab } from './index';

const mockWebViewRender = jest.fn();
const mockWebViewMount = jest.fn();
const mockWebViewUnmount = jest.fn();
let mockIsShowSearch = false;

jest.mock('react-native-webview', () => {
  const { useLayoutEffect } = require('react');
  const { View: MockView } = require('react-native');
  function MockWebView(props: { disableJsPromptLike?: boolean }) {
    mockWebViewRender(props);
    // Suspense and Activity run this cleanup when they hide a subtree.
    useLayoutEffect(() => {
      mockWebViewMount();
      return mockWebViewUnmount;
    }, []);
    return <MockView testID="webview" />;
  }
  return { __esModule: true, default: MockWebView };
});
jest.mock('react-native-view-shot', () => ({
  __esModule: true,
  default: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-gesture-handler', () => ({
  NativeViewGestureHandler: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-inappbrowser-reborn', () => ({}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({
    getStyle,
  }: {
    getStyle: (ctx: { colors: object; colors2024: object }) => object;
  }) => ({ styles: getStyle({ colors: {}, colors2024: {} }) }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/constant', () => ({
  APP_UA_PARIALS: { UA_FULL_NAME: 'Rabby' },
  isNonPublicProductionEnv: false,
}));
jest.mock('@/constant/layout', () => ({ ScreenLayouts2: {} }));
jest.mock('@/constant/dappView', () => ({ parsePossibleURL: jest.fn() }));
jest.mock('@/core/dimensions', () => ({
  getDimensionsSnapshot: () => ({ width: 390, height: 844 }),
  useAppHeight: () => 844,
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: false, IS_IOS: true }));
jest.mock('@/core/config/online', () => ({ getOnlineConfig: jest.fn() }));
jest.mock('@/core/serviceApi/browser', () => ({
  saveBrowserScreenshot: jest.fn(),
}));
jest.mock('@/core/serviceApi/perps', () => ({ perpsServiceApi: {} }));
jest.mock('@/core/serviceApi/preference', () => ({
  setHasShowAsterPopup: jest.fn(),
}));
jest.mock('@/core/bridges/BackgroundBridgeBoundary', () => ({
  BackgroundBridgeBoundary: ({
    children,
  }: {
    children: (setup: object) => React.ReactNode;
  }) =>
    children({
      bridgeHardenScript: '',
      onLoadStart: () => {},
      onMessage: () => {},
    }),
}));
jest.mock('@/components/WebView/hooks', () => {
  const { useRef, useState } = require('react');
  return {
    useWebViewControl: () => {
      const [webviewState, setWebViewState] = useState({
        url: '',
        resolvedUrl: '',
        title: '',
      });
      return {
        webviewRef: useRef(null),
        webviewIdRef: useRef(''),
        urlRef: useRef(''),
        titleRef: useRef(''),
        iconRef: useRef(undefined),
        webviewState,
        setWebViewState,
        webviewActions: {},
      };
    },
  };
});
jest.mock('@/components/WebView/utils', () => ({
  checkShouldStartLoadingWithRequestForDappWebView: jest.fn(),
}));
jest.mock('@/hooks/browser/useBrowser', () => ({
  canBrowserTabOpenExternalUrl: () => false,
  useBrowser: () => ({
    browserState: { isShowBrowser: true, isShowSearch: mockIsShowSearch },
    setPartialBrowserState: jest.fn(),
  }),
  useBrowserActiveTabState: () => [{}, jest.fn()],
}));
jest.mock('@/hooks/browser/useBrowserBookmark', () => ({
  useBrowserBookmark: () => ({ bookmarkStore: { ids: [] } }),
}));
jest.mock('@/hooks/useBootstrap', () => ({
  useJavaScriptBeforeContentLoaded: () => ({ entryScriptWeb3Loaded: true }),
}));
jest.mock('@/hooks/useDapps', () => ({
  useDappAccountResolver: () => () => null,
  useDapps: () => ({ dapps: {} }),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: [] }),
}));
jest.mock('../../hooks/useHyperliquidReferral', () => ({
  useAsterReferral: () => ({}),
  useHyperliquidReferral: () => ({}),
}));
jest.mock('./BrowserHeader', () => {
  const { View: MockView } = require('react-native');
  return { BrowserHeader: () => <MockView testID="tab-nav" /> };
});
jest.mock('./BrowserFooter', () => ({ BrowserFooter: () => null }));
jest.mock('./BrowserProgressBar', () => ({ BrowserProgressBar: () => null }));
jest.mock('./AsterPerpsInvitePopup', () => ({
  AsterPerpsInvitePopup: () => null,
}));
jest.mock('./CurrentDappPopup', () => ({ CurrentDappPopup: () => null }));
jest.mock('./WebivewError', () => ({ WebviewError: () => null }));
jest.mock('@/components2024/AccountSelector/AccountSelectorPopup', () => ({
  AccountSelectorPopup: () => null,
}));
jest.mock('@/components2024/Toast', () => ({ toast: {} }));
jest.mock('@/screens/Perps/components/PerpsInvitePopup', () => ({
  PerpsInvitePopup: () => null,
}));

const Tab = ({
  isActive,
  count = 1,
}: {
  isActive: boolean;
  count?: number;
}) => (
  <View>
    <BrowserTab
      origin="https://dapp.example"
      tabId="tab"
      url="https://dapp.example"
      isActive={isActive}
      tabsCount={count}
      webviewProps={{ disableJsPromptLike: !isActive }}
    />
  </View>
);

const find = (view: ReturnType<typeof render>, testID: string) =>
  view.getByTestId(testID, { includeHiddenElements: true });

function getAncestorStyles(instance: ReactTestInstance) {
  const styles: Record<string, unknown>[] = [];
  for (let node = instance.parent; node; node = node.parent) {
    if (typeof node.type === 'string') {
      styles.push(StyleSheet.flatten(node.props.style) || {});
    }
  }
  return styles;
}

describe('BrowserTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsShowSearch = false;
  });

  it('keeps the WebView in the native tree while the tab is inactive', () => {
    const view = render(<Tab isActive />);
    view.rerender(<Tab isActive={false} />);

    // Fabric on iOS deletes `display: 'none'` views, WebView included.
    const styles = getAncestorStyles(find(view, 'webview'));
    expect(styles.some(style => style.display === 'none')).toBe(false);
    expect(styles.some(style => style.opacity === 0)).toBe(true);

    view.rerender(<Tab isActive />);

    expect(
      getAncestorStyles(find(view, 'webview')).some(
        style => style.opacity === 0,
      ),
    ).toBe(false);
    expect(mockWebViewMount).toHaveBeenCalledTimes(1);
    expect(mockWebViewUnmount).not.toHaveBeenCalled();
  });

  it('tells the WebView it is inactive, then stops re-rendering it', () => {
    const view = render(<Tab isActive />);
    view.rerender(<Tab isActive={false} />);

    expect(mockWebViewRender).toHaveBeenLastCalledWith(
      expect.objectContaining({ disableJsPromptLike: true }),
    );

    mockWebViewRender.mockClear();
    view.rerender(<Tab isActive={false} count={2} />);
    expect(mockWebViewRender).not.toHaveBeenCalled();

    view.rerender(<Tab isActive count={2} />);
    expect(mockWebViewRender).toHaveBeenLastCalledWith(
      expect.objectContaining({ disableJsPromptLike: false }),
    );
  });

  it('keeps the navigation bar mounted so the page is not resized', () => {
    const view = render(<Tab isActive />);
    view.rerender(<Tab isActive={false} />);

    expect(find(view, 'tab-nav')).toBeTruthy();
  });

  it('keeps an inactive tab at the size it was last shown at', () => {
    const layout = (height: number) => ({
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });
    const view = render(<Tab isActive />);
    fireEvent(find(view, 'webview'), 'layout', layout(757));

    // The search keyboard shrinks the sheet before the user opens another tab.
    mockIsShowSearch = true;
    view.rerender(<Tab isActive />);
    fireEvent(find(view, 'webview'), 'layout', layout(456));
    mockIsShowSearch = false;
    view.rerender(<Tab isActive={false} />);

    expect(getAncestorStyles(find(view, 'webview'))).toContainEqual(
      expect.objectContaining({ width: 390, height: 757 }),
    );
  });
});
