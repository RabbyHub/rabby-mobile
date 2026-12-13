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
import { APPROVAL_EXCLUDED_KEYRING_TYPES } from '@/components/AccountSwitcher/accountSelectHelpers';
import { openFeedbackChat } from '@/components/Screenshot/openFeedbackChat';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import {
  EVENT_NAMES,
  MODAL_NAMES,
  type MODAL_ID,
} from '@/components2024/GlobalBottomSheetModal/types';
import { RootNames } from '@/constant/layout';
import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  beginFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';
import { perfEvents } from '@/core/utils/perf';
import {
  storeApiAccountsSwitcher,
  switchSceneCurrentAccount,
} from '@/hooks/accountsSwitcher';
import {
  getHomeEffectiveAddressSnapshot,
  resolveSingleAddressFeatureEntry,
} from '@/store/homeActiveAddress';
import { apisHomeTabIndex, useRabbyAppNavigation } from '@/hooks/navigation';
import { navigateToPerpsHome } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { useTheme2024 } from '@/hooks/theme';
import { preloadTransactionHotNavigator } from '@/perfs/preloads';
import { isTabsSwiping } from '@/screens/Address/components/MultiAssets/hooks';
import { clearLendingActionPopupState } from '@/screens/Lending/utils/actionPopup';
import type { Account } from '@/types/account';
import { useDismissConvertDustBanner } from '../../hooks/useConvertDustBanner';
import { trackHomeFeatureClick } from '../../utils/homeEntryAnalytics';
import type { HomeFeaturePlace } from '../../utils/homeFeatureLayout';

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
  const walletSelectModalIdRef = useRef<MODAL_ID | null>(null);

  useEffect(() => {
    const clearAllSub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      () => {
        walletSelectModalIdRef.current = null;
      },
    );
    const handleModalDismiss = (dismissedId: MODAL_ID) => {
      if (
        walletSelectModalIdRef.current &&
        walletSelectModalIdRef.current === dismissedId
      ) {
        walletSelectModalIdRef.current = null;
      }
    };
    globalSheetModalEvents.on(EVENT_NAMES.DISMISS, handleModalDismiss);

    return () => {
      clearAllSub.remove();
      globalSheetModalEvents.off(EVENT_NAMES.DISMISS, handleModalDismiss);
      if (walletSelectModalIdRef.current) {
        removeGlobalBottomSheetModal2024(walletSelectModalIdRef.current);
        walletSelectModalIdRef.current = null;
      }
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

      // 同步 Receive 场景当前账户，避免其他读取该场景状态的组件滞后
      switchSceneCurrentAccount('Receive', account).catch(() => undefined);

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

  const openWalletSelectSheet = useCallback(
    (
      name:
        | typeof MODAL_NAMES.RECEIVE_ADDRESS_LIST
        | typeof MODAL_NAMES.APPROVALS_ADDRESS_LIST,
      onPickAccount: (account: Account) => void,
      interaction?: 'entry',
    ) => {
      // 防止连点叠加多个选址弹窗
      if (walletSelectModalIdRef.current) {
        return;
      }
      let createdModalId: MODAL_ID | null = null;
      const clearModalRef = () => {
        if (
          createdModalId &&
          walletSelectModalIdRef.current === createdModalId
        ) {
          walletSelectModalIdRef.current = null;
        }
      };
      createdModalId = createGlobalBottomSheetModal2024({
        name,
        ...(interaction ? { interaction } : {}),
        bottomSheetModalProps: {
          enableContentPanningGesture: true,
          enablePanDownToClose: true,
          rootViewType: 'View',
          linearGradientType: isLight ? 'bg0' : 'bg1',
          onDismiss: clearModalRef,
        },
        onSelectAccount: account => {
          if (!account) {
            return;
          }
          const closingId = createdModalId;
          clearModalRef();
          if (closingId) {
            removeGlobalBottomSheetModal2024(closingId);
          }
          onPickAccount(account);
        },
      });
      walletSelectModalIdRef.current = createdModalId;
    },
    [isLight],
  );

  const handlePressReceive = useCallback(() => {
    // 首页已选单地址（含仅 1 个钱包）时直进 Receive，全地址模式先弹选址弹窗
    const entry = resolveSingleAddressFeatureEntry(
      getHomeEffectiveAddressSnapshot(),
    );
    if (entry.action === 'direct') {
      navigateToReceive(entry.account);
      return;
    }

    openWalletSelectSheet(MODAL_NAMES.RECEIVE_ADDRESS_LIST, navigateToReceive);
  }, [navigateToReceive, openWalletSelectSheet]);

  const navigateToApprovals = useCallback(
    (account: Account) => {
      // 防止快速连点重复压栈 Approvals
      if (approvalsSelectingRef.current) {
        return;
      }
      approvalsSelectingRef.current = true;
      switchSceneCurrentAccount('Approvals', account).catch(() => undefined);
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
    // 首页已选非 Watch/Safe 单地址时直进 Approvals，其余情况先弹选址弹窗
    const entry = resolveSingleAddressFeatureEntry(
      getHomeEffectiveAddressSnapshot(),
      { excludeKeyringTypes: APPROVAL_EXCLUDED_KEYRING_TYPES },
    );
    if (entry.action === 'direct') {
      navigateToApprovals(entry.account);
      return;
    }

    openWalletSelectSheet(
      MODAL_NAMES.APPROVALS_ADDRESS_LIST,
      navigateToApprovals,
      'entry',
    );
  }, [navigateToApprovals, openWalletSelectSheet]);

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
      handlePressWatchlist,
      handlePressReceive,
      navigation,
      place,
    ],
  );
}
