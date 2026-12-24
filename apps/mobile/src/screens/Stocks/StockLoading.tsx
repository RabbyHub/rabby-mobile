import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useTranslation } from 'react-i18next';
import Back from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useActiveStockScreen } from './useStockMarketData';
import { SessionIcon, StockText } from './visual';
import type { Session } from './types';
import {
  STOCK_SORT_BAR_HEIGHT,
  stockListLayout as layout,
} from './stockListLayout';

// Shared by the lazy fallback and the loaded screen, without importing data
// resources, charts, sheets or Perps into the fallback's dependency graph.
export function StockScreenLayout({
  children,
  session,
  onHours,
}: React.PropsWithChildren<{
  session?: Session;
  onHours?: () => void;
}>) {
  const { styles, colors2024: c } = useTheme2024({ getStyle });
  const insets = useSafeAreaInsets();
  const columnInset = useSystemColumnInset();
  const navigation = useNavigation();
  const { t } = useTranslation();
  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: columnInset.left,
          paddingRight: columnInset.right,
        },
      ]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('global.backButton')}
          hitSlop={8}
          onPress={() => navigation.goBack()}>
          <Back
            width={24}
            height={24}
            color={c['neutral-title-1']}
            style={styles.back}
          />
        </Pressable>
        <StockText size={20} height={24} weight="heavy">
          {t('page.stocks.title')}
        </StockText>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !onHours }}
          disabled={!onHours}
          onPress={onHours}
          style={styles.session}>
          {session ? (
            <>
              <SessionIcon session={session} size={16} />
              <StockText color={c['neutral-foot']}>
                {t('page.stocks.' + session)}
              </StockText>
            </>
          ) : (
            <View
              style={[styles.block, { width: 42, height: 12, opacity: 0.3 }]}
            />
          )}
        </Pressable>
      </View>
      {children}
    </View>
  );
}

function Block({
  width,
  height,
  opacity,
  style,
}: {
  width: DimensionValue;
  height: number;
  opacity: Animated.Value;
  style: StyleProp<ViewStyle>;
}) {
  return <Animated.View style={[style, { width, height, opacity }]} />;
}

export function StockListSkeleton({
  active,
  session,
}: {
  active: boolean;
  session?: Session;
}) {
  const { styles } = useTheme2024({ getStyle });
  const [rowCount, setRowCount] = useState(8);
  const opacity = useRef(new Animated.Value(0.3)).current;
  // Match CustomSkeleton's native pulse, sharing one clock across all blocks.
  // RNEUI starts its own loop even for animation="none"; keep this loading
  // surface's animation ownership local so hidden screens can stop all work.
  useEffect(() => {
    opacity.setValue(0.3);
    if (!active) return;
    const pulse = Animated.loop(
      Animated.sequence(
        [1, 0.3].map(toValue =>
          Animated.timing(opacity, {
            toValue,
            duration: 300,
            useNativeDriver: true,
            isInteraction: false,
          }),
        ),
      ),
    );
    pulse.start();
    return () => pulse.stop();
  }, [active, opacity]);
  const blockProps = { opacity, style: styles.block };
  return (
    <View
      testID="stock-list-skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      pointerEvents="none"
      style={styles.loading}
      onLayout={e => {
        const height = e.nativeEvent.layout.height;
        // Only the visible rows, including the partially clipped final row.
        setRowCount(
          Math.max(1, Math.ceil((height - 42 - STOCK_SORT_BAR_HEIGHT) / 76)),
        );
      }}>
      <View style={styles.tabs}>
        {[63, 79, 88, 89].map(width => (
          <Block key={width} width={width} height={30} {...blockProps} />
        ))}
      </View>
      {/* Reserves the sort bar so the rows do not move once the list loads. */}
      <View style={layout.sortBar}>
        <Block width={32} height={12} {...blockProps} />
        <View style={styles.sortLabels}>
          <Block width={56} height={12} {...blockProps} />
          <Block width={60} height={12} {...blockProps} />
        </View>
      </View>
      <View style={styles.rows}>
        {Array.from({ length: rowCount }, (_, index) => (
          <View key={index} style={[layout.row, styles.row]}>
            <View style={layout.company}>
              <Block width="85%" height={20} {...blockProps} />
              <Block width="60%" height={18} {...blockProps} />
            </View>
            <View style={layout.market}>
              <Block width={60} height={36} {...blockProps} />
              <View style={layout.quote}>
                <View style={[layout.price, styles.pricePlaceholder]}>
                  <View style={layout.priceLine}>
                    <Block width="100%" height={20} {...blockProps} />
                  </View>
                  <Block width="80%" height={16} {...blockProps} />
                </View>
                <View style={layout.change}>
                  <Block
                    width={60}
                    height={session === 'regular' ? 32 : 24}
                    {...blockProps}
                  />
                  {session !== 'regular' && (
                    <Block width={48} height={16} {...blockProps} />
                  )}
                </View>
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function StockLoadingScreen() {
  const active = useActiveStockScreen(useIsFocused());
  return (
    <StockScreenLayout>
      <StockListSkeleton active={active} />
    </StockScreenLayout>
  );
}

const getStyle = createGetStyles2024(({ colors2024: c, isLight }) => ({
  screen: { flex: 1, backgroundColor: c['neutral-bg-0'] },
  header: {
    flexDirection: 'row',
    height: 56,
    paddingHorizontal: 16,
    gap: 4,
    alignItems: 'center',
  },
  back: { transform: [{ rotate: '180deg' }] },
  session: {
    height: 26,
    marginLeft: 4,
    paddingLeft: 6,
    paddingRight: 10,
    gap: 4,
    borderRadius: 13,
    backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
    flexDirection: 'row',
    alignItems: 'center',
  },
  loading: { flex: 1, overflow: 'hidden' },
  tabs: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
    overflow: 'hidden',
  },
  sortLabels: { flexDirection: 'row', gap: 8 },
  rows: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
  },
  row: {
    backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
  },
  pricePlaceholder: { width: 54 },
  block: { backgroundColor: c['neutral-info'], borderRadius: 6 },
}));
