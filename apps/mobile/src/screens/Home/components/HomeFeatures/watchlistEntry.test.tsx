import React from 'react';
import {
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import WatchlistIcon from '@/assets2024/icons/home/IconWatchlistCC.svg';
import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  getEmptyHomeFeatureChoices,
  getHomeFeatureLayout,
  moveHomeFeature,
} from '../../utils/homeFeatureLayout';
import { HomeFeatureCard } from './HomeFeatureCard';
import { useHomeFeatureItems, useHomeFeaturePress } from './useHomeFeatureMenu';

const mockNavigate = jest.fn();
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: { isHomeAtFirstTab: () => true },
  useRabbyAppNavigation: () => ({ navigateDeprecated: mockNavigate }),
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  isTabsSwiping: { value: false },
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ isLight: true, colors2024: {}, styles: {} }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/lang', () => ({
  useAppLanguage: () => ({ currentLanguage: 'en' }),
}));
jest.mock('@/utils/styles', () => ({ createGetStyles2024: jest.fn() }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/Perf/FastTouchable', () => ({
  FastTouchable: require('react-native').Pressable,
}));
jest.mock('./HomeFeatureLongPressArea', () => ({
  useHomeFeatureLongPressArea: () => null,
}));
jest.mock('@/assets2024/icons/home/IconWatchlistCC.svg', () => () => null);
jest.mock('./HomeFeatureBadge', () => ({ HomeFeatureBadge: () => null }));
jest.mock('../../hooks/useHomeFeatureNewTag', () => ({
  useHomeFeatureNewTag: () => ({
    shouldShowNewTag: false,
    markVisited: jest.fn(),
  }),
}));
jest.mock('../../hooks/useConvertDustBanner', () => ({
  useDismissConvertDustBanner: () => jest.fn(),
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: false, IS_IOS: true }));
jest.mock('@/core/utils/fonts', () => ({ RoundedFontStyles: {} }));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({}));
jest.mock('@/components2024/Toast', () => ({}));
jest.mock('@/core/utils/featureActivationDiagnostics', () => ({}));
jest.mock('@/hooks/account', () => ({}));
jest.mock('@/hooks/accountsSwitcher', () => ({}));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({}));
jest.mock('@/perfs/preloads', () => ({}));
jest.mock('@/screens/Lending/utils/actionPopup', () => ({}));
jest.mock('@/utils/navigation', () => ({}));

it.each(['home', 'more'] as const)(
  'opens Watchlist from the %s floor',
  place => {
    mockNavigate.mockClear();
    // Wherever the card starts, put it on the floor under test.
    const choices = moveHomeFeature(
      getEmptyHomeFeatureChoices(),
      MultiHomeFeatTitle.Watchlist,
      place,
    );
    const { result } = renderHook(() => ({
      items: useHomeFeatureItems(),
      onPress: useHomeFeaturePress(),
    }));
    const item = getHomeFeatureLayout(choices)
      [place].map(key => result.current.items.get(key))
      .find(feature => feature?.key === 'Watchlist');
    if (!item) {
      throw new Error(`Missing Watchlist card on ${place}`);
    }
    expect(item.icon).toBe(WatchlistIcon);

    render(
      <HomeFeatureCard
        item={item}
        editing={false}
        moveDirection={place === 'home' ? 'down' : 'up'}
        onPress={result.current.onPress}
        onLongPress={jest.fn()}
        onMove={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByText('page.market.tabs.watchlist'));
    expect(mockNavigate).toHaveBeenCalledWith('StackHomeNonTab', {
      screen: 'Watchlist',
      params: {},
    });
  },
);
