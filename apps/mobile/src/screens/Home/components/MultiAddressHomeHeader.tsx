import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

import { BlurShadowView } from '@/components2024/BluerShadow';
import { GlobalWarning } from '@/components2024/GlobalWarning/Warining';
import { usePinnedAccountList } from '@/hooks/account';
import { useGlobalStatus } from '@/hooks/useGlobalStatus';
import { sortBy } from 'lodash';
import RNLinearGradient from 'react-native-linear-gradient';
import { BALANCE_HIDE_TYPE, useHideBalance } from '../hooks/useHideBalance';
import { HomeAddressItem } from './HomeAddressItem';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import {
  MultiChart,
  setIsFoldMultiChart,
} from '@/screens/Address/components/MultiAssets/RenderRow/CurveChart';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { apisHomeTabIndex, HomeTabName } from '@/hooks/navigation';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { apiGlobalModal } from '@/components/GlobalBottomSheetModal/apiGlobalModal';
import { balance24hStore } from '@/store/balance24h';
import { buildPortfolioAddressChange } from '@/store/homePortfolio/consistency';
import Animated, { Easing, FadeInUp } from 'react-native-reanimated';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useShallow } from 'zustand/react/shallow';
import { useNavigation } from '@react-navigation/native';

const PINNED_ADDRESS_LIST_ENTERING = FadeInUp.duration(460).easing(
  Easing.out(Easing.cubic),
);

function MultiPinnedAddressList({
  pinnedAccountList,
  hideType,
}: {
  pinnedAccountList: ReturnType<typeof usePinnedAccountList>;
  hideType: BALANCE_HIDE_TYPE;
}) {
  const { styles } = useThemeTurbo({ getStyle });
  const pinnedAddresses = useMemo(() => {
    return pinnedAccountList.map(item => item.address.toLowerCase());
  }, [pinnedAccountList]);
  const balance24hValues = useActivityStore(
    balance24hStore.useStore,
    useShallow(state =>
      pinnedAddresses.map(address => state.valueMap[address]),
    ),
    Object.is,
    { storeLabel: 'home-pinned-account-24h-balances' },
  );

  const addressListData = useMemo(() => {
    const multi24hBalance = pinnedAddresses.reduce(
      (acc, address, index) => {
        const balance24h = balance24hValues[index];
        if (balance24h) {
          acc[address] = balance24h;
        }
        return acc;
      },
      {} as Record<
        string,
        {
          total_usd_value?: number;
          updateTime?: number;
        }
      >,
    );

    return sortBy(
      pinnedAccountList.map(item => {
        const lcAddr = item.address.toLowerCase();
        const address24hBalanceData = multi24hBalance[lcAddr];
        const change = buildPortfolioAddressChange({
          currentEvmBalance: item.evmBalance,
          previousEvmBalance: address24hBalanceData?.total_usd_value,
        });

        return {
          ...item,
          updateTime: address24hBalanceData?.updateTime,
          balance: item.balance ?? 0,
          evmBalance: item.evmBalance ?? 0,
          changePercent: change?.changePercent,
          isLoss: change?.isLoss,
        };
      }),
      item => -(item.balance || 0),
    ).slice(0, 3);
  }, [balance24hValues, pinnedAccountList, pinnedAddresses]);

  return (
    <View style={styles.accountList}>
      <Animated.View
        entering={PINNED_ADDRESS_LIST_ENTERING}
        style={styles.accountListContent}>
        {addressListData?.map(item => {
          return (
            <HomeAddressItem
              hideType={hideType}
              account={item}
              updateTime={item.updateTime}
              key={`${item.type}-${item.address}`}
              isLoss={item.isLoss}
              changePercent={item.changePercent}
            />
          );
        })}
      </Animated.View>
    </View>
  );
}

// A tap on the balance opens the Portfolio page; swiping there is not a tap.
function handlePressNetWorth() {
  trackHomeControlClick('portfolio_expand');
  apisHomeTabIndex.homeTabScrollerRef.current?.setIndex(1);
}

function trackCurveToggle(expanded: boolean) {
  trackHomeControlClick('balance_change_24h', {
    balance_change_24h_after: expanded ? 'expanded' : 'collapsed',
  });
}

export function MultiAddressHomeHeader(
  props: {
    onRefresh?: () => void;
  } & RNViewProps,
): JSX.Element {
  const { style, onRefresh } = props;
  const { t } = useTranslation();
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });
  const { isDisConnect } = useGlobalStatus();
  const navigation = useNavigation();

  const pinnedAccountList = usePinnedAccountList();
  const [hideType] = useHideBalance();

  const modalRef =
    useRef<ReturnType<typeof createGlobalBottomSheetModalTurbo>>(undefined);

  useEffect(
    () => () => {
      modalRef.current = undefined;
    },
    [],
  );

  const handleWalletsListPress = useCallback(() => {
    trackHomeControlClick('wallet_selector');
    setIsFoldMultiChart(true);
    if (modalRef.current) {
      removeGlobalBottomSheetModalTurbo(modalRef.current);
    }
    let addAddressRequested = false;
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.ADDRESS_LiST,
      onAddAddressPress: () => {
        if (modalRef.current !== modalId || addAddressRequested) {
          return;
        }
        addAddressRequested = true;
        // Do not start a stack transition while the address sheet is sliding.
        removeGlobalBottomSheetModalTurbo(modalId, { waitForDismiss: true });
      },
      bottomSheetModalProps: {
        onDismiss: () => {
          if (modalRef.current !== modalId) {
            return;
          }
          modalRef.current = undefined;
          if (addAddressRequested && navigation.isFocused()) {
            apiGlobalModal.showAddSelectMethodModal();
          }
        },
        handleStyle: {
          backgroundColor: isLight
            ? colorsTurbo['neutral-bg-0']
            : colorsTurbo['neutral-bg-1'],
        },
      },
      onDone: () => {
        removeGlobalBottomSheetModalTurbo(modalRef.current, { duration: 0 });
        modalRef.current = undefined;
      },
    });
    modalRef.current = modalId;
  }, [colorsTurbo, isLight, navigation]);

  return (
    <View style={[styles.container, style]}>
      <GlobalWarning
        hasError={isDisConnect}
        // // leave here for debug
        // {...__DEV__ && { hasError: true }}
        description={t('component.globalWarning.networkError.globalDesc')}
        style={styles.globalWarning}
        onRefresh={() => {
          onRefresh?.();
        }}
      />
      <BlurShadowView
        isLight={isLight}
        viewTypeOnNoShadow="view"
        viewProps={{
          style: [styles.homecardWrapper],
        }}>
        <View
          style={[
            styles.curveBoxChildMH,
            styles.curveBox,
            // loading && styles.curveBoxLoading,
            {},
          ]}>
          {/* Keep border props on the native view, not the legacy gradient. */}
          <View pointerEvents="none" style={styles.curveCardGradientBg}>
            {isLight && (
              <RNLinearGradient
                colors={['rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, .54)']}
                start={{ x: 0.25, y: 0.5 }}
                end={{ x: 0.75, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            )}
          </View>
          <View
            style={[
              styles.curveCard,
              styles.shadowView,
              // !pinnedAccountList.length && styles.noAddressCard,
            ]}>
            <MultiChart
              tabName={HomeTabName.overview}
              hideType={hideType}
              onPressNetWorth={handlePressNetWorth}
              onPressWalletList={handleWalletsListPress}
              onToggleCurve={trackCurveToggle}
              style={[
                styles.multiChart,
                !pinnedAccountList?.length && styles.multiChartNoAccountsFollow,
              ]}
            />
            {pinnedAccountList?.length ? (
              <MultiPinnedAddressList
                hideType={hideType}
                pinnedAccountList={pinnedAccountList}
              />
            ) : null}
          </View>
        </View>
      </BlurShadowView>
    </View>
  );
}

const SIZES = {
  cardLayoutPaddingHorizontal: 16,
  cardContentRadius: 20,
  curveBoxWrapperPy: 0,
  curveBoxPx: 0,
  curveBoxPy: 0,
  curveCardMinHeight: 62,
  get curveBoxMinHeight() {
    return SIZES.curveCardMinHeight;
  },
  get homecardMinHeight() {
    return SIZES.curveCardMinHeight + SIZES.curveBoxWrapperPy * 2;
  },
  // pratical value, to keep padding inside curve box
  curveCardPy: 0,
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => {
  const curveCardBorderWidth = !isLight ? 2 : 1;

  return {
    container: {
      marginTop: 0,
      paddingVertical: 0,
      width: '100%',
    },
    homecardWrapper: {
      position: 'relative',
      paddingTop: 0,
      backgroundColor: 'transparent',
      paddingVertical: 0,
      paddingHorizontal: SIZES.cardLayoutPaddingHorizontal,
      minHeight: SIZES.homecardMinHeight,
      borderRadius: SIZES.cardContentRadius,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      maxWidth: '100%',
    },
    curveBoxWrapperLoading: {},
    curveBoxChildMH: {
      minHeight: SIZES.curveBoxMinHeight,
    },
    curveBox: {
      paddingHorizontal: SIZES.curveBoxPx,
      paddingVertical: SIZES.curveBoxPy,
      borderWidth: isLight ? curveCardBorderWidth : 0,
      borderColor: 'transparent',
      borderRadius: SIZES.cardContentRadius,
      borderCurve: 'continuous',
      width: '100%',
      maxWidth: '100%',
      alignSelf: 'stretch',
      alignItems: 'center',
      position: 'relative',
    },
    curveBoxLoading: {},
    curveCard: {
      overflow: 'visible',
      borderStyle: 'solid',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      width: '100%',
      maxWidth: '100%',
      borderRadius: 0,
      minHeight: SIZES.curveCardMinHeight,
      paddingVertical: SIZES.curveCardPy,
      paddingHorizontal: 0,
      borderWidth: 0,
      backgroundColor: 'transparent',
      // ...makeDebugBorder('purple'),
    },
    noAddressCard: {
      paddingBottom: 20,
    },
    curveCardGradientBg: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      borderRadius: SIZES.cardContentRadius,
      borderCurve: 'continuous',
      overflow: isLight ? 'hidden' : 'visible',
      backgroundColor: isLight ? 'transparent' : colorsTurbo['neutral-bg-2'],
      borderWidth: curveCardBorderWidth,
      borderColor: isLight
        ? 'rgba(255, 255, 255, 1)'
        : colorsTurbo['neutral-bg-5'],
    },
    shadowView: {
      ...Platform.select({
        ios: {
          shadowColor: colorsTurbo['neutral-black'],
          shadowOffset: {
            width: 0,
            height: 4,
          },
          shadowOpacity: 0.03,
          shadowRadius: 10,
          elevation: 8,
        },
      }),
    },
    globalWarning: {
      marginHorizontal: 16,
      marginBottom: 16,
    },

    multiChart: {
      paddingTop: 16,
      paddingHorizontal: 16,
      width: '100%',
      maxWidth: '100%',
    },

    multiChartNoAccountsFollow: {
      marginBottom: 20,
    },

    accountList: {
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      marginTop: 20,
      paddingHorizontal: 8,
      marginBottom: 12,
    },
    accountListContent: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      width: '100%',
    },
    hidden: {
      display: 'none',
    },
  };
});
