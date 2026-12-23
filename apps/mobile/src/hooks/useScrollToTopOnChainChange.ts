import { useLayoutEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import {
  useScroller,
  useTabNameContext,
  useTabsContext,
} from 'react-native-collapsible-tab-view/src/hooks';
import type { TabName } from 'react-native-collapsible-tab-view/src/types';
import { runOnUI, type SharedValue } from 'react-native-reanimated';
import { useCollapsibleScene } from '@rabby-wallet/rn-collapsible-scene-view';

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

  if (triggerKey !== triggerKeyRef.current) {
    triggerKeyRef.current = triggerKey;
    pendingScrollRef.current = true;
    if (!suspendVisibleAnchor) {
      setSuspendVisibleAnchor(true);
    }
  }

  useLayoutEffect(() => {
    if (!pendingScrollRef.current || !isCurrentTab) {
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
    const timer = setTimeout(() => setSuspendVisibleAnchor(false), 250);
    return () => clearTimeout(timer);
  }, [
    contentInset,
    focusedTab,
    isCurrentTab,
    refMap,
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

/**
 * Scene-hosted variant: the home first floor owns one scroll surface per tab,
 * so a chain change resets the active tab to the scene's resting offset.
 */
export const useSceneScrollToTopOnChainChange = ({
  chain,
  resetKey,
  isCurrentTab,
}: {
  chain: string | null | undefined;
  resetKey?: string | null | undefined;
  isCurrentTab: boolean;
}) => {
  const triggerKey = `${chain ?? ''}\u0000${resetKey ?? ''}`;
  const triggerKeyRef = useRef(triggerKey);
  const pendingScrollRef = useRef(false);
  const [suspendVisibleAnchor, setSuspendVisibleAnchor] = useState(false);
  const { activeTab, scrollToTab } = useCollapsibleScene();

  if (triggerKey !== triggerKeyRef.current) {
    triggerKeyRef.current = triggerKey;
    pendingScrollRef.current = true;
    if (!suspendVisibleAnchor) {
      setSuspendVisibleAnchor(true);
    }
  }

  useLayoutEffect(() => {
    if (!pendingScrollRef.current || !isCurrentTab) {
      return;
    }
    scrollToTab(activeTab, 0, false);

    if (!suspendVisibleAnchor) {
      pendingScrollRef.current = false;
      return;
    }
    // Restore anchoring after the projection settles, then correct its offset
    // in the next layout effect, after Fabric's native anchor adjustment.
    const timer = setTimeout(() => setSuspendVisibleAnchor(false), 250);
    return () => clearTimeout(timer);
  }, [activeTab, isCurrentTab, scrollToTab, suspendVisibleAnchor, triggerKey]);

  return suspendVisibleAnchor;
};
