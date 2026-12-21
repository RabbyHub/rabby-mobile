import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import RNLinearGradient from 'react-native-linear-gradient';

import { BlurShadowView } from '@/components2024/BluerShadow';
import { GlobalWarning } from '@/components2024/GlobalWarning/Warining';
import { apisHomeTabIndex, HomeTabName } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { useGlobalStatus } from '@/hooks/useGlobalStatus';
import { MultiChart } from '@/screens/Address/components/MultiAssets/RenderRow/CurveChart';
import { createGetStyles2024 } from '@/utils/styles';

import { useHideBalance } from '../hooks/useHideBalance';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';

// 点击 Balance 或右侧箭头跳到首页第二个 Tab（资产页）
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
  const { styles, isLight } = useTheme2024({ getStyle });
  const { isDisConnect } = useGlobalStatus();
  const [hideType] = useHideBalance();

  return (
    <View style={[styles.container, style]}>
      <GlobalWarning
        hasError={isDisConnect}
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
        <View style={[styles.curveBoxChildMH, styles.curveBox]}>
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
          <View style={[styles.curveCard, styles.shadowView]}>
            <MultiChart
              tabName={HomeTabName.overview}
              hideType={hideType}
              onPressNetWorth={handlePressNetWorth}
              onToggleCurve={trackCurveToggle}
              style={styles.multiChart}
            />
          </View>
        </View>
      </BlurShadowView>
    </View>
  );
}

const CARD_HORIZONTAL_PADDING = 16;
const CARD_CONTENT_RADIUS = 20;
const CARD_MIN_HEIGHT = 62;

const getStyle = createGetStyles2024(({ colors2024, isLight }) => {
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
      paddingHorizontal: CARD_HORIZONTAL_PADDING,
      minHeight: CARD_MIN_HEIGHT,
      borderRadius: CARD_CONTENT_RADIUS,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      maxWidth: '100%',
    },
    curveBoxChildMH: {
      minHeight: CARD_MIN_HEIGHT,
    },
    curveBox: {
      paddingHorizontal: 0,
      paddingVertical: 0,
      borderWidth: isLight ? curveCardBorderWidth : 0,
      borderColor: 'transparent',
      borderRadius: CARD_CONTENT_RADIUS,
      borderCurve: 'continuous',
      width: '100%',
      maxWidth: '100%',
      alignSelf: 'stretch',
      alignItems: 'center',
      position: 'relative',
    },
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
      minHeight: CARD_MIN_HEIGHT,
      paddingVertical: 0,
      paddingHorizontal: 0,
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
    curveCardGradientBg: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      borderRadius: CARD_CONTENT_RADIUS,
      borderCurve: 'continuous',
      overflow: isLight ? 'hidden' : 'visible',
      backgroundColor: isLight ? 'transparent' : colors2024['neutral-bg-2'],
      borderWidth: curveCardBorderWidth,
      borderColor: isLight
        ? 'rgba(255, 255, 255, 1)'
        : colors2024['neutral-bg-5'],
    },
    shadowView: {
      ...Platform.select({
        ios: {
          shadowColor: colors2024['neutral-black'],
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
      paddingBottom: 20,
      paddingHorizontal: 16,
      width: '100%',
      maxWidth: '100%',
    },
  };
});
