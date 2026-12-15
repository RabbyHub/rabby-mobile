import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import { RoundedFontStyles } from '@/core/utils/fonts';
import 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import RcNextSearchCC from '@/assets/icons/common/next-search-cc.svg';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { makeHeadersPresets, RootNames } from '@/constant/layout';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import {
  entryFreezeScreenLayout,
  entryFreezeScreenListeners,
} from '@/utils/entryFreezeGate';
import { HomeNonTabNavigatorParamsList } from '@/navigation-type';
import {
  useRabbyAppNavigation,
  useStackScreenConfig,
} from '@/hooks/navigation';
import {
  StocksScreen,
  SearchScreen,
  WatchlistScreen,
} from '@/perfs/loadables/homeNonTabNavigatorScreens';
import { useTheme2024 } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';

const HomeNonTabStack =
  createNativeStackNavigator<HomeNonTabNavigatorParamsList>();

function WatchlistSearchButton() {
  const { colors2024 } = useTheme2024();
  const navigation = useRabbyAppNavigation();

  return (
    <CustomTouchableOpacity
      as="RNGHTouchableOpacity"
      hitSlop={10}
      style={styles.searchButton}
      onPress={() => {
        // Push a separate stack so Watchlist and its native header slide together.
        navigation.push(RootNames.StackHomeNonTab, {
          screen: RootNames.Search,
          params: {},
        });
      }}>
      <RcNextSearchCC
        width={20}
        height={20}
        color={colors2024['neutral-title-1']}
      />
    </CustomTouchableOpacity>
  );
}

const renderWatchlistHeaderRight = () => <WatchlistSearchButton />;

export default function HomeNonTabNavigator() {
  const { colors, colors2024 } = useTheme2024();
  const headerPresets = makeHeadersPresets({ colors, colors2024 });
  const { t } = useTranslation();
  const { mergeScreenOptions } = useStackScreenConfig();
  return (
    <HomeNonTabStack.Navigator
      screenListeners={entryFreezeScreenListeners}
      screenLayout={entryFreezeScreenLayout}
      screenOptions={mergeScreenOptions({
        gestureEnabled: false,
        headerTitleAlign: 'center',
        ...headerPresets.withBgCard2,
        headerShadowVisible: false,
        headerShown: true,
      })}
      initialRouteName={RootNames.Search}>
      <HomeNonTabStack.Screen
        name={RootNames.Search}
        component={withScreenPropsInjection(SearchScreen)}
        options={{
          title: 'Search',
          headerTitleStyle: {
            fontWeight: '500',
          },
          headerTitle: 'Search',
          headerTransparent: true,
          headerShown: false,
          animation: 'none',
          gestureEnabled: true,
        }}
      />
      <HomeNonTabStack.Screen
        name={RootNames.Stocks}
        component={withScreenPropsInjection(StocksScreen)}
        options={{ headerShown: false, gestureEnabled: true }}
      />
      <HomeNonTabStack.Screen
        name={RootNames.Watchlist}
        component={withScreenPropsInjection(WatchlistScreen)}
        options={mergeScreenOptions({
          title: t('page.market.tabs.watchlist'),
          ...headerPresets.withBgCard1_2024,
          headerRight: renderWatchlistHeaderRight,
          headerTitleStyle: {
            fontSize: 20,
            ...RoundedFontStyles.heavy,
            color: colors['neutral-title-1'],
          },
        })}
      />
    </HomeNonTabStack.Navigator>
  );
}

const styles = StyleSheet.create({
  searchButton: {
    paddingRight: 4,
    paddingVertical: 4,
  },
});
