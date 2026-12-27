import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppState,
  type AppStateStatus,
  RefreshControl,
  ScrollView,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components2024/Button';
import { PerpsAccountCard } from './components/PerpsAccountCard';
import {
  usePerpsPositionAndOpenOrders,
  usePerpsStateActions,
} from '@/hooks/perps/usePerpsState';
import { usePerpsPopupState } from './hooks/usePerpsPopupState';
import { useMemoizedFn, useRequest } from 'ahooks';
import type { Account } from '@/core/startupServices/preference';
import { PerpsMarketHomeList } from './components/PerpsMarketSection/PerpsMarketHomeList';
import { PerpsPositionSection } from './components/PerpsPositionSection';
import { PerpsLimitOrdersSection } from './components/PerpsLimitOrdersSection';
import { PerpsPopupGroup } from './components/PerpsPopupGroup';
import {
  PERPS_REGION_ALERT_HEADER_SPACING,
  PerpsRegionAlert,
} from './components/PerpsRegionAlert';
import { PerpsSimpleHeader } from './components/PerpsHeaderTitle';
import {
  BOTTOM_BUTTON_DOUBLE_HEIGHT,
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_TOP_OFFSET,
  RootNames,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { naviPush } from '@/utils/navigation';
import { PerpsSkeletonLoader } from './components/PerpsSkeletonLoader';
import { usePerpsPosition } from '../PerpsMarketDetail/hooks/usePerpsPosition';
import { checkPerpsReference } from '@/utils/perps';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { traceStartupDiagnostic } from '@/core/utils/startupDiagnostics';
import { usePerpsFundingHistoryJournal } from '@/hooks/perps/funding/usePerpsFundingHistoryJournal';
import { usePerpsRuntimeStatus } from '@/hooks/perps/runtime/usePerpsRuntimeStatus';
import { PerpsProKeyboardAccessory } from '@/screens/PerpsPro/components/common/PerpsProKeyboardAccessory';
import { SCROLL_TO_TOP_POLICY } from '@/constant/scrollToTopPolicy';
import { PerpsAnnouncement } from '../PerpsShared/components/PerpsAnnouncementBanner';
import { ScreenStoreActivityProvider } from '@/hooks/storeActivity/ScreenStoreActivityProvider';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useShallow } from 'zustand/react/shallow';

/** Side inset of the page content: the cards, and the banners above them. */
const CONTENT_HORIZONTAL_PADDING = 12;

export type PerpsSimpleScreenProps = {
  isModeSwitching: boolean;
  onPressInPro?: () => void;
  onPressOutPro?: () => void;
  onRegionAlertLayout?: (event: LayoutChangeEvent) => void;
  onSwitchToPro: () => void;
};

const PerpsSimpleFundingHistoryCoordinator = React.memo(
  function PerpsSimpleFundingHistoryCoordinator() {
    // Settles the pending deposit/withdraw pill on the account card: marks
    // items failed once their source tx fails, and polls the ledger until they
    // clear. Gated exactly like Pro (usePerpsProScene's `fundingHistoryEnabled`)
    // — the ledger poll has no AppState guard of its own, so without this it
    // would keep firing in the background and while the screen is covered.
    const isFocused = useIsFocused();
    const runtime = usePerpsRuntimeStatus();
    const [appState, setAppState] = useState<AppStateStatus>(
      AppState.currentState,
    );

    useEffect(() => {
      const subscription = AppState.addEventListener('change', setAppState);
      return () => subscription.remove();
    }, []);

    usePerpsFundingHistoryJournal({
      enabled: runtime.status === 'ready' && isFocused && appState === 'active',
    });

    return null;
  },
);

const PerpsSimplePositionsAndOrdersSection = React.memo(
  function PerpsSimplePositionsAndOrdersSection({
    handleShowRiskPopup,
    handleCloseRiskPopup,
    handleActionApproveStatus,
    onCloseAllPositions,
  }: {
    handleShowRiskPopup: (coin: string) => void;
    handleCloseRiskPopup: () => void;
    handleActionApproveStatus: () => Promise<void>;
    onCloseAllPositions: () => Promise<void>;
  }) {
    const positionAndOpenOrders = usePerpsPositionAndOpenOrders();

    return (
      <>
        <PerpsPositionSection
          handleShowRiskPopup={handleShowRiskPopup}
          handleCloseRiskPopup={handleCloseRiskPopup}
          positionAndOpenOrders={positionAndOpenOrders}
          handleActionApproveStatus={handleActionApproveStatus}
          onCloseAllPositions={onCloseAllPositions}
        />
        <PerpsLimitOrdersSection
          isHome={true}
          positionAndOpenOrders={positionAndOpenOrders}
          handleActionApproveStatus={handleActionApproveStatus}
        />
      </>
    );
  },
);

const PerpsSimpleScreenContent: React.FC<PerpsSimpleScreenProps> = ({
  isModeSwitching,
  onPressInPro,
  onPressOutPro,
  onRegionAlertLayout,
  onSwitchToPro,
}) => {
  const tracedReadyRef = useRef(false);

  const { styles, isLight } = useTheme2024({ getStyle: getStyles });
  const { bottom } = useSafeAreaInsets();

  const {
    currentPerpsAccount,
    logout,
    login,
    handleWithdraw,
    handleDeleteAgent,
    refreshData,
    handleActionApproveStatus,
    handleSafeSetReference,
  } = usePerpsStateActions();

  const { isInitialized, isLogin, hasPermission } = useActivityStore(
    perpsStore,
    useShallow(s => ({
      isInitialized: s.isInitialized,
      isLogin: s.isLogin,
      hasPermission: s.hasPermission,
    })),
    Object.is,
    { storeLabel: 'perps-simple-screen' },
  );

  useEffect(() => {
    traceStartupDiagnostic('perps', 'screen_mounted');
  }, []);

  useEffect(() => {
    if (!isInitialized || tracedReadyRef.current) {
      return;
    }
    tracedReadyRef.current = true;
    const state = perpsStore.getState();
    traceStartupDiagnostic('perps', 'screen_data_ready', {
      marketCount: state.marketData.length,
      userDataReady: state.isUserDataReady,
      marketTickerReady: state.isMarketTickerReady,
    });
  }, [isInitialized]);

  const { handleCloseAllPositions, handleStableCoinOrder } = usePerpsPosition();

  const [, setPopupState] = usePerpsPopupState();

  const scrollViewRef = useRef<ScrollView>(null);
  // Keep the scroll listener disabled until the back-to-top button returns.
  // const [showBackToTop, setShowBackToTop] = useState(false);
  const [selectedCoin, setSelectedCoin] = useState<string | null>(null);

  const handleLogin = useMemoizedFn(async (v: Account) => {
    const success = await login(v);
    if (!success) {
      return;
    }
    setPopupState(prev => ({
      ...prev,
      isShowLoginPopup: false,
    }));
  });

  const handleLogout = useMemoizedFn(() => {
    try {
      logout(currentPerpsAccount?.address || '');
      setPopupState(prev => ({
        ...prev,
        isShowLogoutPopup: false,
      }));
    } catch (e) {
      console.error(e);
    }
  });

  const onRefresh = useMemoizedFn(() => {
    refreshData();
  });

  // const handleScroll = useMemoizedFn((event: any) => {
  //   const scrollY = event.nativeEvent.contentOffset.y;
  //   const shouldShow = scrollY > 200;
  //   if (shouldShow !== showBackToTop) {
  //     setShowBackToTop(shouldShow);
  //   }
  // });

  const scrollToTop = useMemoizedFn(() => {
    // setShowBackToTop(false);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  });

  const handleHomeItemPress = useMemoizedFn((market: string) => {
    scrollToTop();
    naviPush(RootNames.StackTransaction, {
      screen: RootNames.PerpsMarketDetail,
      params: {
        market,
        fromSource: 'searchPerps',
        showOpenPosition: true,
      },
    });
  });

  const handleShowRiskPopup = useMemoizedFn((coin: string) => {
    setSelectedCoin(coin);
  });

  const handleCloseRiskPopup = useMemoizedFn(() => {
    setSelectedCoin(null);
  });

  const { data: isShowInvite, mutate: setIsShowInvite } = useRequest(
    async () => {
      return checkPerpsReference({
        account: currentPerpsAccount,
        scene: 'invite',
      });
    },
    {
      refreshDeps: [currentPerpsAccount],
      ready: !!currentPerpsAccount?.address,
      onSuccess: shouldShow => {
        if (shouldShow) {
          void perpsServiceApi
            .setInviteConfig(currentPerpsAccount?.address || '', {
              lastInvitedAt: Date.now(),
            })
            .catch(error => {
              console.error('[Perps] persist invite state failed', error);
            });
        }
      },
    },
  );

  const onCloseAllPositions = useMemoizedFn(async () => {
    const clearinghouseState = perpsStore.getState().currentClearinghouseState;
    if (!clearinghouseState) {
      return;
    }
    await handleCloseAllPositions(clearinghouseState);
  });

  const regionAlert = !hasPermission ? (
    <PerpsRegionAlert
      horizontalMargin={CONTENT_HORIZONTAL_PADDING}
      onLayout={onRegionAlertLayout}
      topSpacing={PERPS_REGION_ALERT_HEADER_SPACING}
    />
  ) : null;
  const showActions = hasPermission && isLogin;
  const footerPadding = getBottomButtonBottomOffset(bottom);
  const footerHeight = showActions
    ? BOTTOM_BUTTON_TOP_OFFSET + BOTTOM_BUTTON_DOUBLE_HEIGHT + footerPadding
    : 0;

  return (
    <>
      <PerpsSimpleFundingHistoryCoordinator />
      <NormalScreenContainer2024 noHeader type={isLight ? 'bg0' : 'bg1'}>
        {/* Owns the Done bar of the funding popups' amount inputs. */}
        <PerpsProKeyboardAccessory />
        <PerpsSimpleHeader
          account={currentPerpsAccount}
          isModeSwitching={isModeSwitching}
          onPressInPro={onPressInPro}
          onPressOutPro={onPressOutPro}
          onSwitchToPro={onSwitchToPro}
        />
        {!isInitialized ? (
          <>
            {regionAlert}
            <PerpsSkeletonLoader />
          </>
        ) : (
          <View style={styles.screenContainer}>
            <ScrollView
              ref={scrollViewRef}
              style={styles.container}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              scrollsToTop={SCROLL_TO_TOP_POLICY['perps.simple'].statusBar}
              // onScroll={handleScroll}
              // scrollEventThrottle={16}
              refreshControl={
                <RefreshControl refreshing={false} onRefresh={onRefresh} />
              }>
              {/* Scrolls with the page instead of staying pinned under the header. */}
              {regionAlert ? (
                <View style={styles.regionAlertInScroll}>{regionAlert}</View>
              ) : null}
              <PerpsAnnouncement
                onOpenMarket={handleHomeItemPress}
                style={
                  regionAlert
                    ? styles.announcementAfterAlert
                    : styles.announcement
                }
              />
              <PerpsAccountCard />
              <PerpsSimplePositionsAndOrdersSection
                handleShowRiskPopup={handleShowRiskPopup}
                handleCloseRiskPopup={handleCloseRiskPopup}
                handleActionApproveStatus={handleActionApproveStatus}
                onCloseAllPositions={onCloseAllPositions}
              />

              <PerpsMarketHomeList
                onItemPress={handleHomeItemPress}
                footerHeight={footerHeight}
              />
              <View style={styles.emptyPadding} />
            </ScrollView>

            {showActions && (
              <View style={[styles.footer, { paddingBottom: footerPadding }]}>
                <View style={styles.footerBtns}>
                  <PerpsActionButton direction="Long" />
                  <PerpsActionButton direction="Short" />
                </View>
              </View>
            )}
          </View>
        )}
      </NormalScreenContainer2024>
      <PerpsPopupGroup
        currentPerpsAccount={currentPerpsAccount}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onDeleteAgent={handleDeleteAgent}
        onWithdraw={handleWithdraw}
        onSpotOrder={handleStableCoinOrder}
        onApproveStatus={handleActionApproveStatus}
        onSafeSetReference={handleSafeSetReference}
        selectedRiskCoin={selectedCoin}
        onCloseRiskPopup={handleCloseRiskPopup}
        isShowInvite={isShowInvite}
        setIsShowInvite={setIsShowInvite}
      />
    </>
  );
};

export const PerpsSimpleScreen: React.FC<PerpsSimpleScreenProps> = props => {
  return (
    <ScreenStoreActivityProvider label="perps-simple-screen">
      <PerpsSimpleScreenContent {...props} />
    </ScreenStoreActivityProvider>
  );
};

const PerpsActionButton = React.memo(function PerpsActionButton({
  direction,
}: {
  direction: 'Long' | 'Short';
}) {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle: getButtonStyles });
  const long = direction === 'Long';

  return (
    <View style={styles.footerBtnItem}>
      <Button
        type="primary"
        titleStyle={styles.openPositionBtn}
        buttonStyle={long ? styles.longBtn : styles.shortBtn}
        title={
          long
            ? t('page.perpsDetail.action.long')
            : t('page.perpsDetail.action.short')
        }
        onPress={() => {
          naviPush(RootNames.StackTransaction, {
            screen: RootNames.PerpsSearch,
            params: {
              openFromSource: 'openPosition',
              direction,
              autoFocus: false,
            },
          });
        }}
      />
    </View>
  );
});

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flex: 1,
    height: '100%',
    paddingHorizontal: CONTENT_HORIZONTAL_PADDING,
  },
  screenContainer: {
    position: 'relative',
    flex: 1,
    height: '100%',
  },
  webviewWrapper: {
    flex: 1,
  },
  announcement: {
    marginBottom: 12,
    marginTop: 6,
  },
  announcementAfterAlert: {
    marginBottom: 12,
  },
  // Cancels the list's side padding and top inset so the alert keeps the
  // position it had above the list; its own inset aligns it with the cards.
  regionAlertInScroll: {
    marginHorizontal: -CONTENT_HORIZONTAL_PADDING,
    marginTop: -2,
  },
  scrollContent: {
    // The account card sits flush at the top of the scroll content, so its
    // top border/shadow halo gets clipped by the ScrollView bounds. Keep a
    // small inset so the card's top edge renders in full.
    paddingTop: 2,
  },
  footer: {
    backgroundColor: colors2024['neutral-bg-1'],
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingHorizontal: 12,
  },
  emptyPadding: {
    height: 40,
  },
  footerBtns: {
    flexDirection: 'row',
    gap: BOTTOM_BUTTON_GAP,
  },
}));

const getButtonStyles = createGetStyles2024(({ colors2024 }) => ({
  footerBtnItem: {
    flex: 1,
  },
  longBtn: {
    backgroundColor: colors2024['green-default'],
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
  },
  shortBtn: {
    backgroundColor: colors2024['red-default'],
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
  },
  openPositionBtn: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
  },
}));
