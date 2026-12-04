import React, { useCallback, useMemo, useRef } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';

import { RateModal } from '@/components/RateModal/RateModal';
import { RateModalTriggerOnHome } from '@/components/RateModal/RateModalTriggerOnHome';
import {
  useExposureRateGuide,
  rateGuideLastExposureState,
} from '@/components/RateModal/hooks';
import { ScreenshotFeedbackHomeTip } from '@/components/Screenshot/SubmitFeedback/HomeTip';
import { useViewedHomeTip } from '@/components/Screenshot/hooks';
import { ITEM_LAYOUT_PADDING_HORIZONTAL } from '@/constant/home';
import {
  OfflineChainNotify,
  useOfflineChain,
} from '../components/OfflineChainNotify';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useAccountHomeShowReceiveTip } from '@/screens/Address/components/MultiAssets/hooks';
import { useMockDataForHomeCenterArea } from '../hooks/homeCenterArea';
import { DepositAssetsCard } from './DepositAssetsCard';
import { ConvertDustBanner } from './ConvertDustBanner';
import { useConvertDustBanner } from '../hooks/useConvertDustBanner';
import { SetPasswordHomeTip } from './SetPasswordHomeTip';
import { useSetPasswordGuide } from '../hooks/useSetPasswordGuide';
import SetPasswordBottomSheet from '@/screens/ManagePassword/components/SetPasswordBottomSheet';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { RootNames } from '@/constant/layout';
import { IS_ANDROID } from '@/core/native/utils';
import {
  resolveHomeCenterAreaVisibility,
  type HomeCenterAreaVisibility,
} from './homeCenterAreaVisibility';

export function HomeCenterArea() {
  const { styles } = useTheme2024({
    getStyle,
  });
  const navigation = useRabbyAppNavigation();

  const { accountToShowReceiveTip, isLoadingAccountToShowReceiveTip } =
    useAccountHomeShowReceiveTip();
  const { shouldShowRateGuideOnHome } = useExposureRateGuide();
  const offlineChainData = useOfflineChain();
  const txCount = rateGuideLastExposureState(state => state.txCount);
  const { mockData } = useMockDataForHomeCenterArea();
  const forceShowDepositAssetsCard = mockData?.forceShowDepositAssetsCard;
  const { shouldShowConvertDustBanner, dismissConvertDustBanner } =
    useConvertDustBanner();
  const {
    shouldShowSetPasswordGuide,
    onPressSetPasswordGuide,
    sheetMounted: setPasswordSheetMounted,
    sheetVisible: setPasswordSheetVisible,
    sheetLoading: setPasswordSheetLoading,
    onConfirmSetPassword,
    onCloseSetPasswordSheet,
  } = useSetPasswordGuide();
  const homeCenterEntering =
    IS_ANDROID &&
    (global as typeof global & { RN$Bridgeless?: boolean }).RN$Bridgeless
      ? undefined
      : FadeInUp.duration(200);

  const prevAccountToShowReceiveTipRef = useRef(accountToShowReceiveTip);
  const previousResolvedVisibilityRef = useRef<HomeCenterAreaVisibility | null>(
    null,
  );
  if (!isLoadingAccountToShowReceiveTip) {
    prevAccountToShowReceiveTipRef.current = accountToShowReceiveTip;
  }

  const displayAccount = isLoadingAccountToShowReceiveTip
    ? prevAccountToShowReceiveTipRef.current
    : accountToShowReceiveTip;

  const { viewedHomeTip: viewedScreenShotReportTip } = useViewedHomeTip();

  const handlePressConvertDustBanner = useCallback(() => {
    dismissConvertDustBanner();
    navigation.push(RootNames.StackTransaction, {
      screen: RootNames.ConvertDust,
      params: {
        fromHomeConvertDustBanner: true,
      },
    });
  }, [dismissConvertDustBanner, navigation]);

  const { blocksVisibility, noBetweenContent, onlyOneContent } = useMemo(() => {
    const hasOfflineChainData = !!(
      offlineChainData.displayWillClosedChain &&
      offlineChainData.offlineChainInfo
    );
    const hasCompletedTransaction = txCount > 0;
    const visibility = resolveHomeCenterAreaVisibility({
      previousResolvedVisibility: previousResolvedVisibilityRef.current,
      isLoadingAccountToShowReceiveTip,
      hasAccountToShowReceiveTip: !!accountToShowReceiveTip,
      forceShowDepositAssetsCard: !!forceShowDepositAssetsCard,
      shouldShowConvertDustBanner,
      hasCompletedTransaction,
      hasOfflineChainData,
      viewedScreenShotReportTip,
      shouldShowRateGuideOnHome,
      shouldShowSetPasswordGuide,
    });

    if (!isLoadingAccountToShowReceiveTip) {
      previousResolvedVisibilityRef.current = visibility;
    }

    return visibility;
  }, [
    shouldShowRateGuideOnHome,
    shouldShowConvertDustBanner,
    offlineChainData,
    accountToShowReceiveTip,
    viewedScreenShotReportTip,
    isLoadingAccountToShowReceiveTip,
    txCount,
    forceShowDepositAssetsCard,
    shouldShowSetPasswordGuide,
  ]);

  return (
    <View
      style={[
        noBetweenContent
          ? styles.contentBetweenHeaderAndMatrixEmpty
          : styles.contentBetweenHeaderAndMatrix,
        onlyOneContent ? styles.contentBetweenHeaderAndMatrixOnlyOne : null,
      ]}>
      {blocksVisibility.setPasswordGuide && (
        <Animated.View entering={homeCenterEntering}>
          <SetPasswordHomeTip onPress={onPressSetPasswordGuide} />
        </Animated.View>
      )}

      {blocksVisibility.offlineChainData && (
        <Animated.View entering={homeCenterEntering}>
          <OfflineChainNotify data={offlineChainData} />
        </Animated.View>
      )}

      {blocksVisibility.soloAccountToShowReceiveTip && (
        <Animated.View entering={homeCenterEntering}>
          <DepositAssetsCard account={displayAccount || null} />
        </Animated.View>
      )}

      {blocksVisibility.tipScreenshot && (
        <Animated.View entering={homeCenterEntering}>
          <ScreenshotFeedbackHomeTip />
        </Animated.View>
      )}

      {blocksVisibility.rateGuideOnHome && (
        <Animated.View
          entering={homeCenterEntering}
          style={{
            paddingHorizontal: ITEM_LAYOUT_PADDING_HORIZONTAL,
          }}>
          <RateModalTriggerOnHome /* totalBalanceText={combineData.netWorth} */
          />
          <RateModal /* totalBalanceText={combineData.netWorth} */ />
        </Animated.View>
      )}

      {blocksVisibility.convertDustBanner && (
        <Animated.View entering={homeCenterEntering}>
          <ConvertDustBanner
            onPress={handlePressConvertDustBanner}
            onClose={dismissConvertDustBanner}
          />
        </Animated.View>
      )}

      {setPasswordSheetMounted && (
        <SetPasswordBottomSheet
          visible={setPasswordSheetVisible}
          loading={setPasswordSheetLoading}
          showBiometricIcon
          onConfirm={onConfirmSetPassword}
          onClose={onCloseSetPasswordSheet}
        />
      )}
    </View>
  );
}

const getStyle = createGetStyles2024(() => ({
  contentBetweenHeaderAndMatrix: {
    marginTop: 12,
    marginBottom: 12,
    gap: 12,
    // ...makeDebugBorder(),
  },
  contentBetweenHeaderAndMatrixEmpty: {
    marginBottom: 12,
  },
  contentBetweenHeaderAndMatrixOnlyOne: {
    paddingTop: 0,
  },
}));
