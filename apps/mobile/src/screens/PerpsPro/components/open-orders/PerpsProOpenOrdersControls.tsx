import { ThemeColorsTurbo } from '@/constant/theme';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsOpenOrderCategory } from '../../model/openOrder';
import { PerpsProInfoControls } from '../info/PerpsProInfoControls';
import {
  PERPS_PRO_INFO_CONTROLS_ROW_HEIGHT,
  PERPS_PRO_OPEN_ORDERS_CATEGORY_HEIGHT,
  PERPS_PRO_OPEN_ORDERS_CONTROLS_BOTTOM,
  PERPS_PRO_OPEN_ORDERS_CONTROLS_ROW_GAP,
  PERPS_PRO_OPEN_ORDERS_CONTROLS_TOP,
} from '../info/perpsProInfoTabsSticky';

type VisibleCategory = Exclude<PerpsOpenOrderCategory, 'unsupported'> | 'twap';

export const PerpsProOpenOrdersControls: React.FC<{
  twapCount?: number;
  onAddTwap?: () => void;
  basicCount: number;
  category: VisibleCategory;
  conditionalCount: number;
  hideOtherSymbols: boolean;
  isCancelAllPending: boolean;
  onCancelAll: () => void;
  onSetCategory: (category: VisibleCategory) => void;
  onToggleHideOtherSymbols: () => void;
}> = React.memo(
  ({
    twapCount = 0,
    onAddTwap,
    basicCount,
    category,
    conditionalCount,
    hideOtherSymbols,
    isCancelAllPending,
    onCancelAll,
    onSetCategory,
    onToggleHideOtherSymbols,
  }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();

    return (
      <View>
        <PerpsProInfoControls
          actionLabel={t(
            category === 'twap'
              ? 'page.perps.pro.twap.add'
              : 'page.perps.pro.openOrders.cancelAll',
          )}
          actionDisabled={
            category !== 'twap' &&
            (category === 'basic' ? basicCount : conditionalCount) === 0
          }
          actionPending={category !== 'twap' && isCancelAllPending}
          hideOtherSymbols={hideOtherSymbols}
          onAction={category === 'twap' ? onAddTwap ?? (() => {}) : onCancelAll}
          onToggleHideOtherSymbols={onToggleHideOtherSymbols}
          style={styles.controls}
          testID="perps-pro-open-orders-controls"
        />
        <View style={styles.tabs} testID="perps-pro-open-orders-tabs">
          {(['basic', 'conditional', 'twap'] as const).map(item => {
            const selected = item === category;
            const count =
              item === 'twap'
                ? twapCount
                : item === 'basic'
                ? basicCount
                : conditionalCount;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                key={item}
                onPress={() => onSetCategory(item)}
                style={selected ? styles.activeTab : styles.tab}
                testID={`perps-pro-open-orders-tab-${item}`}>
                <Text style={selected ? styles.activeText : styles.text}>
                  {item === 'twap'
                    ? 'TWAP'
                    : item === 'basic'
                    ? t('page.perps.pro.openOrders.basic')
                    : t('page.perps.pro.openOrders.conditional')}
                  {'  '}
                  <Text style={selected ? styles.activeCount : styles.count}>
                    {count}
                  </Text>
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  },
);

PerpsProOpenOrdersControls.displayName = 'PerpsProOpenOrdersControls';

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  // Image review spacing: 8pt below the tab divider, 4pt to the chips and
  // 8pt to the first card.
  controls: {
    height:
      PERPS_PRO_OPEN_ORDERS_CONTROLS_TOP +
      PERPS_PRO_INFO_CONTROLS_ROW_HEIGHT +
      PERPS_PRO_OPEN_ORDERS_CONTROLS_ROW_GAP,
    paddingBottom: PERPS_PRO_OPEN_ORDERS_CONTROLS_ROW_GAP,
    paddingTop: PERPS_PRO_OPEN_ORDERS_CONTROLS_TOP,
  },
  tabs: {
    flexDirection: 'row',
    gap: 0,
    height:
      PERPS_PRO_OPEN_ORDERS_CATEGORY_HEIGHT +
      PERPS_PRO_OPEN_ORDERS_CONTROLS_BOTTOM,
    paddingHorizontal: 12,
    paddingBottom: PERPS_PRO_OPEN_ORDERS_CONTROLS_BOTTOM,
  },
  tab: {
    alignItems: 'center',
    borderRadius: 8,
    borderCurve: 'continuous',
    height: PERPS_PRO_OPEN_ORDERS_CATEGORY_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  activeTab: {
    alignItems: 'center',
    backgroundColor:
      isLight === false
        ? colorsTurbo['neutral-bg-2']
        : ThemeColorsTurbo.dark['neutral-bg-0'],
    borderRadius: 8,
    borderCurve: 'continuous',
    height: PERPS_PRO_OPEN_ORDERS_CATEGORY_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  text: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  activeText: {
    // Dark keeps the Light selected copy on the bg-2 chip (Figma 87900:97310).
    color: ThemeColorsTurbo.dark['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  count: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    color: colorsTurbo['neutral-info'],
    fontWeight: '400',
  },
  activeCount: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    color: ThemeColorsTurbo.dark['neutral-foot'],
    fontWeight: '400',
  },
}));
