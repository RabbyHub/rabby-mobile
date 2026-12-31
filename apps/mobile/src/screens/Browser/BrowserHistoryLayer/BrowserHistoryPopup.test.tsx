import React from 'react';
import { BackHandler } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { BrowserHistoryPopup } from './BrowserHistoryPopup';

// Component contract: the real popup decides what the layer shows, what the
// hardware back key does and when the browser gives way. The sheet, the inner
// stack, the browser state and the root navigation are test doubles.
const mockSetState = jest.fn();
const mockNavigator = jest.fn();
const mockReadAccounts = jest.fn();
const mockReadDapps = jest.fn();
const mockLayerNavigation = {
  isReady: () => true,
  getRootState: () => mockLayerPages,
  canGoBack: jest.fn(() => false),
  goBack: jest.fn(),
};
const mockReopenOnReturn = jest.fn();
const mockLayerPages = {
  routes: [{ name: 'History' }, { name: 'TokenDetail' }],
};
const mockSheet = {
  close: jest.fn(),
  animationConfigs: undefined as unknown,
  backgroundStyle: undefined as unknown,
  finishOpening: () => {},
  finishClosing: () => {},
};
let mockIsIOS = true;
let mockShown = true;
let mockLeftPages: { accountKey: string; state: unknown } | undefined;
let mockDapps: Record<string, unknown> = {};
let mockRootRoute = { key: 'home-1', name: 'Home' };
let mockRootListener: (() => void) | undefined;
let mockLayer: {
  account: { address: string } | null;
  onReady: () => void;
  onClose: () => void;
  onSwipedBack: () => void;
};

jest.mock('@react-navigation/native', () => ({
  useNavigationContainerRef: () => mockLayerNavigation,
}));
jest.mock('@/utils/navigation', () => ({
  navigationRef: {
    getCurrentRoute: () => mockRootRoute,
    addListener: (_: string, listener: () => void) => {
      mockRootListener = listener;
      return () => {
        mockRootListener = undefined;
      };
    },
  },
}));
jest.mock('@/hooks/browser/useBrowser', () => ({
  browserApis: {
    setPartialBrowserState: (state: unknown) => mockSetState(state),
  },
  getBrowserStateSnapshot: () => ({ isShowHistory: mockShown }),
  useBrowserHistoryPages: () => mockLeftPages,
  useBrowserActiveTabState: () => [{ url: 'https://app.uniswap.org/swap' }],
  useIsBrowserHistoryShown: () => mockShown,
}));
jest.mock('./returnToHistoryLayer', () => ({
  getCoveredRootPageKey: () => 'stack-root-1',
  reopenHistoryLayerOnReturn: (args: unknown) => mockReopenOnReturn(args),
}));
jest.mock('@/hooks/useDapps', () => ({
  useDapps: () => {
    mockReadDapps();
    return { dapps: mockDapps };
  },
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => {
    mockReadAccounts();
    return { accounts: mockAccounts };
  },
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: { background: 'page colour' } }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/constant/layout', () => ({
  RootNames: { Unlock: 'Unlock' },
  makeTxPageBackgroundColors: () => '#fff',
}));
jest.mock('@/core/native/utils', () => ({
  get IS_IOS() {
    return mockIsIOS;
  },
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  SystemColumnInsetContext: require('react').createContext(null),
}));
jest.mock('@/components/AutoLockView', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactLib = require('react');
  return {
    // Like gorhom: closing takes a while, and a present() meanwhile is dropped.
    AppBottomSheetModal: ReactLib.forwardRef(
      (
        props: {
          children: React.ReactNode;
          animationConfigs?: unknown;
          backgroundStyle?: unknown;
          onChange: (index: number) => void;
          onDismiss: () => void;
        },
        ref: unknown,
      ) => {
        const [open, setOpen] = ReactLib.useState(false);
        mockSheet.animationConfigs = props.animationConfigs;
        mockSheet.backgroundStyle = props.backgroundStyle;
        mockSheet.finishOpening = () => props.onChange(0);
        mockSheet.finishClosing = () => {
          setOpen(false);
          props.onChange(-1);
          props.onDismiss();
        };
        ReactLib.useImperativeHandle(ref, () => ({
          present: () => setOpen(true),
          close: mockSheet.close,
        }));
        return open ? props.children : null;
      },
    ),
  };
});
jest.mock('./BrowserHistoryNavigator', () => {
  const RN = require('react-native');
  return {
    BrowserHistoryNavigator: (props: typeof mockLayer) => {
      mockLayer = props;
      mockNavigator(props);
      return (
        <RN.Text>
          {props.account ? `history ${props.account.address}` : 'connect'}
        </RN.Text>
      );
    },
  };
});

const mango = { address: '0xA', type: 'Simple Key Pair', brandName: 'Key' };
const papaya = { address: '0xB', type: 'Simple Key Pair', brandName: 'Key' };
const mockAccounts = [mango, papaya];
const MANGO_KEY = '0xa-Simple Key Pair-Key';
const connect = (account: typeof mango | null, isConnected = true) => {
  mockDapps = {
    'https://app.uniswap.org': { isConnected, currentAccount: account },
  };
};
const HIDE_BROWSER = expect.objectContaining({ isShowBrowser: false });

let pressBack: () => boolean | null | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsIOS = true;
  mockShown = true;
  mockLeftPages = undefined;
  mockRootRoute = { key: 'home-1', name: 'Home' };
  mockLayerNavigation.canGoBack.mockReturnValue(false);
  connect(mango);
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, handler) => {
      pressBack = handler;
      return { remove: jest.fn() } as never;
    });
});

it('shows the history of the wallet the dapp is connected with, and follows a switch', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(screen.getByText('history 0xA')).toBeTruthy();

  connect(papaya);
  rerender(<BrowserHistoryPopup />);
  expect(screen.getByText('history 0xB')).toBeTruthy();
});

it('guides to connect instead of showing another wallet', () => {
  connect(mango, false);
  render(<BrowserHistoryPopup />);

  expect(screen.getByText('connect')).toBeTruthy();
  expect(screen.queryByText(/history/)).toBeNull();
});

it('goes back from a detail first, then closes the layer only', () => {
  render(<BrowserHistoryPopup />);

  mockLayerNavigation.canGoBack.mockReturnValue(true);
  expect(pressBack()).toBe(true);
  expect(mockLayerNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(mockSetState).not.toHaveBeenCalled();

  mockLayerNavigation.canGoBack.mockReturnValue(false);
  expect(pressBack()).toBe(true);
  expect(mockSetState.mock.calls).toEqual([[{ isShowHistory: false }]]);
});

it('hides the browser when a history action opens a page under it', () => {
  render(<BrowserHistoryPopup />);

  // A params or focus update on the page the browser was opened from.
  act(() => mockRootListener?.());
  expect(mockSetState).not.toHaveBeenCalled();

  mockRootRoute = { key: 'swap-1', name: 'Swap' };
  act(() => mockRootListener?.());
  expect(mockSetState).toHaveBeenCalledWith(HIDE_BROWSER);
});

it('asks to come back to the pages the user is leaving', () => {
  render(<BrowserHistoryPopup />);

  mockRootRoute = { key: 'swap-1', name: 'Swap' };
  act(() => mockRootListener?.());
  expect(mockReopenOnReturn.mock.calls).toEqual([
    [
      {
        coveredPageKey: 'stack-root-1',
        pages: { accountKey: MANGO_KEY, state: mockLayerPages },
      },
    ],
  ]);
});

it('does not come back when the layer was closed before the page opened', () => {
  render(<BrowserHistoryPopup />);

  // The sheet is still sliding down.
  mockShown = false;
  mockRootRoute = { key: 'swap-1', name: 'Swap' };
  act(() => mockRootListener?.());
  expect(mockReopenOnReturn).not.toHaveBeenCalled();
});

it('starts on the pages the user left, for the same wallet only', () => {
  mockLeftPages = { accountKey: MANGO_KEY, state: mockLayerPages };
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(mockNavigator).toHaveBeenLastCalledWith(
    expect.objectContaining({ account: mango, initialState: mockLayerPages }),
  );

  connect(papaya);
  rerender(<BrowserHistoryPopup />);
  expect(mockNavigator).toHaveBeenLastCalledWith(
    expect.objectContaining({ account: papaya, initialState: undefined }),
  );
});

it('covers the page at once on return, and still slides away when closed', () => {
  mockLeftPages = { accountKey: MANGO_KEY, state: mockLayerPages };
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(mockSheet.animationConfigs).toEqual({ duration: 0 });

  act(() => mockSheet.finishOpening());
  expect(mockSheet.animationConfigs).toBeUndefined();

  // The browser state forgets the pages as it closes the layer.
  mockShown = false;
  mockLeftPages = undefined;
  rerender(<BrowserHistoryPopup />);
  expect(mockSheet.close.mock.calls).toEqual([[undefined]]);
  expect(mockSheet.animationConfigs).toBeUndefined();
});

it('slides up when it is opened from the page', () => {
  render(<BrowserHistoryPopup />);
  expect(mockSheet.animationConfigs).toBeUndefined();
});

it('goes at once after a back swipe, whose pages have left already', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  act(() => mockSheet.finishOpening());

  act(() => mockLayer.onSwipedBack());
  expect(mockSetState.mock.calls).toEqual([[{ isShowHistory: false }]]);
  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  expect(mockSheet.close.mock.calls).toEqual([[{ duration: 0 }]]);
  act(() => mockSheet.finishClosing());

  // Closed from its header the next time, it slides down again.
  mockSheet.close.mockClear();
  mockShown = true;
  rerender(<BrowserHistoryPopup />);
  act(() => mockSheet.finishOpening());
  act(() => mockLayer.onClose());
  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  expect(mockSheet.close.mock.calls).toEqual([[undefined]]);
});

it('is see-through behind its pages only, for the back swipe', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(mockSheet.backgroundStyle).toBe('page colour');
  act(() => mockLayer.onReady());
  expect(mockSheet.backgroundStyle).toEqual({ backgroundColor: 'transparent' });

  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  act(() => mockSheet.finishClosing());
  expect(mockSheet.backgroundStyle).toBe('page colour');
});

it('keeps its own background on Android, which has no back swipe', () => {
  mockIsIOS = false;
  render(<BrowserHistoryPopup />);
  act(() => mockLayer.onReady());
  expect(mockSheet.backgroundStyle).toBe('page colour');
});

it('leaves the browser to the lock flow when the app locks', () => {
  render(<BrowserHistoryPopup />);

  mockRootRoute = { key: 'unlock-1', name: 'Unlock' };
  act(() => mockRootListener?.());
  expect(mockSetState).not.toHaveBeenCalled();
  expect(mockReopenOnReturn).not.toHaveBeenCalled();
});

it('stops watching the root navigation once closed', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(mockRootListener).toBeDefined();

  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  act(() => mockSheet.finishClosing());
  expect(mockRootListener).toBeUndefined();
  expect(mockSetState).not.toHaveBeenCalled();
});

it('drops the history list and its account and dapp subscriptions once closed', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  expect(screen.getByText('history 0xA')).toBeTruthy();
  expect(mockReadAccounts).toHaveBeenCalled();

  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  act(() => mockSheet.finishClosing());
  mockReadAccounts.mockClear();
  mockReadDapps.mockClear();

  connect(papaya);
  rerender(<BrowserHistoryPopup />);
  expect(screen.queryByText(/history/)).toBeNull();
  expect(mockReadAccounts).not.toHaveBeenCalled();
  expect(mockReadDapps).not.toHaveBeenCalled();
});

it('opens again when asked to while it is still closing', () => {
  const { rerender } = render(<BrowserHistoryPopup />);
  act(() => mockSheet.finishOpening());

  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  mockShown = true;
  rerender(<BrowserHistoryPopup />);
  act(() => mockSheet.finishClosing());

  expect(screen.getByText('history 0xA')).toBeTruthy();
  expect(mockSetState).not.toHaveBeenCalled();
});

it('closes after opening when the close came too early for the sheet', () => {
  const { rerender } = render(<BrowserHistoryPopup />);

  mockShown = false;
  rerender(<BrowserHistoryPopup />);
  mockSheet.close.mockClear();
  act(() => mockSheet.finishOpening());

  expect(mockSheet.close).toHaveBeenCalledTimes(1);
});
