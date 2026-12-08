import RcIconHistory from '@/assets2024/icons/perps/IconHistoryCC.svg';
import RcIconPending from '@/assets2024/icons/home/pending.svg';
import { AnimatedText, Text } from '@/components/Typography';
import type { PerpsProInfoTab } from '@/core/services/perpsService';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import LinearGradient from 'react-native-linear-gradient';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import {
  PerpsProTabIndicator,
  type PerpsProTabIndicatorLayout,
} from '../common/PerpsProTabIndicator';
import { resolvePerpsProFittedFontSize } from '../common/perpsProFitFontSize';
import { PerpsProTextWidthProbe } from '../common/PerpsProTextWidthProbe';
import { getPerpsProFontStyle } from '../common/perpsProVisual';
import { getPerpsProInfoTabsGradientColors } from '../common/perpsProListVisual';
import {
  getPerpsProTabDividerColor,
  getPerpsProTabIndicatorStyle,
  getPerpsProTabTextStyle,
  PERPS_PRO_TAB_TOKENS,
} from '../common/perpsProTabVisual';
import {
  PERPS_PRO_INFO_TABS_GRADIENT_END,
  PERPS_PRO_INFO_TABS_GRADIENT_START,
  PERPS_PRO_INFO_TABS_HEIGHT,
} from './perpsProInfoTabsSticky';
import { PERPS_PRO_INFO_TABS } from './perpsProInfoTabOrder';

interface PerpsProInfoTabsProps {
  activeTab: PerpsProInfoTab;
  historyEnabled: boolean;
  indicatorPosition: SharedValue<number>;
  openOrdersCount: number;
  onHistoryPress: (hasPendingFunding: boolean) => void;
  pendingFundingCount: number;
  positionsCount: number;
  onChange: (tab: PerpsProInfoTab) => void;
}

const INFO_TAB_DIVIDER_BOTTOM = 2;
const INFO_TAB_GAP = 16;
const INFO_TAB_PADDING_HORIZONTAL = 16;
const INFO_TAB_HISTORY_SIZE = 24;
const INFO_TAB_MIN_FONT_SIZE = 12;
const INFO_TAB_INACTIVE_FONT_STYLE = getPerpsProFontStyle(Platform.OS, '500');
const INFO_TAB_ACTIVE_FONT_STYLE = getPerpsProFontStyle(Platform.OS, '700');

const PerpsProInfoTabLabel: React.FC<{
  activeColor: string;
  index: number;
  inactiveColor: string;
  label: string;
  position: SharedValue<number>;
  style: StyleProp<TextStyle>;
  testID: string;
}> = ({
  activeColor,
  index,
  inactiveColor,
  label,
  position,
  style,
  testID,
}) => {
  const activeAnimatedStyle = useAnimatedStyle(() => {
    const maximumIndex = PERPS_PRO_INFO_TABS.length - 1;
    const rawPosition = Number.isFinite(position.value) ? position.value : 0;
    const visualIndex = Math.round(
      Math.max(0, Math.min(maximumIndex, rawPosition)),
    );
    return {
      opacity: visualIndex === index ? 1 : 0,
    };
  }, [position, index]);
  const inactiveAnimatedStyle = useAnimatedStyle(() => {
    const maximumIndex = PERPS_PRO_INFO_TABS.length - 1;
    const rawPosition = Number.isFinite(position.value) ? position.value : 0;
    const visualIndex = Math.round(
      Math.max(0, Math.min(maximumIndex, rawPosition)),
    );
    return {
      opacity: visualIndex === index ? 0 : 1,
    };
  }, [position, index]);

  return (
    <View style={labelStyles.container}>
      {/* Fixed font layers avoid a text layout update at the swipe midpoint.
          AnimatedText keeps system font scaling off, as the width probe does. */}
      <AnimatedText
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        numberOfLines={1}
        style={[
          style,
          INFO_TAB_ACTIVE_FONT_STYLE,
          { color: activeColor },
          activeAnimatedStyle,
        ]}
        testID={`${testID}-active`}>
        {label}
      </AnimatedText>
      <AnimatedText
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        numberOfLines={1}
        style={[
          style,
          INFO_TAB_INACTIVE_FONT_STYLE,
          { color: inactiveColor },
          labelStyles.visibleText,
          inactiveAnimatedStyle,
        ]}
        testID={`${testID}-inactive`}>
        {label}
      </AnimatedText>
    </View>
  );
};

const labelStyles = {
  // Lets a squeezed tab clip its label instead of pushing History out.
  container: {
    maxWidth: '100%' as const,
    position: 'relative' as const,
  },
  visibleText: {
    left: 0,
    position: 'absolute' as const,
    right: 0,
    textAlign: 'center' as const,
    top: 0,
  },
};

// Measures the bold layer: it is the one that sizes each tab.
const PerpsProInfoTabLabelProbe: React.FC<{
  label: string;
  onWidth: React.Dispatch<
    React.SetStateAction<Partial<Record<PerpsProInfoTab, number>>>
  >;
  style: TextStyle;
  tab: PerpsProInfoTab;
}> = React.memo(({ label, onWidth, style, tab }) => {
  const probeStyle = React.useMemo(
    () => [style, INFO_TAB_ACTIVE_FONT_STYLE],
    [style],
  );
  const handleWidth = React.useCallback(
    (width: number) =>
      onWidth(previous =>
        previous[tab] === width ? previous : { ...previous, [tab]: width },
      ),
    [onWidth, tab],
  );
  return (
    <PerpsProTextWidthProbe
      onWidth={handleWidth}
      style={probeStyle}
      text={label}
    />
  );
});

PerpsProInfoTabLabelProbe.displayName = 'PerpsProInfoTabLabelProbe';

const PerpsProPendingHistoryIcon: React.FC<{ count: number }> = ({ count }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const rotation = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        duration: 1600,
        easing: Easing.linear,
        toValue: 1,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [rotation]);
  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  return (
    <View style={styles.pendingIcon} testID="perps-pro-history-pending">
      <Animated.View style={{ transform: [{ rotate }] }}>
        <RcIconPending height={24} width={24} />
      </Animated.View>
      {count > 1 ? (
        <Text
          style={styles.pendingCount}
          testID="perps-pro-history-pending-count">
          {count}
        </Text>
      ) : null}
    </View>
  );
};

export const PerpsProInfoTabs: React.FC<PerpsProInfoTabsProps> = React.memo(
  ({
    activeTab,
    historyEnabled,
    indicatorPosition,
    onChange,
    onHistoryPress,
    openOrdersCount,
    pendingFundingCount,
    positionsCount,
  }) => {
    const { colorsTurbo, isLight, styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const gradientColors = React.useMemo(
      () => getPerpsProInfoTabsGradientColors(colorsTurbo),
      [colorsTurbo],
    );
    const [tabFrames, setTabFrames] = React.useState<
      Partial<Record<PerpsProInfoTab, PerpsProTabIndicatorLayout>>
    >({});
    const tabFramesRef = React.useRef(tabFrames);

    const commitTabFrame = React.useCallback(
      (tab: PerpsProInfoTab, frame: PerpsProTabIndicatorLayout) => {
        const previous = tabFramesRef.current[tab];
        if (previous?.width === frame.width && previous.x === frame.x) {
          return;
        }
        const next = { ...tabFramesRef.current, [tab]: frame };
        tabFramesRef.current = next;
        setTabFrames(next);
      },
      [],
    );

    const recordTabFrame = React.useCallback(
      (tab: PerpsProInfoTab, event: LayoutChangeEvent) => {
        const { width, x } = event.nativeEvent.layout;
        commitTabFrame(tab, { width, x });
      },
      [commitTabFrame],
    );
    const indicatorLayouts = React.useMemo(() => {
      const layouts: PerpsProTabIndicatorLayout[] = [];
      for (const tab of PERPS_PRO_INFO_TABS) {
        const frame = tabFrames[tab];
        if (!frame || frame.width <= 0) {
          return [];
        }
        const cap = PERPS_PRO_TAB_TOKENS.indicatorCapInset;
        layouts.push({ x: frame.x - cap, width: frame.width + cap * 2 });
      }
      return layouts;
    }, [tabFrames]);

    const labels: Record<PerpsProInfoTab, string> = {
      account: t('page.perps.pro.account.account'),
      positions: `${t('page.perps.pro.account.positions')} ${positionsCount}`,
      openOrders: `${t(
        'page.perps.pro.account.openOrders',
      )} ${openOrdersCount}`,
    };

    // Long translations would push the history button out of the strip, so
    // all labels shrink together until the row fits.
    const [containerWidth, setContainerWidth] = React.useState(0);
    const [labelWidths, setLabelWidths] = React.useState<
      Partial<Record<PerpsProInfoTab, number>>
    >({});
    const baseFontSize = styles.text.fontSize;
    const fontSize = React.useMemo(() => {
      let naturalWidth = 0;
      for (const tab of PERPS_PRO_INFO_TABS) {
        const width = labelWidths[tab];
        if (!width) {
          return baseFontSize;
        }
        naturalWidth += width;
      }
      return resolvePerpsProFittedFontSize({
        availableWidth:
          containerWidth -
          INFO_TAB_PADDING_HORIZONTAL * 2 -
          INFO_TAB_GAP * PERPS_PRO_INFO_TABS.length -
          INFO_TAB_HISTORY_SIZE,
        baseFontSize,
        minFontSize: INFO_TAB_MIN_FONT_SIZE,
        naturalWidth,
      });
    }, [baseFontSize, containerWidth, labelWidths]);
    const textStyle = React.useMemo(
      () =>
        fontSize === baseFontSize ? styles.text : [styles.text, { fontSize }],
      [baseFontSize, fontSize, styles.text],
    );

    return (
      <View
        accessibilityRole="tablist"
        onLayout={event => setContainerWidth(event.nativeEvent.layout.width)}
        style={styles.container}>
        {/* Keep padding and clipping off the legacy gradient: under Fabric it
            forwards them to both its interop wrapper and its inset Paper view,
            which shifts the row and clips History at the trailing edge. */}
        <LinearGradient
          colors={gradientColors}
          end={PERPS_PRO_INFO_TABS_GRADIENT_END}
          pointerEvents="none"
          start={PERPS_PRO_INFO_TABS_GRADIENT_START}
          style={StyleSheet.absoluteFill}
        />
        {/* The Light gradient strip has no divider (Figma 86609:327462). */}
        {isLight === false ? (
          <View pointerEvents="none" style={styles.divider} />
        ) : null}
        {PERPS_PRO_INFO_TABS.map(tab => (
          <PerpsProInfoTabLabelProbe
            key={tab}
            label={labels[tab]}
            onWidth={setLabelWidths}
            style={styles.text}
            tab={tab}
          />
        ))}
        {PERPS_PRO_INFO_TABS.map((tab, index) => {
          const selected = tab === activeTab;
          return (
            <Pressable
              accessibilityLabel={labels[tab]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={tab}
              onLayout={event => recordTabFrame(tab, event)}
              onPress={() => onChange(tab)}
              style={styles.tab}
              testID={`perps-pro-info-tab-${tab}`}>
              <PerpsProInfoTabLabel
                activeColor={colorsTurbo['neutral-title-1']}
                inactiveColor={colorsTurbo['neutral-secondary']}
                index={index}
                label={labels[tab]}
                position={indicatorPosition}
                style={textStyle}
                testID={`perps-pro-info-tab-label-${tab}`}
              />
            </Pressable>
          );
        })}
        <PerpsProTabIndicator
          geometryMode="transform"
          layouts={indicatorLayouts}
          position={indicatorPosition}
          style={styles.indicator}
          testID="perps-pro-info-tab-indicator"
        />
        <Pressable
          accessibilityLabel={t('page.perps.pro.account.history')}
          accessibilityRole="button"
          accessibilityState={{ disabled: !historyEnabled }}
          disabled={!historyEnabled}
          onPress={() => onHistoryPress(pendingFundingCount > 0)}
          style={styles.history}
          testID="perps-pro-history">
          {historyEnabled && pendingFundingCount > 0 ? (
            <PerpsProPendingHistoryIcon count={pendingFundingCount} />
          ) : (
            <RcIconHistory
              color={
                historyEnabled
                  ? colorsTurbo['neutral-title-1']
                  : colorsTurbo['neutral-foot']
              }
              height={24}
              width={24}
            />
          )}
        </Pressable>
      </View>
    );
  },
);

PerpsProInfoTabs.displayName = 'PerpsProInfoTabs';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: INFO_TAB_GAP,
    height: PERPS_PRO_INFO_TABS_HEIGHT,
    paddingHorizontal: INFO_TAB_PADDING_HORIZONTAL,
    overflow: 'hidden',
    position: 'relative',
  },
  // Dark keeps the divider 2pt above the 44pt strip bottom.
  // Paint it as a sibling so the indicator shares the strip's box.
  divider: {
    backgroundColor: getPerpsProTabDividerColor(colorsTurbo),
    bottom: INFO_TAB_DIVIDER_BOTTOM,
    height: 1,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  // Tabs give way before History when the fitted font still overflows.
  tab: {
    alignItems: 'center',
    flexShrink: 1,
    height: '100%',
    minWidth: 0,
    paddingTop: 12,
    position: 'relative',
  },
  text: getPerpsProTabTextStyle(colorsTurbo),
  indicator: {
    ...getPerpsProTabIndicatorStyle(),
    bottom: PERPS_PRO_TAB_TOKENS.indicatorBottom + INFO_TAB_DIVIDER_BOTTOM,
  },
  history: {
    alignItems: 'center',
    flexShrink: 0,
    height: INFO_TAB_HISTORY_SIZE,
    justifyContent: 'center',
    marginLeft: 'auto',
    width: INFO_TAB_HISTORY_SIZE,
  },
  pendingIcon: {
    alignItems: 'center',
    height: 24,
    justifyContent: 'center',
    position: 'relative',
    width: 24,
  },
  pendingCount: {
    width: '100%',
    color: colorsTurbo['orange-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
    position: 'absolute',
    textAlign: 'center',
  },
}));
