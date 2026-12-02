import { useLayoutEffect, useMemo } from 'react';
import { Animated } from 'react-native';

import type { PerpsProInfoTab } from '@/core/services/perpsService';
import { PERPS_PRO_INFO_TABS } from './perpsProInfoTabOrder';

export function usePerpsProAndroidPageScroll(tab: PerpsProInfoTab | null) {
  const enabled = tab != null;
  const pages = useMemo(() => {
    if (!enabled) return null;

    const selectedIndex = new Animated.Value(0);
    const createPage = (page: PerpsProInfoTab) => {
      const offset = new Animated.Value(0);
      const index = PERPS_PRO_INFO_TABS.indexOf(page);
      const selected = selectedIndex.interpolate({
        inputRange: [index - 1, index, index + 1],
        outputRange: [0, 1, 0],
        extrapolate: 'clamp',
      });
      return {
        selectedOffset: Animated.multiply(offset, selected),
        onScroll: Animated.event(
          [{ nativeEvent: { contentOffset: { y: offset } } }],
          {
            useNativeDriver: true,
          },
        ),
      };
    };
    // Keep every list attached to the native graph while its page is prepared.
    // Changing tabs selects the measured offset without replaying a JS snapshot.
    const positions = createPage('positions');
    const openOrders = createPage('openOrders');
    const account = createPage('account');
    return {
      selectedIndex,
      scrollY: Animated.add<number>(
        Animated.add(positions.selectedOffset, openOrders.selectedOffset),
        account.selectedOffset,
      ),
      onScroll: {
        positions: positions.onScroll,
        openOrders: openOrders.onScroll,
        account: account.onScroll,
      },
    };
  }, [enabled]);

  useLayoutEffect(() => {
    if (pages && tab)
      pages.selectedIndex.setValue(PERPS_PRO_INFO_TABS.indexOf(tab));
  }, [pages, tab]);

  return pages;
}
