import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { StackActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { computeResponsivePillMaxWidth } from '@/components/AccountSwitcher/accountSelectHelpers';
import type { StackedWalletAvatarAccount } from '@/components/AccountSwitcher/StackedWalletAvatars';
import { RootNames } from '@/constant/layout';
import { hasGlass } from '@/components2024/GlassSurface';
import { useWindowDimensions } from '@/core/dimensions';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import RcIconEyeCC from '@/assets2024/icons/home/eye-cc.svg';
import RcIconEyeCloseCC from '@/assets2024/icons/home/eye-close-cc.svg';
import {
  HOME_TOP_HEADER_SIZES,
  ITEM_LAYOUT_PADDING_HORIZONTAL,
  SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING,
} from '@/constant/home';
import { useMemoizedFn } from 'ahooks';
import { useHideBalance } from '../hooks/useHideBalance';
import { useCurrency } from '@/hooks/useCurrency';
import { formatSmallCurrencyValueParts } from '@/utils/currency';
import LoadingCircle from '@/components2024/RotateLoadingCircle';
import Animated, {
  clamp,
  Extrapolate,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  apisHomeTabIndex,
  useIsHomeAssetTab,
  useRabbyAppNavigation,
} from '@/hooks/navigation';
import { useHomeDrawerOpacityStyle } from '../hooks/useHomeDrawerAnimate';
import { IS_ANDROID } from '@/core/native/utils';
import { Text } from '@/components/Typography';
import { useShallow } from 'zustand/react/shallow';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import RefreshNudgedTickerText from '@/components/Animated/RefreshNudgedTickerText';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  storeApiAccountsSwitcher,
  switchSceneCurrentAccount,
} from '@/hooks/accountsSwitcher';
import accountStore from '@/store/account';
import {
  getHomeEffectiveAddressSnapshot,
  useHomeEffectiveAddress,
} from '@/store/homeActiveAddress';
import {
  isHomeProjectionWaitingForValue,
  useHome24hProjection,
  useHomeBalanceProjection,
  useHomeRefreshProjection,
} from '@/store/homePortfolio';
import { filterMyAccounts } from '@/utils/account';
import { useHomePendingTxCount } from '../hooks/history';
import { HomePendingSpinner } from './HomePending';

const EMPTY_CHANGE_DATA = {
  rawChange: 0,
  changePercent: '',
  isLoss: false,
};

const BALANCE_TICKER_FONT_SIZE = {
  maxFontSize: 18,
  minFontSize: 18,
  threshold: 16,
} satisfies NonNullable<
  React.ComponentProps<typeof RefreshNudgedTickerText>['fontSizeByLength']
>;

const EMPTY_STACKED_ACCOUNTS: readonly StackedWalletAvatarAccount[] = [];
const HEADER_PILL_MAX_WIDTH = 196;
const HEADER_PILL_MIN_WIDTH = 112;
const PENDING_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 6 } as const;

function selectHomeStackedAvatarAccounts(
  state: ReturnType<typeof accountStore.getState>,
): readonly StackedWalletAvatarAccount[] {
  const myAccounts = filterMyAccounts(state.accounts);
  const source = myAccounts.length ? myAccounts : state.accounts;
  if (!source.length) {
    return EMPTY_STACKED_ACCOUNTS;
  }
  return source.slice(0, 3).map(acc => ({
    address: acc.address,
    type: acc.type,
    brandName: acc.brandName,
  }));
}

function areStackedAvatarAccountsEqual(
  prev: readonly StackedWalletAvatarAccount[],
  next: readonly StackedWalletAvatarAccount[],
) {
  if (prev === next) {
    return true;
  }
  if (prev.length !== next.length) {
    return false;
  }
  return prev.every(
    (item, idx) =>
      item.address === next[idx]?.address &&
      item.type === next[idx]?.type &&
      item.brandName === next[idx]?.brandName,
  );
}

/** 首页顶部右侧常驻地址胶囊（独立叶子订阅，隔离余额/24h 刷新与账户切换重绘）。 */
const HomeHeaderAccountPill = React.memo(function HomeHeaderAccountPill({
  isCopy = false,
}: {
  isCopy?: boolean;
}) {
  const navigation = useRabbyAppNavigation();
  const { width: windowWidth } = useWindowDimensions();
  const effectiveHome = useHomeEffectiveAddress();
  const stackedAccounts = useActivityStore(
    accountStore.useStore,
    state =>
      effectiveHome.isUsingAllMode
        ? selectHomeStackedAvatarAccounts(state)
        : EMPTY_STACKED_ACCOUNTS,
    areStackedAvatarAccountsEqual,
    { storeLabel: 'home-header-stacked-avatars' },
  );

  const handlePress = useCallback(() => {
    trackHomeControlClick('wallet_selector');
    navigation.navigateDeprecated(RootNames.StackAddress, {
      screen: RootNames.AddressList,
      params: {},
    });
  }, [navigation]);

  // windowWidth 已为折叠屏可用内容列宽（Duo 外屏 382pt）
  const pillMaxWidth = computeResponsivePillMaxWidth({
    windowWidth,
    horizontalPadding: ITEM_LAYOUT_PADDING_HORIZONTAL + 2,
    ratio: 0.48,
    minWidth: HEADER_PILL_MIN_WIDTH,
    maxWidth: HEADER_PILL_MAX_WIDTH,
  });

  return (
    <AccountHeaderPill
      variant="navigate"
      glass
      isAllAccounts={effectiveHome.isUsingAllMode}
      allAccounts={stackedAccounts}
      account={effectiveHome.singleAccount}
      align="flex-end"
      maxWidth={pillMaxWidth}
      onPress={handlePress}
      testID={isCopy ? undefined : 'home-header-account-pill'}
    />
  );
});

/** 首页 Tab 2–4 顶部右侧 Pending 旋转入口（仅存在 Pending 交易时展示，位于地址胶囊左侧）。 */
const HomeHeaderPendingEntry = React.memo(function HomeHeaderPendingEntry({
  isCopy = false,
  indexDecimal = apisHomeTabIndex.svTabIndexDecimal,
}: {
  isCopy?: boolean;
  indexDecimal?: Animated.SharedValue<number>;
}) {
  const isAssetTab = useIsHomeAssetTab();
  const pendingTxCount = useHomePendingTxCount();
  const navigation = useRabbyAppNavigation();
  const navigatingRef = useRef(false);
  const mountOpacity = useSharedValue(0);

  const shouldShow = isAssetTab && pendingTxCount > 0;
  useEffect(() => {
    if (!shouldShow) {
      mountOpacity.value = 0;
      return;
    }
    mountOpacity.value = withTiming(1, { duration: 180 });
  }, [mountOpacity, shouldShow]);

  const animatedStyle = useAnimatedStyle(() => {
    const tabOpacity = 1 - overviewOpacity(indexDecimal.value);
    return {
      opacity: tabOpacity * mountOpacity.value,
      pointerEvents: tabOpacity > 0.5 ? 'auto' : 'none',
    };
  });

  const handlePress = useCallback(async () => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    try {
      const effectiveHome = getHomeEffectiveAddressSnapshot();
      if (!effectiveHome.isUsingAllMode && effectiveHome.singleAccount) {
        await switchSceneCurrentAccount('History', effectiveHome.singleAccount);
        navigation.dispatch(
          StackActions.push(RootNames.StackTransaction, {
            screen: RootNames.History,
            params: {
              currentAddress: effectiveHome.singleAccount.address.toLowerCase(),
            },
          }),
        );
        return;
      }

      storeApiAccountsSwitcher.toggleUseAllAccountsOnScene(
        'MultiHistory',
        true,
      );
      navigation.dispatch(
        StackActions.push(RootNames.StackTransaction, {
          screen: RootNames.MultiAddressHistory,
          params: {},
        }),
      );
    } finally {
      navigatingRef.current = false;
    }
  }, [navigation]);

  if (!shouldShow) {
    return null;
  }

  return (
    <Animated.View style={animatedStyle}>
      <TouchableOpacity
        testID={isCopy ? undefined : 'home-header-pending-entry'}
        hitSlop={PENDING_HIT_SLOP}
        activeOpacity={0.7}
        onPress={handlePress}>
        <HomePendingSpinner size={18} />
      </TouchableOpacity>
    </Animated.View>
  );
});

const handleSwitchToTokenTab = (index: number) => {
  apisHomeTabIndex.setTabIndex(index);
};

const HeaderNetWorthTicker = React.memo(function HeaderNetWorthTicker({
  value,
  style,
}: {
  value: { value: string };
  style: React.ComponentProps<typeof RefreshNudgedTickerText>['style'];
}) {
  const isAssetTab = useIsHomeAssetTab();

  return (
    <RefreshNudgedTickerText
      value={value}
      active={isAssetTab}
      animateWidth={false}
      maxLength={16}
      lineHeight={22}
      duration={320}
      style={style}
      fontSizeByLength={BALANCE_TICKER_FONT_SIZE}
    />
  );
});

const FORM_BAND = 0.24;

function smoothstep(t: number) {
  'worklet';
  return t * t * (3 - 2 * t);
}

function overviewOpacity(p: number) {
  'worklet';
  const fall = smoothstep(clamp((p - (0.5 - FORM_BAND / 2)) / FORM_BAND, 0, 1));
  return 1 - fall;
}

export function TabsTopHeader({
  isCopy = false,
  indexDecimal = apisHomeTabIndex.svTabIndexDecimal,
}: {
  isCopy?: boolean;
  indexDecimal?: Animated.SharedValue<number>;
}): JSX.Element {
  const { balanceAvailability, totalBalance } = useHomeBalanceProjection(
    useShallow(state => ({
      balanceAvailability: state.availability,
      totalBalance: state.value?.totalBalance || 0,
    })),
  );
  const { changeAvailability, changeData } = useHome24hProjection(
    useShallow(state => ({
      changeAvailability: state.availability,
      changeData: state.value || EMPTY_CHANGE_DATA,
    })),
  );
  const isBalanceOrChangeRefreshing = useHomeRefreshProjection(
    state => state.isBalanceFetchingRemote || state.is24hChangeFetchingRemote,
  );
  const showBalanceLoadingWithoutLocal =
    isHomeProjectionWaitingForValue(balanceAvailability);
  const showChangeLoadingWithoutLocal =
    isHomeProjectionWaitingForValue(changeAvailability);

  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });

  const [hideType, setHideType] = useHideBalance();
  const handleHideTypeChange = useMemoizedFn(() => {
    const nextHideType = hideType === 'HIDE' ? 'SHOW' : 'HIDE';
    setHideType(nextHideType);
    trackHomeControlClick('balance_visibility', {
      balance_visibility_after: nextHideType === 'HIDE' ? 'hidden' : 'visible',
    });
  });
  const { currency } = useCurrency();

  const netWorth = useMemo(() => {
    return formatSmallCurrencyValueParts(totalBalance, {
      currency,
      formatMillion: false,
      decimalOverMillion: 2,
    }).text;
  }, [currency, totalBalance]);
  const netWorthValue = useSharedValue(netWorth);
  useEffect(() => {
    netWorthValue.value = netWorth;
  }, [netWorth, netWorthValue]);
  const changePercent = useMemo(() => {
    if (!changeData.changePercent) {
      return '';
    }
    return `${changeData.isLoss ? '-' : '+'}${changeData.changePercent}`;
  }, [changeData.changePercent, changeData.isLoss]);
  const showHeaderSideLoadingIndicator =
    showBalanceLoadingWithoutLocal || isBalanceOrChangeRefreshing;
  const showNetWorthSideLoadingIndicator =
    showHeaderSideLoadingIndicator &&
    !showBalanceLoadingWithoutLocal &&
    !showChangeLoadingWithoutLocal;

  // iOS 26 液态玻璃下保持 opacity 为 1 和完整高度、向上滑出屏幕，避免二楼跳转返回后毛玻璃丢失。
  const { opacityStyle, pullPercent } = useHomeDrawerOpacityStyle({
    preserveOpacity: hasGlass,
  });
  const { safeHeaderTop } = useSafeSizes();
  const headerOffscreenY = -(
    HOME_TOP_HEADER_SIZES.topHeaderHeight +
    safeHeaderTop +
    16
  );

  const headerStyle = useAnimatedStyle(() => {
    if (hasGlass) {
      return {
        height: HOME_TOP_HEADER_SIZES.topHeaderHeight,
        transform: [
          {
            translateY: interpolate(
              pullPercent.value,
              [0, -16],
              [0, headerOffscreenY],
              Extrapolate.CLAMP,
            ),
          },
        ],
      };
    }
    return {
      height: interpolate(
        pullPercent.value,
        [0, -100],
        [HOME_TOP_HEADER_SIZES.topHeaderHeight, 0],
        Extrapolate.CLAMP,
      ),
    };
  }, [headerOffscreenY]);

  // Left side: total-balance label on the overview, live balance from the first
  // asset page on. Same band as the right-hand forms so both halves of the
  // header turn at the same moment.
  const totalBalanceStyle = useAnimatedStyle(() => {
    const opacity = overviewOpacity(indexDecimal.value);
    return {
      opacity,
      pointerEvents: opacity > 0.5 ? 'auto' : 'none',
    };
  });
  const netWorthStyle = useAnimatedStyle(() => {
    const opacity = 1 - overviewOpacity(indexDecimal.value);
    return {
      opacity,
      pointerEvents: opacity > 0.5 ? 'auto' : 'none',
    };
  });

  const handlePressEmptyHeader = useCallback((event: GestureResponderEvent) => {
    // 仅点击顶栏空白区时切到资产 Tab，避免误拦截地址胶囊点击
    if (event.target !== event.currentTarget) {
      return;
    }
    // 仅在稳定停留在 Tab 0（Overview）时点击顶栏空白区才切到 Token Tab，避免在 DeFi/NFT 或滑动中误跳
    const position = apisHomeTabIndex.svTabIndexDecimal.value;
    if (position > 0.05) {
      return;
    }
    handleSwitchToTokenTab(1);
  }, []);

  return (
    <Animated.View style={[styles.headerBox, opacityStyle, headerStyle]}>
      <View testID="home-header-left-box" style={styles.leftBox}>
        <Animated.View style={[styles.leftContent, totalBalanceStyle]}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.totalBalanceText}>
            {t('page.nextComponent.multiAddressHome.totalBalance')}
          </Text>
          <TouchableOpacity
            style={[styles.eyeButton, IS_ANDROID && styles.eyeButtonAndroid]}
            onPress={handleHideTypeChange}>
            {hideType === 'HIDE' ? (
              <RcIconEyeCloseCC
                color={colors2024['neutral-title-1']}
                width={20}
                height={20}
              />
            ) : (
              <RcIconEyeCC
                color={colors2024['neutral-title-1']}
                width={20}
                height={20}
              />
            )}
          </TouchableOpacity>
          {!SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING &&
          showHeaderSideLoadingIndicator ? (
            <LoadingCircle />
          ) : null}
          <Pressable
            testID="home-header-empty-spacer"
            style={styles.emptySpaceTrigger}
            onPress={handlePressEmptyHeader}
          />
        </Animated.View>
        <Animated.View style={[styles.leftContent, netWorthStyle]}>
          <Pressable
            style={styles.netWorthPressable}
            onPress={() => handleSwitchToTokenTab(0)}>
            {showBalanceLoadingWithoutLocal ? (
              <View style={styles.balanceLoadingBox}>
                <LoadingCircle />
              </View>
            ) : (
              <HeaderNetWorthTicker
                value={netWorthValue}
                style={styles.balanceTextBox}
              />
            )}
            {!showBalanceLoadingWithoutLocal && changePercent ? (
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[
                  styles.changePercentText,
                  {
                    color: changeData.isLoss
                      ? colors2024['red-default']
                      : colors2024['green-default'],
                  },
                ]}>
                {changePercent}
              </Text>
            ) : null}
            {showChangeLoadingWithoutLocal ? (
              <View style={styles.changeLoadingBox}>
                <LoadingCircle />
              </View>
            ) : null}
            {!SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING &&
            showNetWorthSideLoadingIndicator ? (
              <LoadingCircle />
            ) : null}
          </Pressable>
        </Animated.View>
      </View>

      <Pressable
        testID={isCopy ? undefined : 'home-header-right-area'}
        style={styles.rightArea}
        onPress={handlePressEmptyHeader}>
        <HomeHeaderPendingEntry isCopy={isCopy} indexDecimal={indexDecimal} />
        <HomeHeaderAccountPill isCopy={isCopy} />
      </Pressable>
    </Animated.View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  headerBox: {
    // ...makeDebugBorder(),
    // ...makeDevOnlyStyle({
    //   backgroundColor: colors2024['orange-light-1'],
    // }),
    height: HOME_TOP_HEADER_SIZES.topHeaderHeight,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: HOME_TOP_HEADER_SIZES.headerTitlePaddingTop,
    paddingBottom:
      HOME_TOP_HEADER_SIZES.topHeaderHeight -
      HOME_TOP_HEADER_SIZES.headerControlsHeight,
    paddingLeft: ITEM_LAYOUT_PADDING_HORIZONTAL + 4,
    paddingRight: ITEM_LAYOUT_PADDING_HORIZONTAL,
    position: 'relative',
  },
  leftBox: {
    height: '100%',
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  leftContent: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: 4,
  },
  eyeButton: {
    flexShrink: 0,
  },
  eyeButtonAndroid: {
    top: 2,
  },
  emptySpaceTrigger: {
    flex: 1,
    minWidth: 0,
    height: '100%',
  },
  netWorthPressable: {
    height: '100%',
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: 4,
  },
  totalBalanceText: {
    flexShrink: 1,
    minWidth: 0,
    color: colors2024['neutral-title-1'],
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'left',
    fontFamily: 'SF Pro Rounded',
  },
  balanceTextBox: {
    flexShrink: 1,
    minWidth: 0,
    color: colors2024['neutral-title-1'],
    fontWeight: '700',
    fontSize: 18,
    lineHeight: 22,
    textAlign: 'left',
    fontFamily: 'SF Pro Rounded',
  },
  balanceLoadingBox: {
    minWidth: 24,
    minHeight: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  changePercentText: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
  },
  changeLoadingBox: {
    minWidth: 20,
    minHeight: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rightArea: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
    alignSelf: 'stretch',
    marginLeft: 8,
  },
}));
