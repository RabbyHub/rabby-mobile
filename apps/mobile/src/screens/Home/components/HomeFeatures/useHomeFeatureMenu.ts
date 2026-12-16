import { useCallback, useEffect, useMemo, useRef, type FC } from 'react';
import { StackActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { SvgProps } from 'react-native-svg';

import RcIconApprovalsCC from '@/assets2024/icons/home/IconApprovalsCC.svg';
import RcIconBridgeCC from '@/assets2024/icons/home/IconBridgeCC.svg';
import RcIconConvertDustCC from '@/assets2024/icons/home/IconDustCC.svg';
import RcIconGasAccountCC from '@/assets2024/icons/home/IconGasAccountCC.svg';
import RcIconHistoryCC from '@/assets2024/icons/home/IconHistoryCC.svg';
import RcIconLending from '@/assets2024/icons/home/IconLending.svg';
import RcIconMemeCoinCC from '@/assets2024/icons/home/IconMemeCoinCC.svg';
import RcIconPerps from '@/assets2024/icons/home/IconPerps.svg';
import RcIconPointsCC from '@/assets2024/icons/home/IconPointsCC.svg';
import RcIconReceiveCC from '@/assets2024/icons/home/IconReceiveCC.svg';
import RcIconSendCC from '@/assets2024/icons/home/IconSendCC.svg';
import RcIconSettingCC from '@/assets2024/icons/home/IconSettingCC.svg';
import RcIconStocks from '@/assets2024/icons/home/IconStocks.svg';
import RcIconSupportCC from '@/assets2024/icons/home/IconSupportCC.svg';
import RcIconSwapCC from '@/assets2024/icons/home/IconSwapCC.svg';
import RcIconWatchlistCC from '@/assets2024/icons/home/IconWatchlistCC.svg';
import { openFeedbackChat } from '@/components/Screenshot/openFeedbackChat';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { RootNames } from '@/constant/layout';
import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  beginFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';
import { apisHomeTabIndex, useRabbyAppNavigation } from '@/hooks/navigation';
import { navigateToPerpsHome } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { useTheme2024 } from '@/hooks/theme';
import { preloadTransactionHotNavigator } from '@/perfs/preloads';
import { isTabsSwiping } from '@/screens/Address/components/MultiAssets/hooks';
import { clearLendingActionPopupState } from '@/screens/Lending/utils/actionPopup';
import { getHomeEffectiveAddressSnapshot } from '@/store/homeActiveAddress';
import type { Account } from '@/types/account';
import { FILTER_ACCOUNT_TYPES } from '../../hooks/approvals';
import { useDismissConvertDustBanner } from '../../hooks/useConvertDustBanner';
import { trackHomeFeatureClick } from '../../utils/homeEntryAnalytics';
import type { HomeFeaturePlace } from '../../utils/homeFeatureLayout';
import { openHomeHistory } from '../../utils/openHomeHistory';

export type HomeFeatureItem = {
  key: MultiHomeFeatTitle;
  title: string;
  icon: FC<SvgProps>;
};

/** Title and icon of every feature card, keyed by feature. */
export function useHomeFeatureItems() {
  const { t } = useTranslation();

  return useMemo(() => {
    const items: HomeFeatureItem[] = [
      {
        key: MultiHomeFeatTitle.Swap,
        title: t('page.home.services.swap'),
        icon: RcIconSwapCC,
      },
      {
        key: MultiHomeFeatTitle.Bridge,
        title: t('page.home.services.bridge'),
        icon: RcIconBridgeCC,
      },
      {
        key: MultiHomeFeatTitle.Send,
        title: t('page.home.services.send'),
        icon: RcIconSendCC,
      },
      {
        key: MultiHomeFeatTitle.Receive,
        title: t('page.home.services.receive'),
        icon: RcIconReceiveCC,
      },
      {
        key: MultiHomeFeatTitle.Perps,
        title: t('page.home.services.perps'),
        icon: RcIconPerps,
      },
      {
        key: MultiHomeFeatTitle.MemeCoin,
        title: t('page.home.services.meme'),
        icon: RcIconMemeCoinCC,
      },
      {
        key: MultiHomeFeatTitle.Stocks,
        title: t('page.stocks.title'),
        icon: RcIconStocks,
      },
      {
        key: MultiHomeFeatTitle.GasAccount,
        title: t('page.home.services.gasDeposit'),
        icon: RcIconGasAccountCC,
      },
      {
        key: MultiHomeFeatTitle.History,
        title: t('page.home.services.history'),
        icon: RcIconHistoryCC,
      },
      {
        key: MultiHomeFeatTitle.Watchlist,
        title: t('page.market.tabs.watchlist'),
        icon: RcIconWatchlistCC,
      },
      {
        key: MultiHomeFeatTitle.Approvals,
        title: t('page.home.services.approvals'),
        icon: RcIconApprovalsCC,
      },
      {
        key: MultiHomeFeatTitle.Points,
        title: t('page.rabbyPoints.title'),
        icon: RcIconPointsCC,
      },
      {
        key: MultiHomeFeatTitle.ConvertDust,
        title: t('page.home.services.convertDust'),
        icon: RcIconConvertDustCC,
      },
      {
        key: MultiHomeFeatTitle.Lending,
        title: t('page.home.services.lending'),
        icon: RcIconLending,
      },
      {
        key: MultiHomeFeatTitle.Settings,
        title: t('page.home.services.settings'),
        icon: RcIconSettingCC,
      },
      {
        key: MultiHomeFeatTitle.Support,
        title: t('page.home.services.support'),
        icon: RcIconSupportCC,
      },
    ];

    return new Map(items.map(item => [item.key, item]));
  }, [t]);
}

/**
 * Opens the feature behind a card. Shared by both floors of the Home; `place`
 * is the floor the card was tapped on.
 */
export function useHomeFeaturePress(place: HomeFeaturePlace) {
  const navigation = useRabbyAppNavigation();
  const { isLight } = useTheme2024();
  const dismissConvertDustBanner = useDismissConvertDustBanner();
  const receiveSelectingRef = useRef(false);
  const receiveSelectingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const approvalsSelectingRef = useRef(false);
  const approvalsSelectingTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const historyNavigatingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (receiveSelectingTimerRef.current) {
        clearTimeout(receiveSelectingTimerRef.current);
        receiveSelectingTimerRef.current = null;
      }
      if (approvalsSelectingTimerRef.current) {
        clearTimeout(approvalsSelectingTimerRef.current);
        approvalsSelectingTimerRef.current = null;
      }
    };
  }, []);

  const handlePressWatchlist = useCallback(() => {
    navigation.navigateDeprecated(RootNames.StackHomeNonTab, {
      screen: RootNames.Watchlist,
      params: {},
    });
  }, [navigation]);

  const navigateToReceive = useCallback(
    async (account: Account) => {
      if (receiveSelectingRef.current) {
        return;
      }

      receiveSelectingRef.current = true;

      try {
        await preloadTransactionHotNavigator();
      } catch (error) {
        console.error('preloadTransactionHotNavigator::receive::error', error);
      }

      navigation.dispatch(
        StackActions.push(RootNames.StackTransaction, {
          screen: RootNames.Receive,
          params: {
            account,
          },
        }),
      );

      receiveSelectingTimerRef.current = setTimeout(() => {
        receiveSelectingRef.current = false;
        receiveSelectingTimerRef.current = null;
      }, 1000);
    },
    [navigation],
  );

  const handlePressReceive = useCallback(() => {
    const effectiveHome = getHomeEffectiveAddressSnapshot();
    if (!effectiveHome.isUsingAllMode && effectiveHome.singleAccount) {
      navigateToReceive(effectiveHome.singleAccount);
      return;
    }

    const modalId = createGlobalBottomSheetModal2024({
      name: MODAL_NAMES.RECEIVE_ADDRESS_LIST,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        rootViewType: 'View',
        linearGradientType: isLight ? 'bg0' : 'bg1',
      },
      onSelectAccount: account => {
        if (!account) {
          return;
        }
        removeGlobalBottomSheetModal2024(modalId);
        navigateToReceive(account);
      },
    });
  }, [isLight, navigateToReceive]);

  const navigateToApprovals = useCallback(
    (account: Account) => {
      if (approvalsSelectingRef.current) {
        return;
      }
      approvalsSelectingRef.current = true;
      navigation.dispatch(
        StackActions.push(RootNames.StackTransaction, {
          screen: RootNames.Approvals,
          params: {
            account,
          },
        }),
      );
      approvalsSelectingTimerRef.current = setTimeout(() => {
        approvalsSelectingRef.current = false;
        approvalsSelectingTimerRef.current = null;
      }, 1000);
    },
    [navigation],
  );

  const handlePressApprovals = useCallback(() => {
    const effectiveHome = getHomeEffectiveAddressSnapshot();
    if (
      !effectiveHome.isUsingAllMode &&
      effectiveHome.singleAccount &&
      !FILTER_ACCOUNT_TYPES.includes(effectiveHome.singleAccount.type)
    ) {
      navigateToApprovals(effectiveHome.singleAccount);
      return;
    }

    const modalId = createGlobalBottomSheetModal2024({
      name: MODAL_NAMES.APPROVALS_ADDRESS_LIST,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        rootViewType: 'View',
        linearGradientType: isLight ? 'bg0' : 'bg1',
      },
      onSelectAccount: account => {
        if (!account) {
          return;
        }
        removeGlobalBottomSheetModal2024(modalId);
        navigateToApprovals(account);
      },
    });
  }, [isLight, navigateToApprovals]);

  const handlePressHistory = useCallback(() => {
    if (historyNavigatingRef.current) {
      return;
    }
    historyNavigatingRef.current = true;
    Promise.resolve(openHomeHistory(navigation)).finally(() => {
      historyNavigatingRef.current = false;
    });
  }, [navigation]);

  return useCallback(
    (key: MultiHomeFeatTitle) => {
      if (!apisHomeTabIndex.isHomeAtFirstTab()) {
        return;
      }
      if (isTabsSwiping.value) {
        return;
      }
      trackHomeFeatureClick(key, place);
      switch (key) {
        case MultiHomeFeatTitle.Send:
          {
            const cycleId = beginFeatureActivation(
              'send',
              'multi_home_send_press',
            );
            markFeatureActivation('send', 'context-ready', {
              cycleId,
              reason: 'multi_home_context_not_required',
            });
            markFeatureActivation('send', 'navigation-dispatched', {
              cycleId,
              reason: 'multi_home_navigation_push',
            });
          }
          navigation.dispatch(
            StackActions.push(RootNames.StackTransaction, {
              screen: RootNames.Send,
              params: {},
            }),
          );
          break;
        case MultiHomeFeatTitle.Receive:
          handlePressReceive();
          break;
        case MultiHomeFeatTitle.Swap:
          {
            const cycleId = beginFeatureActivation(
              'swap',
              'multi_home_swap_press',
            );
            markFeatureActivation('swap', 'navigation-dispatched', {
              cycleId,
              reason: 'multi_home_navigation_push',
            });
          }
          navigation.dispatch(
            StackActions.push(RootNames.StackTransaction, {
              screen: RootNames.MultiSwapBridge,
              params: {
                activeTab: 'swap',
              },
            }),
          );

          break;
        case MultiHomeFeatTitle.Bridge:
          {
            const cycleId = beginFeatureActivation(
              'bridge',
              'multi_home_bridge_press',
            );
            markFeatureActivation('bridge', 'navigation-dispatched', {
              cycleId,
              reason: 'multi_home_navigation_push',
            });
          }
          navigation.dispatch(
            StackActions.push(RootNames.StackTransaction, {
              screen: RootNames.MultiSwapBridge,
              params: {
                activeTab: 'bridge',
              },
            }),
          );
          break;
        case MultiHomeFeatTitle.History:
          handlePressHistory();
          break;
        case MultiHomeFeatTitle.Approvals:
          handlePressApprovals();
          break;
        case MultiHomeFeatTitle.GasAccount:
          navigation.dispatch(
            StackActions.push(RootNames.StackTransaction, {
              screen: RootNames.GasAccount,
              params: {},
            }),
          );
          break;
        case MultiHomeFeatTitle.Watchlist: {
          handlePressWatchlist();
          break;
        }
        case MultiHomeFeatTitle.Ecosystem:
          break;
        case MultiHomeFeatTitle.Perps:
          navigateToPerpsHome({
            navigation,
            source: 'home-main',
          });
          break;
        case MultiHomeFeatTitle.Lending:
          clearLendingActionPopupState();
          navigation.push(RootNames.StackTransaction, {
            screen: RootNames.Lending,
            params: {},
          });
          break;
        case MultiHomeFeatTitle.Points:
          navigation.push(RootNames.StackAddress, {
            screen: RootNames.Points,
            params: {},
          });
          break;
        case MultiHomeFeatTitle.ConvertDust:
          dismissConvertDustBanner();
          navigation.push(RootNames.StackTransaction, {
            screen: RootNames.ConvertDust,
            params: {},
          });
          break;
        case MultiHomeFeatTitle.MemeCoin:
          navigation.push(RootNames.StackTransaction, {
            screen: RootNames.MemeCoin,
          });
          break;
        case MultiHomeFeatTitle.Stocks:
          import('@/screens/Stocks/stockListResource')
            .then(({ prefetchStockList }) => prefetchStockList())
            .catch(() => undefined);
          navigation.push(RootNames.StackHomeNonTab, {
            screen: RootNames.Stocks,
          });
          break;
        case MultiHomeFeatTitle.Settings:
          navigation.navigateDeprecated(RootNames.StackSettings, {
            screen: RootNames.Settings,
            params: {},
          });
          break;
        case MultiHomeFeatTitle.Support:
          openFeedbackChat();
          break;
        default:
          break;
      }
    },
    [
      dismissConvertDustBanner,
      handlePressApprovals,
      handlePressHistory,
      handlePressWatchlist,
      handlePressReceive,
      navigation,
      place,
    ],
  );
}
