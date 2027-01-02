import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  useScroller,
  useTabNameContext,
  useTabsContext,
} from 'react-native-collapsible-tab-view/src/hooks';
import type { TabName } from 'react-native-collapsible-tab-view/src/types';
import { runOnUI, type SharedValue } from 'react-native-reanimated';

const resetTabScrollState = (
  tabNameValue: TabName,
  tabNamesSv?: SharedValue<TabName[]>,
  scrollYSv?: SharedValue<number[]>,
  scrollYCurrentSv?: SharedValue<number>,
  focusedTabSv?: SharedValue<TabName>,
) => {
  'worklet';
  if (tabNamesSv && scrollYSv) {
    const tabIndex = tabNamesSv.value.indexOf(tabNameValue);
    if (tabIndex >= 0 && scrollYSv.value[tabIndex] !== 0) {
      const next = scrollYSv.value.slice();
      next[tabIndex] = 0;
      scrollYSv.value = next;
    }
  }
  if (
    scrollYCurrentSv &&
    (!focusedTabSv || focusedTabSv.value === tabNameValue) &&
    scrollYCurrentSv.value !== 0
  ) {
    scrollYCurrentSv.value = 0;
  }
};

export const useScrollToTopOnChainChange = ({
  chain,
  resetKey,
  isCurrentTab,
}: {
  chain: string | null | undefined;
  /** 除切链外同样需要重置滚动偏移与锚点的键（如切地址作用域或首屏加载落定） */
  resetKey?: string | null | undefined;
  isCurrentTab: boolean;
}) => {
  const triggerKey = `${chain ?? ''}\u0000${resetKey ?? ''}`;
  const triggerKeyRef = useRef(triggerKey);
  const pendingScrollRef = useRef(false);
  const [suspendVisibleAnchor, setSuspendVisibleAnchor] = useState(false);
  const tabName = useTabNameContext();
  const {
    refMap,
    contentInset,
    scrollY,
    scrollYCurrent,
    tabNames,
    focusedTab,
  } = useTabsContext();
  const scrollTo = useScroller();
  const navigation = useNavigation();
  // Bumped on refocus to run a reset that was held while the screen was covered.
  const [refocusCount, setRefocusCount] = useState(0);

  const anchorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribeBlur = navigation.addListener('blur', () => {
      // `isCurrentTab` may stay true for a while after the blur, so stop a
      // reset that is already in progress here. It stays pending, and the
      // refocus reruns it.
      if (anchorTimerRef.current !== null) {
        clearTimeout(anchorTimerRef.current);
        anchorTimerRef.current = null;
      }
    });
    const unsubscribeFocus = navigation.addListener('focus', () => {
      // A tab that is not current runs its reset when it becomes current.
      if (pendingScrollRef.current && isCurrentTab) {
        setRefocusCount(count => count + 1);
      }
    });
    return () => {
      unsubscribeBlur();
      unsubscribeFocus();
    };
  }, [isCurrentTab, navigation]);

  if (triggerKey !== triggerKeyRef.current) {
    triggerKeyRef.current = triggerKey;
    pendingScrollRef.current = true;
    if (!suspendVisibleAnchor) {
      setSuspendVisibleAnchor(true);
    }
  }

  useLayoutEffect(() => {
    // `isCurrentTab` can follow a deferred blur, so also ask the navigator: a
    // covered screen holds the reset until it is focused again.
    if (!pendingScrollRef.current || !isCurrentTab || !navigation.isFocused()) {
      return;
    }
    if (scrollY || scrollYCurrent) {
      runOnUI(resetTabScrollState)(
        tabName,
        tabNames,
        scrollY,
        scrollYCurrent,
        focusedTab,
      );
    }
    const target = refMap[tabName];
    const list = target?.current as
      | { getScrollResponder?: () => ScrollView | null | undefined }
      | null
      | undefined;
    const responder = list?.getScrollResponder?.();
    if (responder?.scrollTo) {
      // Use the applied inset, including zero, to preserve the resting gap.
      const inset =
        responder.props?.contentInset?.top ?? contentInset?.value ?? 0;
      responder.scrollTo({ x: 0, y: -inset, animated: false });
    } else {
      runOnUI(scrollTo)(target, 0, 0, false, '[useScrollToTopOnChainChange]');
    }

    if (!suspendVisibleAnchor) {
      pendingScrollRef.current = false;
      return;
    }

    // Restore anchoring after the projection settles, then correct its offset
    // in the next layout effect, after Fabric's native anchor adjustment.
    const timer = setTimeout(() => {
      anchorTimerRef.current = null;
      setSuspendVisibleAnchor(false);
    }, 250);
    anchorTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (anchorTimerRef.current === timer) {
        anchorTimerRef.current = null;
      }
    };
  }, [
    contentInset,
    focusedTab,
    isCurrentTab,
    navigation,
    refMap,
    refocusCount,
    scrollTo,
    scrollY,
    scrollYCurrent,
    suspendVisibleAnchor,
    tabName,
    tabNames,
    triggerKey,
  ]);

  return suspendVisibleAnchor;
};
