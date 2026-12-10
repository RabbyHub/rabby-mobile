import React, { useCallback } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import PagerView from 'react-native-pager-view';
import Animated from 'react-native-reanimated';
import { useNativePagerController } from '@/components2024/NativePager/useNativePagerController';

import type { PerpsProTradeAmountUnit } from '@/core/services/perpsService';
import { useHideTipsPopup } from '@/hooks/useTipsPopup';
import { PERPS_PRO_HISTORY_FEE_TIPS_OWNER } from '../constants';
import {
  PERPS_PRO_HISTORY_TABS,
  type PerpsProHistoryControllerState,
} from '../scene/perpsProHistoryControllerState';
import type { PerpsProHistoryTab } from '../types';
import { PerpsProHistoryList } from './PerpsProHistoryList';
import { PerpsProHistoryTabs } from './PerpsProHistoryTabs';

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

const PerpsProHistoryPagerPage: React.FC<{
  active: boolean;
  amountUnit: PerpsProTradeAmountUnit;
  onLoadEarlier: (tab: PerpsProHistoryTab) => void;
  onRefresh: (tab: PerpsProHistoryTab) => void | Promise<void>;
  scrollHost: 'bottomSheet' | 'screen';
  state: PerpsProHistoryControllerState[PerpsProHistoryTab];
  tab: PerpsProHistoryTab;
}> = React.memo(
  ({
    active,
    amountUnit,
    onLoadEarlier,
    onRefresh,
    scrollHost,
    state,
    tab,
  }) => {
    const handleLoadEarlier = useCallback(
      () => onLoadEarlier(tab),
      [onLoadEarlier, tab],
    );
    const handleRefresh = useCallback(() => onRefresh(tab), [onRefresh, tab]);

    return (
      <PerpsProHistoryList
        active={active}
        amountUnit={amountUnit}
        onLoadEarlier={handleLoadEarlier}
        onRefresh={handleRefresh}
        onRetry={handleRefresh}
        scrollHost={scrollHost}
        state={state}
        tab={tab}
      />
    );
  },
);

PerpsProHistoryPagerPage.displayName = 'PerpsProHistoryPagerPage';

export const PerpsProHistoryPager: React.FC<{
  active?: boolean;
  activeTab: PerpsProHistoryTab;
  amountUnit: PerpsProTradeAmountUnit;
  onChange: (tab: PerpsProHistoryTab) => void;
  onLoadEarlier: (tab: PerpsProHistoryTab) => void;
  onRefresh: (tab: PerpsProHistoryTab) => void | Promise<void>;
  scrollHost?: 'bottomSheet' | 'screen';
  state: PerpsProHistoryControllerState;
}> = ({
  active = true,
  activeTab,
  amountUnit,
  onChange,
  onLoadEarlier,
  onRefresh,
  scrollHost = 'screen',
  state,
}) => {
  const hideFeeTipsPopup = useHideTipsPopup(PERPS_PRO_HISTORY_FEE_TIPS_OWNER);
  const {
    initialIndex,
    pagerRef,
    visualPosition,
    selectTab,
    handlePageScroll,
    handlePageSelected,
    handlePageScrollStateChanged,
  } = useNativePagerController({
    tabs: PERPS_PRO_HISTORY_TABS,
    activeTab,
    active,
    onChange,
    onInteraction: hideFeeTipsPopup,
  });

  const offscreenPageLimit =
    Platform.OS === 'android' ? PERPS_PRO_HISTORY_TABS.length - 1 : undefined;

  return (
    <View
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      pointerEvents={active ? 'auto' : 'none'}
      style={styles.container}>
      <PerpsProHistoryTabs
        activeTab={activeTab}
        onChange={selectTab}
        position={visualPosition}
      />
      <AnimatedPagerView
        initialPage={initialIndex}
        offscreenPageLimit={offscreenPageLimit}
        onPageScroll={handlePageScroll}
        onPageScrollStateChanged={handlePageScrollStateChanged}
        onPageSelected={handlePageSelected}
        ref={pagerRef}
        scrollEnabled={active}
        style={styles.pager}
        testID="perps-pro-history-pager">
        {PERPS_PRO_HISTORY_TABS.map(tab => {
          const pageActive = tab === activeTab && active;
          return (
            <View
              accessibilityElementsHidden={!pageActive}
              collapsable={false}
              importantForAccessibility={
                pageActive ? 'auto' : 'no-hide-descendants'
              }
              key={tab}
              pointerEvents={pageActive ? 'auto' : 'none'}
              style={styles.page}
              testID={`perps-pro-history-page-${tab}`}>
              <PerpsProHistoryPagerPage
                active={pageActive}
                amountUnit={amountUnit}
                onLoadEarlier={onLoadEarlier}
                onRefresh={onRefresh}
                scrollHost={scrollHost}
                state={state[tab]}
                tab={tab}
              />
            </View>
          );
        })}
      </AnimatedPagerView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
});
