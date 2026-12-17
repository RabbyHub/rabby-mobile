import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { DappFavoriteList } from './DappFavoriteList';
import { DappList } from './DappList';
import { HomeMoreFeatures } from './HomeMoreFeatures';
import { HomeDappDrawerContent } from './HomeDappDrawerContent';

const mockLastPage: { page: string | null } = { page: null };
const mockSetLastPage = jest.fn((page: string) => {
  mockLastPage.page = page;
});
let mockIsFeatureEditing = false;
const mockCancelEditing = jest.fn();
const mockStartEditing = jest.fn();

jest.mock('./homeDrawerLastPage', () => ({
  homeDrawerLastPageApi: {
    get: () => mockLastPage.page,
    set: (page: string) => mockSetLastPage(page),
  },
}));

jest.mock('../../hooks/homeFeatureLayout', () => ({
  homeFeatureLayoutApi: {
    cancelEditing: () => mockCancelEditing(),
    startEditing: () => mockStartEditing(),
    isEditing: () => mockIsFeatureEditing,
  },
  useHasMoreHomeFeatures: () => true,
  useIsHomeFeatureEditing: () => mockIsFeatureEditing,
}));

// The Android pager is plain views, so the whole floor renders in a test.
jest.mock('@/core/native/utils', () => ({
  ...jest.requireActual('@/core/native/utils'),
  IS_ANDROID: true,
  IS_IOS: false,
}));

jest.mock('react-native-gesture-handler', () => ({
  Gesture: jest.requireActual('react-native-gesture-handler').Gesture,
  GestureDetector: ({ children }: { children?: React.ReactNode }) => children,
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: (opts?: { getStyle?: { getStyles?: Function } }) => {
    const colors2024 = new Proxy(
      {},
      { get: (_target, key) => (key === 'toJSON' ? undefined : '#000000') },
    );
    const getStyles = opts?.getStyle?.getStyles;
    return {
      colors2024,
      isLight: true,
      styles: getStyles
        ? getStyles({
            classicalColors: colors2024,
            colors: colors2024,
            colors2024,
            isLight: true,
            language: 'en',
            safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
            windowHeight: 800,
            windowWidth: 375,
          })
        : {},
    };
  },
}));

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

jest.mock('@/hooks/navigation', () => ({
  useIsHomeAssetTab: () => false,
}));

jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => undefined },
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/assets2024/icons/home/favorite-chip-cc.svg', () => () => null);

jest.mock('@/hooks/browser/useBrowserBookmark', () => ({
  useBrowserBookmark: () => ({
    bookmarkList: [],
    bookmarkStore: { hydrated: true },
    removeBookmark: jest.fn(),
  }),
}));

jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowser: () => ({ openTab: jest.fn() }),
}));

jest.mock('@/core/serviceApi/dapp', () => ({
  addDappSync: jest.fn(),
  ensureDappServiceReady: jest.fn(),
  getDappSnapshot: jest.fn(),
  updateDappSync: jest.fn(),
}));

jest.mock('@/utils/common', () => ({
  triggerImpact: jest.fn(),
}));

jest.mock('../../utils/homeEntryAnalytics', () => ({
  trackHomeControlClick: jest.fn(),
}));

// Each page reports whether it is the one on screen.
jest.mock('./HomeMoreFeatures', () => {
  const { Text } = require('react-native');
  return {
    HomeMoreFeatures: ({ isActive }: { isActive: boolean }) => (
      <Text>{`page:more:${isActive ? 'on' : 'off'}`}</Text>
    ),
  };
});

jest.mock('./DappFavoriteList', () => {
  const { Text } = require('react-native');
  return {
    DappFavoriteList: ({ isActive }: { isActive: boolean }) => (
      <Text>{`page:favorite:${isActive ? 'on' : 'off'}`}</Text>
    ),
  };
});

jest.mock('./DappList', () => {
  const { Text } = require('react-native');
  return {
    DappList: ({
      category,
      isActive,
    }: {
      category: string;
      isActive: boolean;
    }) => <Text>{`page:${category}:${isActive ? 'on' : 'off'}`}</Text>,
  };
});

const drawerGesture = Gesture.Pan();
const renderContent = () =>
  render(
    <HomeDappDrawerContent
      drawerGesture={drawerGesture}
      drawerScrollOffsetY={{ value: 0 } as any}
      scrollableStatus={{ value: 0 } as any}
    />,
  );

// Pages after the first mount a frame later, and a tab press settles once
// the pager's slide has run.
const settle = () =>
  act(async () => {
    jest.runOnlyPendingTimers();
  });

describe('HomeDappDrawerContent', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockLastPage.page = null;
    mockSetLastPage.mockClear();
    mockCancelEditing.mockClear();
    mockIsFeatureEditing = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows "More Features" and every category in one strip', async () => {
    const view = renderContent();
    await settle();

    const names = [
      'more',
      'favorite',
      'all',
      'DeFi',
      'RWA',
      'Perps',
      'Predict',
      'DEX',
      'NFT',
    ];
    names.forEach(name => {
      expect(view.getByTestId(`home-drawer-tab-${name}`)).toBeTruthy();
    });
    // Each label is drawn twice, bold and regular, cross-faded by the pager.
    expect(view.getAllByText('page.home.moreFeatures.title')).toHaveLength(2);
  });

  it('gives each list a separate gesture linked to the drawer and Android pager', async () => {
    const view = renderContent();
    const more =
      view.UNSAFE_getByType(HomeMoreFeatures).props.drawerScrollableGesture;
    const getPager = () =>
      view
        .UNSAFE_getAllByType(GestureDetector)
        .find(node => node.props.gesture.config.manualActivation)!.props
        .gesture;
    expect(getPager().config.simultaneousWith).toEqual([more]);
    await settle();

    const gestures = [
      view.UNSAFE_getByType(HomeMoreFeatures),
      view.UNSAFE_getByType(DappFavoriteList),
      ...view.UNSAFE_getAllByType(DappList),
    ].map(page => page.props.drawerScrollableGesture);
    expect(gestures[0]).toBe(more);
    expect(new Set(gestures).size).toBe(gestures.length);
    const pager = getPager();
    for (const gesture of gestures) {
      expect(gesture.config.simultaneousWith).toContain(drawerGesture);
      expect(pager.config.simultaneousWith).toContain(gesture);
    }
  });

  it('opens on "More Features" the first time', async () => {
    const view = renderContent();
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
  });

  it('opens on the page the user was last on', async () => {
    mockLastPage.page = 'DeFi';
    const view = renderContent();
    await settle();

    expect(view.getByText('page:DeFi:on')).toBeTruthy();
    expect(view.getByText('page:more:off')).toBeTruthy();
  });

  it('falls back to "More Features" for a page that no longer exists', async () => {
    mockLastPage.page = 'Gaming';
    const view = renderContent();
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
  });

  it('goes to the tab pressed and remembers it', async () => {
    const view = renderContent();
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-favorite'));
    await settle();

    expect(view.getByText('page:favorite:on')).toBeTruthy();
    expect(mockSetLastPage).toHaveBeenLastCalledWith('favorite');
  });

  it('stays on "More Features" while its cards are edited', async () => {
    mockIsFeatureEditing = true;
    const view = renderContent();
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-DeFi'));
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
    expect(mockSetLastPage).not.toHaveBeenCalled();
    expect(mockCancelEditing).not.toHaveBeenCalled();
  });

  it('offers Edit on "More Features" and none on a category', async () => {
    mockLastPage.page = 'all';
    const view = renderContent();
    await settle();

    expect(view.queryByTestId('home-drawer-tab-action')).toBeNull();

    fireEvent.press(view.getByTestId('home-drawer-tab-more'));
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-action'));
    expect(mockStartEditing).toHaveBeenCalledTimes(1);
  });
});
