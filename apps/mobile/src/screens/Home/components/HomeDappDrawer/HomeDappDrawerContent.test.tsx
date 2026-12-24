import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { homeDrawerAnimateMutable } from '../../hooks/useHomeDrawerAnimate';
import { HomeDappDrawerContent } from './HomeDappDrawerContent';

let mockIsFeatureEditing = false;
const mockCancelEditing = jest.fn();
const mockStartEditing = jest.fn();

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

const renderContent = () =>
  render(
    <HomeDappDrawerContent
      drawerGestureRef={{ current: {} } as any}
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

const setExpanded = async (expanded: boolean) => {
  await act(async () => {
    homeDrawerAnimateMutable.isExpanded.value = expanded;
  });
  // One round for the change to reach JS, one for the slide it may start.
  await settle();
  await settle();
};

describe('HomeDappDrawerContent', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    homeDrawerAnimateMutable.isExpanded.value = false;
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

  it('opens on "More Features"', async () => {
    const view = renderContent();
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
  });

  it('goes to the tab pressed', async () => {
    const view = renderContent();
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-favorite'));
    await settle();

    expect(view.getByText('page:favorite:on')).toBeTruthy();
  });

  it('is back on "More Features" once the floor was closed', async () => {
    const view = renderContent();
    await settle();
    await setExpanded(true);

    fireEvent.press(view.getByTestId('home-drawer-tab-DeFi'));
    await settle();
    expect(view.getByText('page:DeFi:on')).toBeTruthy();

    await setExpanded(false);
    expect(view.getByText('page:more:on')).toBeTruthy();
    expect(view.getByText('page:DeFi:off')).toBeTruthy();

    await setExpanded(true);
    expect(view.getByText('page:more:on')).toBeTruthy();
  });

  it('is back on "More Features" when closed while a page slides in', async () => {
    const view = renderContent();
    await settle();
    await setExpanded(true);

    fireEvent.press(view.getByTestId('home-drawer-tab-DeFi'));
    await setExpanded(false);
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
    expect(view.getByText('page:DeFi:off')).toBeTruthy();
  });

  it('opens on "More Features" again after a remount', async () => {
    const first = renderContent();
    await settle();
    fireEvent.press(first.getByTestId('home-drawer-tab-DeFi'));
    await settle();
    first.unmount();

    const view = renderContent();
    await settle();
    expect(view.getByText('page:more:on')).toBeTruthy();
  });

  it('stays on "More Features" while its cards are edited', async () => {
    mockIsFeatureEditing = true;
    const view = renderContent();
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-DeFi'));
    await settle();

    expect(view.getByText('page:more:on')).toBeTruthy();
    expect(mockCancelEditing).not.toHaveBeenCalled();
  });

  it('offers Edit on "More Features" and none on a category', async () => {
    const view = renderContent();
    await settle();
    fireEvent.press(view.getByTestId('home-drawer-tab-all'));
    await settle();

    expect(view.queryByTestId('home-drawer-tab-action')).toBeNull();

    fireEvent.press(view.getByTestId('home-drawer-tab-more'));
    await settle();

    fireEvent.press(view.getByTestId('home-drawer-tab-action'));
    expect(mockStartEditing).toHaveBeenCalledTimes(1);
  });
});
