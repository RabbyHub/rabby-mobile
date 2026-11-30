import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type PagerView from 'react-native-pager-view';
import type {
  PageScrollStateChangedNativeEvent,
  PagerViewOnPageScrollEvent,
  PagerViewOnPageSelectedEvent,
} from 'react-native-pager-view';
import {
  cancelAnimation,
  runOnJS,
  runOnUI,
  useEvent,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

// Shared by History and Stocks. Native progress and terminal events own the
// presentation; React only observes committed pages and issues commands.
const PAGE_POSITION_EPSILON = 0.001;
const HISTORY_PAGER_TRANSITION_IDLE = 0;
const HISTORY_PAGER_TRANSITION_GESTURE = 1;
const HISTORY_PAGER_TRANSITION_PROGRAMMATIC = 2;
const HISTORY_PAGER_TRANSITION_DIRECT = 3;
type DesiredPage = Readonly<{ epoch: number; position: number }>;
const noop = () => undefined;
const snapPosition = (position: SharedValue<number>, target: number) => {
  'worklet';
  cancelAnimation(position);
  position.value = target;
};

export function useNativePagerController<T extends string>({
  tabs,
  activeTab,
  active,
  onChange,
  onInteraction = noop,
  onSettled = noop,
  animateDistantTabs = false,
}: {
  tabs: readonly T[];
  activeTab: T;
  active: boolean;
  onChange: (tab: T) => void;
  onInteraction?: () => void;
  onSettled?: () => void;
  // The caller must prepare the traversed pages before issuing a distant tap.
  animateDistantTabs?: boolean;
}) {
  const initialIndex = Math.max(0, tabs.indexOf(activeTab));
  const waitForProgrammaticIdle = Platform.OS === 'android';
  const pagerRef = useRef<PagerView>(null);
  const activeRef = useRef(active);
  const activeTabRef = useRef(activeTab);
  const previousActiveRef = useRef(active);
  const observedIndexRef = useRef(initialIndex);
  const latestDesiredRef = useRef<DesiredPage | null>(null);
  const awaitingCommittedTabRef = useRef<T | null>(null);
  const lastHandledEpochRef = useRef(-1);
  const mountedRef = useRef(true);

  const activeState = useSharedValue(active);
  const settledPagePosition = useSharedValue(initialIndex);
  const visualPosition = useSharedValue(initialIndex);
  const pageTransitionEpoch = useSharedValue(0);
  const transitionKind = useSharedValue(HISTORY_PAGER_TRANSITION_IDLE);
  const transitionIdleSeen = useSharedValue(false);
  const transitionProgrammaticMotionSeen = useSharedValue(false);
  const transitionProgressSeen = useSharedValue(false);
  const transitionSelectedPosition = useSharedValue(-1);
  const transitionCandidatePosition = useSharedValue(initialIndex);
  const transitionStartPosition = useSharedValue(initialIndex);
  const transitionTargetPosition = useSharedValue(initialIndex);

  activeRef.current = active;
  activeTabRef.current = activeTab;

  const configureSettledPresentation = useCallback(
    (position: number) => {
      settledPagePosition.value = position;
      transitionKind.value = HISTORY_PAGER_TRANSITION_IDLE;
      transitionIdleSeen.value = false;
      transitionProgrammaticMotionSeen.value = false;
      transitionProgressSeen.value = false;
      transitionSelectedPosition.value = -1;
      transitionCandidatePosition.value = position;
      transitionStartPosition.value = position;
      transitionTargetPosition.value = position;
      snapPosition(visualPosition, position);
    },
    [
      settledPagePosition,
      transitionCandidatePosition,
      transitionIdleSeen,
      transitionKind,
      transitionProgrammaticMotionSeen,
      transitionProgressSeen,
      transitionSelectedPosition,
      transitionStartPosition,
      transitionTargetPosition,
      visualPosition,
    ],
  );

  const commitBusinessPosition = useCallback(
    (position: number) => {
      const tab = tabs[position];
      if (!tab) {
        return;
      }
      // Also release prepared pages when a queued request returns to the
      // already committed tab, which deliberately does not emit onChange.
      onSettled();
      if (tab === activeTabRef.current) {
        if (awaitingCommittedTabRef.current === tab) {
          awaitingCommittedTabRef.current = null;
        }
        return;
      }
      if (awaitingCommittedTabRef.current === tab) {
        return;
      }
      awaitingCommittedTabRef.current = tab;
      onInteraction();
      onChange(tab);
    },
    [onInteraction, onChange, onSettled, tabs],
  );

  const dispatchProgrammaticPageCommand = useCallback(
    (epoch: number, target: number, animated: boolean) => {
      if (
        !mountedRef.current ||
        !activeRef.current ||
        pageTransitionEpoch.value !== epoch
      ) {
        return;
      }
      if (animated) {
        pagerRef.current?.setPage(target);
        return;
      }
      pagerRef.current?.setPageWithoutAnimation(target);
    },
    [pageTransitionEpoch],
  );

  // JS writes to shared values land on the UI runtime asynchronously, while
  // Android's ViewPager2 dispatches selection synchronously inside the native
  // command. Configure the transition on UI first and only then issue the
  // command, so its events can never observe the previous idle state.
  const configureProgrammaticTransitionOnUI = useCallback(
    (epoch: number, target: number, origin: number, animated: boolean) => {
      'worklet';
      if (pageTransitionEpoch.value >= epoch) {
        return;
      }
      pageTransitionEpoch.value = epoch;
      settledPagePosition.value = origin;
      transitionKind.value = animated
        ? HISTORY_PAGER_TRANSITION_PROGRAMMATIC
        : HISTORY_PAGER_TRANSITION_DIRECT;
      transitionIdleSeen.value = false;
      transitionProgrammaticMotionSeen.value = false;
      transitionProgressSeen.value = false;
      transitionSelectedPosition.value = -1;
      transitionCandidatePosition.value = target;
      transitionStartPosition.value = origin;
      transitionTargetPosition.value = target;
      if (!animated) {
        snapPosition(visualPosition, target);
      }
      runOnJS(dispatchProgrammaticPageCommand)(epoch, target, animated);
    },
    [
      dispatchProgrammaticPageCommand,
      pageTransitionEpoch,
      settledPagePosition,
      transitionCandidatePosition,
      transitionIdleSeen,
      transitionKind,
      transitionProgrammaticMotionSeen,
      transitionProgressSeen,
      transitionSelectedPosition,
      transitionStartPosition,
      transitionTargetPosition,
      visualPosition,
    ],
  );

  const startProgrammaticTransition = useCallback(
    (target: number, origin: number) => {
      if (!activeRef.current) {
        return;
      }
      const epoch = pageTransitionEpoch.value + 1;
      const animated = animateDistantTabs || Math.abs(target - origin) === 1;
      latestDesiredRef.current = { epoch, position: target };
      runOnUI(configureProgrammaticTransitionOnUI)(
        epoch,
        target,
        origin,
        animated,
      );
    },
    [
      animateDistantTabs,
      configureProgrammaticTransitionOnUI,
      pageTransitionEpoch,
    ],
  );

  const handleGestureBegan = useCallback(
    (epoch: number, origin: number) => {
      if (
        !mountedRef.current ||
        pageTransitionEpoch.value !== epoch ||
        transitionKind.value !== HISTORY_PAGER_TRANSITION_GESTURE
      ) {
        return;
      }
      const desired = latestDesiredRef.current;
      if (desired && desired.epoch < epoch) {
        latestDesiredRef.current = null;
      }
      observedIndexRef.current = origin;
      onInteraction();
    },
    [onInteraction, pageTransitionEpoch, transitionKind],
  );

  const handleNativeTerminal = useCallback(
    (epoch: number, position: number) => {
      if (
        !mountedRef.current ||
        !activeRef.current ||
        pageTransitionEpoch.value !== epoch ||
        transitionKind.value !== HISTORY_PAGER_TRANSITION_IDLE ||
        epoch <= lastHandledEpochRef.current
      ) {
        return;
      }
      lastHandledEpochRef.current = epoch;
      observedIndexRef.current = position;

      const desired = latestDesiredRef.current;
      if (desired?.epoch === epoch && desired.position !== position) {
        startProgrammaticTransition(desired.position, position);
        return;
      }
      latestDesiredRef.current = null;
      commitBusinessPosition(position);
    },
    [
      commitBusinessPosition,
      pageTransitionEpoch,
      startProgrammaticTransition,
      transitionKind,
    ],
  );

  const finishTransitionOnUI = useCallback(
    (position: number) => {
      'worklet';
      const epoch = pageTransitionEpoch.value;
      snapPosition(visualPosition, position);
      settledPagePosition.value = position;
      transitionCandidatePosition.value = position;
      transitionStartPosition.value = position;
      transitionTargetPosition.value = position;
      transitionIdleSeen.value = false;
      transitionProgrammaticMotionSeen.value = false;
      transitionProgressSeen.value = false;
      transitionSelectedPosition.value = -1;
      transitionKind.value = HISTORY_PAGER_TRANSITION_IDLE;
      runOnJS(handleNativeTerminal)(epoch, position);
    },
    [
      handleNativeTerminal,
      pageTransitionEpoch,
      settledPagePosition,
      transitionCandidatePosition,
      transitionIdleSeen,
      transitionKind,
      transitionProgrammaticMotionSeen,
      transitionProgressSeen,
      transitionSelectedPosition,
      transitionStartPosition,
      transitionTargetPosition,
      visualPosition,
    ],
  );

  const beginGestureOnUI = useCallback(() => {
    'worklet';
    if (
      transitionKind.value === HISTORY_PAGER_TRANSITION_GESTURE &&
      transitionProgressSeen.value
    ) {
      return;
    }
    const origin =
      transitionSelectedPosition.value >= 0
        ? transitionSelectedPosition.value
        : settledPagePosition.value;
    const epoch = pageTransitionEpoch.value + 1;
    pageTransitionEpoch.value = epoch;
    settledPagePosition.value = origin;
    transitionKind.value = HISTORY_PAGER_TRANSITION_GESTURE;
    transitionIdleSeen.value = false;
    transitionProgrammaticMotionSeen.value = false;
    transitionProgressSeen.value = false;
    transitionSelectedPosition.value = -1;
    transitionCandidatePosition.value = origin;
    transitionStartPosition.value = origin;
    transitionTargetPosition.value = origin;
    runOnJS(handleGestureBegan)(epoch, origin);
  }, [
    handleGestureBegan,
    pageTransitionEpoch,
    settledPagePosition,
    transitionCandidatePosition,
    transitionIdleSeen,
    transitionKind,
    transitionProgrammaticMotionSeen,
    transitionProgressSeen,
    transitionSelectedPosition,
    transitionStartPosition,
    transitionTargetPosition,
  ]);

  const selectTab = useCallback(
    (tab: T) => {
      if (!activeRef.current) {
        return;
      }
      const target = tabs.indexOf(tab);
      if (target < 0 || latestDesiredRef.current?.position === target) {
        return;
      }
      onInteraction();

      if (transitionKind.value !== HISTORY_PAGER_TRANSITION_IDLE) {
        latestDesiredRef.current = {
          epoch: pageTransitionEpoch.value,
          position: target,
        };
        return;
      }
      // The UI runtime settles before handleNativeTerminal gets a JS turn.
      // A press in that gap must start from the native page, not the lagging
      // JS observer, otherwise a request back to the old tab can be dropped.
      const settledPosition = Math.max(
        0,
        Math.min(tabs.length - 1, Math.round(settledPagePosition.value)),
      );
      if (target === settledPosition) {
        latestDesiredRef.current = null;
        configureSettledPresentation(target);
        commitBusinessPosition(target);
        return;
      }
      startProgrammaticTransition(target, settledPosition);
    },
    [
      commitBusinessPosition,
      configureSettledPresentation,
      onInteraction,
      pageTransitionEpoch,
      settledPagePosition,
      startProgrammaticTransition,
      transitionKind,
      tabs,
    ],
  );

  const handlePageScrollStateChanged =
    useEvent<PageScrollStateChangedNativeEvent>(
      event => {
        'worklet';
        if (!activeState.value) {
          return;
        }
        if (event.pageScrollState === 'dragging') {
          beginGestureOnUI();
          return;
        }
        if (
          event.pageScrollState === 'settling' &&
          transitionKind.value === HISTORY_PAGER_TRANSITION_PROGRAMMATIC
        ) {
          transitionProgrammaticMotionSeen.value = true;
          return;
        }
        if (
          event.pageScrollState !== 'idle' ||
          transitionKind.value === HISTORY_PAGER_TRANSITION_IDLE
        ) {
          return;
        }
        // A delayed idle from the previous native command can arrive after JS
        // has already issued the next command. Do not let that stale event
        // complete the new transition before the new command has moved.
        if (
          transitionKind.value === HISTORY_PAGER_TRANSITION_PROGRAMMATIC &&
          !transitionProgrammaticMotionSeen.value
        ) {
          return;
        }
        transitionIdleSeen.value = true;
        if (transitionSelectedPosition.value >= 0) {
          const selected = transitionSelectedPosition.value;
          finishTransitionOnUI(selected);
          return;
        }
        if (
          transitionKind.value === HISTORY_PAGER_TRANSITION_GESTURE &&
          transitionCandidatePosition.value === settledPagePosition.value
        ) {
          finishTransitionOnUI(settledPagePosition.value);
        }
      },
      ['onPageScrollStateChanged'],
      true,
    );

  const handlePageSelected = useEvent<PagerViewOnPageSelectedEvent>(
    event => {
      'worklet';
      if (!activeState.value) {
        return;
      }
      const position = Math.max(
        0,
        Math.min(tabs.length - 1, Math.round(event.position)),
      );
      const kind = transitionKind.value;
      if (kind === HISTORY_PAGER_TRANSITION_IDLE) {
        if (position === settledPagePosition.value) {
          return;
        }
        pageTransitionEpoch.value += 1;
        finishTransitionOnUI(position);
        return;
      }
      if (
        (kind === HISTORY_PAGER_TRANSITION_PROGRAMMATIC ||
          kind === HISTORY_PAGER_TRANSITION_DIRECT) &&
        position !== transitionTargetPosition.value
      ) {
        return;
      }
      transitionSelectedPosition.value = position;
      if (kind === HISTORY_PAGER_TRANSITION_DIRECT) {
        finishTransitionOnUI(position);
        return;
      }
      // iOS dispatches a programmatic selection from
      // UIPageViewController's animation completion and may not dispatch a
      // matching scroll-state idle. Android's ViewPager2 can select before
      // settling finishes, so it must still converge on idle.
      if (
        kind === HISTORY_PAGER_TRANSITION_PROGRAMMATIC &&
        !waitForProgrammaticIdle
      ) {
        finishTransitionOnUI(position);
        return;
      }
      if (transitionIdleSeen.value) {
        finishTransitionOnUI(position);
      }
    },
    ['onPageSelected'],
    true,
  );

  const handlePageScroll = useEvent<PagerViewOnPageScrollEvent>(
    event => {
      'worklet';
      if (!activeState.value) {
        return;
      }
      const pagePosition = Math.max(
        0,
        Math.min(tabs.length - 1, event.position + event.offset),
      );
      if (transitionKind.value === HISTORY_PAGER_TRANSITION_IDLE) {
        if (
          Math.abs(pagePosition - settledPagePosition.value) <=
          PAGE_POSITION_EPSILON
        ) {
          return;
        }
        beginGestureOnUI();
      }
      if (transitionKind.value === HISTORY_PAGER_TRANSITION_PROGRAMMATIC) {
        const minimumPosition = Math.min(
          transitionStartPosition.value,
          transitionTargetPosition.value,
        );
        const maximumPosition = Math.max(
          transitionStartPosition.value,
          transitionTargetPosition.value,
        );
        if (
          pagePosition < minimumPosition - PAGE_POSITION_EPSILON ||
          pagePosition > maximumPosition + PAGE_POSITION_EPSILON
        ) {
          return;
        }
        if (
          Math.abs(pagePosition - transitionStartPosition.value) >
          PAGE_POSITION_EPSILON
        ) {
          transitionProgrammaticMotionSeen.value = true;
        }
      }
      transitionProgressSeen.value = true;
      if (transitionKind.value === HISTORY_PAGER_TRANSITION_GESTURE) {
        const settled = settledPagePosition.value;
        const target =
          pagePosition > settled + PAGE_POSITION_EPSILON
            ? Math.min(tabs.length - 1, Math.ceil(pagePosition))
            : pagePosition < settled - PAGE_POSITION_EPSILON
            ? Math.max(0, Math.floor(pagePosition))
            : settled;
        transitionCandidatePosition.value = Math.round(pagePosition);
        transitionTargetPosition.value = target;
      }
      visualPosition.value = pagePosition;
    },
    ['onPageScroll'],
    true,
  );

  useEffect(() => {
    activeState.value = active;
    if (!active) {
      previousActiveRef.current = false;
      latestDesiredRef.current = null;
      awaitingCommittedTabRef.current = null;
      pageTransitionEpoch.value += 1;
      const activeIndex = tabs.indexOf(activeTab);
      observedIndexRef.current = activeIndex;
      configureSettledPresentation(activeIndex);
      return;
    }
    if (!previousActiveRef.current) {
      const activeIndex = tabs.indexOf(activeTab);
      observedIndexRef.current = activeIndex;
      configureSettledPresentation(activeIndex);
      pagerRef.current?.setPageWithoutAnimation(activeIndex);
    }
    previousActiveRef.current = true;
  }, [
    active,
    activeState,
    activeTab,
    configureSettledPresentation,
    pageTransitionEpoch,
    tabs,
  ]);

  useEffect(() => {
    if (!active) {
      return;
    }
    const activeIndex = tabs.indexOf(activeTab);
    const awaitingTab = awaitingCommittedTabRef.current;
    if (awaitingTab) {
      if (awaitingTab === activeTab) {
        awaitingCommittedTabRef.current = null;
      }
      return;
    }
    if (
      transitionKind.value !== HISTORY_PAGER_TRANSITION_IDLE ||
      latestDesiredRef.current
    ) {
      return;
    }
    if (observedIndexRef.current === activeIndex) {
      return;
    }
    pageTransitionEpoch.value += 1;
    observedIndexRef.current = activeIndex;
    configureSettledPresentation(activeIndex);
    pagerRef.current?.setPageWithoutAnimation(activeIndex);
  }, [
    active,
    activeTab,
    configureSettledPresentation,
    pageTransitionEpoch,
    transitionKind,
    tabs,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pageTransitionEpoch.value += 1;
    };
  }, [pageTransitionEpoch]);

  return {
    initialIndex,
    pagerRef,
    visualPosition,
    selectTab,
    handlePageScroll,
    handlePageSelected,
    handlePageScrollStateChanged,
  };
}
