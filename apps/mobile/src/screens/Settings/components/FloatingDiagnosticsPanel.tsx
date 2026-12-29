import React from 'react';
import { View } from 'react-native';
import { svsLayout } from '@/hooks/useAppLayout';
import Animated, {
  makeMutable,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { useAutoLockCountDown } from './LockAbout';
import { colord } from 'colord';
import { NEED_DEVSETTINGBLOCKS } from '@/constant';
import { useFloatingView } from '@/hooks/appSettings';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { RcIconLogo } from '@/assets/icons/common';
import { Text, AnimateableText } from '@/components/Typography';
import {
  getModalGateDebugSnapshot,
  subscribeModalGateDebugSnapshot,
} from '@/utils/modalGate';
import type { ModalGateDebugSnapshot } from '@/utils/modalGate';
import {
  bindKeyringEvent,
  isKeyringUnlockedSnapshot,
} from '@/core/serviceApi/keyring';

const modalDebugCount = makeMutable(0);
const modalDebugSummary = makeMutable('No blocking modals');
const modalDebugDetails = makeMutable('none');

const HANDLE_SIZE = 60;

function getPanelWidth() {
  'worklet';

  return 320;
}
const PANEL_HEIGHT_MODAL_ONLY = 132;
const PANEL_HEIGHT_FULL = 156;
const UNLOCK_STATUS_BAR_WIDTH = 168;
const UNLOCK_STATUS_BAR_HEIGHT = 36;
const UNLOCK_STATUS_BAR_EDGE_PADDING = 12;
const VERTICAL_EDGE_PADDING = 40;
const HORIZONTAL_EDGE_PADDING = 0;
const SIDE_LEFT = 0;
const SIDE_RIGHT = 1;
const MODAL_SUMMARY_TEXT_MUTED_COLOR = colord('#ffffff')
  .alpha(0.74)
  .toRgbString();

function syncModalDebugSnapshot(snapshot: ModalGateDebugSnapshot) {
  const visibleBlockingModalCount = snapshot.visibleBlockingModalCount;
  const visibleBlockingModalIds = snapshot.visibleBlockingModalIds;

  modalDebugCount.value = visibleBlockingModalCount;
  modalDebugSummary.value = visibleBlockingModalCount
    ? `${visibleBlockingModalCount} blocking modal${
        visibleBlockingModalCount > 1 ? 's' : ''
      }`
    : 'No blocking modals';
  modalDebugDetails.value = visibleBlockingModalIds.length
    ? visibleBlockingModalIds.join('\n')
    : 'none';
}

function clamp(val: number, min: number, max: number) {
  'worklet';

  return Math.min(Math.max(val, min), max);
}

function getMinHandleTop() {
  'worklet';

  return VERTICAL_EDGE_PADDING;
}

function getMaxHandleTop() {
  'worklet';

  return svsLayout.winLayout.value.height - VERTICAL_EDGE_PADDING - HANDLE_SIZE;
}

function getHandleOffsetY(handleTop: number, panelHeight: number) {
  'worklet';

  if (panelHeight <= HANDLE_SIZE) {
    return 0;
  }

  const min = getMinHandleTop();
  const max = getMaxHandleTop();
  const ratio =
    max === min ? 0 : (clamp(handleTop, min, max) - min) / (max - min);

  return ratio * (panelHeight - HANDLE_SIZE);
}

function getCollapsedHandleLeft(side: number) {
  'worklet';

  return side === SIDE_LEFT
    ? HORIZONTAL_EDGE_PADDING
    : svsLayout.winLayout.value.width - HANDLE_SIZE - HORIZONTAL_EDGE_PADDING;
}

function getExpandedPanelLeft(side: number) {
  'worklet';

  return side === SIDE_LEFT
    ? HORIZONTAL_EDGE_PADDING
    : svsLayout.winLayout.value.width -
        getPanelWidth() -
        HORIZONTAL_EDGE_PADDING;
}

function getExpandedHandleLeft(side: number) {
  'worklet';

  return side === SIDE_LEFT ? getPanelWidth() - HANDLE_SIZE : 0;
}

function getDockSideByHandleLeft(handleLeft: number) {
  'worklet';

  return handleLeft + HANDLE_SIZE / 2 < svsLayout.winLayout.value.width / 2
    ? SIDE_LEFT
    : SIDE_RIGHT;
}

function getPanelHeight(options: { showAutoLockCountdown: boolean }) {
  if (options.showAutoLockCountdown) {
    return PANEL_HEIGHT_FULL;
  }

  return PANEL_HEIGHT_MODAL_ONLY;
}

type FloatingDiagnosticsPanelState = Pick<
  ReturnType<typeof useFloatingView>,
  'collapsed' | 'toggleCollapsed' | 'showAutoLockCountdown'
>;

export function FloatingDiagnosticsPanel() {
  const floatingView = useFloatingView();

  if (!NEED_DEVSETTINGBLOCKS || !floatingView.shouldShow) {
    return null;
  }

  return (
    <>
      {floatingView.showAutoLockCountdown && (
        <FloatingDiagnosticsPanelContent floatingView={floatingView} />
      )}
      {floatingView.showUnlockStatusBar && <FloatingUnlockStatusBar />}
    </>
  );
}

function useKeyringUnlockStatus() {
  const [isUnlocked, setIsUnlocked] = React.useState(() =>
    isKeyringUnlockedSnapshot(),
  );

  React.useEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];

    const syncUnlockStatus = () => {
      if (!disposed) {
        setIsUnlocked(isKeyringUnlockedSnapshot());
      }
    };

    syncUnlockStatus();

    void Promise.all([
      bindKeyringEvent('lock', syncUnlockStatus),
      bindKeyringEvent('unlock', syncUnlockStatus),
    ])
      .then(nextCleanups => {
        if (disposed) {
          nextCleanups.forEach(cleanup => cleanup());
          return;
        }

        cleanups.push(...nextCleanups);
        syncUnlockStatus();
      })
      .catch(console.error);

    return () => {
      disposed = true;
      cleanups.forEach(cleanup => cleanup());
    };
  }, []);

  return isUnlocked;
}

function FloatingUnlockStatusBar() {
  const { styles } = useTheme2024({
    getStyle: getFloatingDiagnosticsPanelStyles,
  });
  const isUnlocked = useKeyringUnlockStatus();

  const positionLeft = useSharedValue(
    Math.max(
      UNLOCK_STATUS_BAR_EDGE_PADDING,
      svsLayout.winLayout.value.width -
        UNLOCK_STATUS_BAR_WIDTH -
        UNLOCK_STATUS_BAR_EDGE_PADDING,
    ),
  );
  const positionTop = useSharedValue(96);
  const dragStartLeft = useSharedValue(positionLeft.value);
  const dragStartTop = useSharedValue(positionTop.value);

  const statusBarAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: positionLeft.value },
        { translateY: positionTop.value },
      ],
    };
  });

  const panGesture = React.useMemo(() => {
    return Gesture.Pan()
      .minDistance(4)
      .onStart(() => {
        dragStartLeft.value = positionLeft.value;
        dragStartTop.value = positionTop.value;
      })
      .onUpdate(event => {
        positionLeft.value = clamp(
          dragStartLeft.value + event.translationX,
          UNLOCK_STATUS_BAR_EDGE_PADDING,
          svsLayout.winLayout.value.width -
            UNLOCK_STATUS_BAR_WIDTH -
            UNLOCK_STATUS_BAR_EDGE_PADDING,
        );
        positionTop.value = clamp(
          dragStartTop.value + event.translationY,
          UNLOCK_STATUS_BAR_EDGE_PADDING,
          svsLayout.winLayout.value.height -
            UNLOCK_STATUS_BAR_HEIGHT -
            UNLOCK_STATUS_BAR_EDGE_PADDING,
        );
      });
  }, [dragStartLeft, dragStartTop, positionLeft, positionTop]);

  return (
    <View pointerEvents="box-none" style={styles.unlockStatusPortal}>
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.unlockStatusBar,
            isUnlocked
              ? styles.unlockStatusBarUnlocked
              : styles.unlockStatusBarLocked,
            statusBarAnimatedStyle,
          ]}>
          <View
            style={[
              styles.unlockStatusDot,
              isUnlocked
                ? styles.unlockStatusDotUnlocked
                : styles.unlockStatusDotLocked,
            ]}
          />
          <Text style={styles.unlockStatusText}>
            {isUnlocked ? 'Unlocked' : 'Locked'}
          </Text>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function FloatingDiagnosticsPanelContent({
  floatingView,
}: {
  floatingView: FloatingDiagnosticsPanelState;
}) {
  const { styles } = useTheme2024({
    getStyle: getFloatingDiagnosticsPanelStyles,
  });
  const { devNeedCountdown, countdownTextStyles, countdownTextProps } =
    useAutoLockCountDown();
  const { collapsed, toggleCollapsed, showAutoLockCountdown } = floatingView;

  const dockSide = useSharedValue(SIDE_RIGHT);
  const isDragging = useSharedValue(0);
  const handleTop = useSharedValue(120);
  const dragHandleLeft = useSharedValue(getCollapsedHandleLeft(dockSide.value));
  const dragHandleTop = useSharedValue(handleTop.value);
  const dragStartLeft = useSharedValue(dragHandleLeft.value);
  const dragStartTop = useSharedValue(handleTop.value);

  const panelHeight = React.useMemo(() => {
    if (collapsed) {
      return HANDLE_SIZE;
    }

    return getPanelHeight({
      showAutoLockCountdown,
    });
  }, [collapsed, showAutoLockCountdown]);

  const handleToggleCollapsed = React.useCallback(() => {
    toggleCollapsed();
  }, [toggleCollapsed]);

  const rootAnimatedStyles = useAnimatedStyle(() => {
    if (isDragging.value) {
      return {
        left: dragHandleLeft.value,
        top: dragHandleTop.value,
        width: HANDLE_SIZE,
        height: HANDLE_SIZE,
      };
    }

    if (collapsed) {
      return {
        left: getCollapsedHandleLeft(dockSide.value),
        top: handleTop.value,
        width: HANDLE_SIZE,
        height: HANDLE_SIZE,
      };
    }

    const nextPanelTop = clamp(
      handleTop.value - getHandleOffsetY(handleTop.value, panelHeight),
      getMinHandleTop(),
      svsLayout.winLayout.value.height - VERTICAL_EDGE_PADDING - panelHeight,
    );

    return {
      left: getExpandedPanelLeft(dockSide.value),
      top: nextPanelTop,
      width: getPanelWidth(),
      height: panelHeight,
    };
  }, [collapsed, panelHeight]);

  const handleAnimatedStyles = useAnimatedStyle(() => {
    if (isDragging.value || collapsed) {
      return {
        left: 0,
        top: 0,
      };
    }

    return {
      left: getExpandedHandleLeft(dockSide.value),
      top: getHandleOffsetY(handleTop.value, panelHeight),
    };
  }, [collapsed, panelHeight]);

  const panelBodyAnimatedStyles = useAnimatedStyle(() => {
    const hidden = collapsed || !!isDragging.value;

    return {
      opacity: hidden ? 0 : 1,
      width: hidden ? 0 : getPanelWidth() - HANDLE_SIZE,
      left: dockSide.value === SIDE_LEFT ? 0 : HANDLE_SIZE,
    };
  }, [collapsed]);

  const modalSummaryTextProps = useAnimatedProps(() => {
    return {
      text: modalDebugSummary.value,
    };
  });

  const modalSummaryTextStyles = useAnimatedStyle(() => {
    return {
      color: modalDebugCount.value ? '#FFB648' : MODAL_SUMMARY_TEXT_MUTED_COLOR,
    };
  });

  const modalDetailTextProps = useAnimatedProps(() => {
    return {
      text: modalDebugDetails.value,
    };
  });

  const modalBadgeWrapStyles = useAnimatedStyle(() => {
    return {
      opacity: modalDebugCount.value > 0 ? 1 : 0,
      transform: [{ scale: modalDebugCount.value > 0 ? 1 : 0.8 }],
    };
  });

  const modalBadgeTextProps = useAnimatedProps(() => {
    return {
      text: `${modalDebugCount.value}`,
    };
  });

  const handleChromeAnimatedStyles = useAnimatedStyle(() => {
    const activeSide = isDragging.value
      ? getDockSideByHandleLeft(dragHandleLeft.value)
      : dockSide.value;

    return {
      borderTopLeftRadius: activeSide === SIDE_LEFT ? 0 : HANDLE_SIZE / 2,
      borderBottomLeftRadius: activeSide === SIDE_LEFT ? 0 : HANDLE_SIZE / 2,
      borderTopRightRadius: activeSide === SIDE_RIGHT ? 0 : HANDLE_SIZE / 2,
      borderBottomRightRadius: activeSide === SIDE_RIGHT ? 0 : HANDLE_SIZE / 2,
      borderCurve: 'continuous',
    };
  });

  const badgePositionAnimatedStyles = useAnimatedStyle(() => {
    const activeSide = isDragging.value
      ? getDockSideByHandleLeft(dragHandleLeft.value)
      : dockSide.value;

    return activeSide === SIDE_LEFT
      ? {
          left: undefined,
          right: 4,
        }
      : {
          left: 4,
          right: undefined,
        };
  });

  const panelChromeAnimatedStyles = useAnimatedStyle(() => {
    const activeSide = dockSide.value;

    return {
      borderColor: modalDebugCount.value
        ? 'rgba(255, 182, 72, 0.28)'
        : 'transparent',
      borderTopLeftRadius: activeSide === SIDE_LEFT ? 12 : 0,
      borderBottomLeftRadius: activeSide === SIDE_LEFT ? 12 : 0,
      borderTopRightRadius: activeSide === SIDE_RIGHT ? 12 : 0,
      borderBottomRightRadius: activeSide === SIDE_RIGHT ? 12 : 0,
      borderCurve: 'continuous',
    };
  });

  const composedGesture = React.useMemo(() => {
    const tap = Gesture.Tap()
      .maxDistance(8)
      .onEnd((_event, success) => {
        if (!success) {
          return;
        }

        runOnJS(handleToggleCollapsed)();
      });

    const pan = Gesture.Pan()
      .minDistance(4)
      .onStart(() => {
        const currentHandleLeft = collapsed
          ? getCollapsedHandleLeft(dockSide.value)
          : getExpandedPanelLeft(dockSide.value) +
            getExpandedHandleLeft(dockSide.value);

        dragStartLeft.value = currentHandleLeft;
        dragStartTop.value = handleTop.value;
        dragHandleLeft.value = currentHandleLeft;
        dragHandleTop.value = handleTop.value;
        isDragging.value = 1;
      })
      .onUpdate(event => {
        dragHandleLeft.value = clamp(
          dragStartLeft.value + event.translationX,
          HORIZONTAL_EDGE_PADDING,
          svsLayout.winLayout.value.width -
            HANDLE_SIZE -
            HORIZONTAL_EDGE_PADDING,
        );
        dragHandleTop.value = clamp(
          dragStartTop.value + event.translationY,
          getMinHandleTop(),
          getMaxHandleTop(),
        );
      })
      .onEnd(() => {
        handleTop.value = dragHandleTop.value;
        dockSide.value =
          dragHandleLeft.value + HANDLE_SIZE / 2 <
          svsLayout.winLayout.value.width / 2
            ? SIDE_LEFT
            : SIDE_RIGHT;
        isDragging.value = 0;
      })
      .onFinalize(() => {
        isDragging.value = 0;
      });

    return Gesture.Race(pan, tap);
  }, [
    collapsed,
    dockSide,
    dragHandleLeft,
    dragHandleTop,
    dragStartLeft,
    dragStartTop,
    handleToggleCollapsed,
    handleTop,
    isDragging,
  ]);

  React.useEffect(() => {
    syncModalDebugSnapshot(getModalGateDebugSnapshot());

    const unsubscribe = subscribeModalGateDebugSnapshot(snapshot => {
      syncModalDebugSnapshot(snapshot);
    });

    return unsubscribe;
  }, []);

  React.useEffect(() => {
    const minTop = getMinHandleTop();
    const maxTop = getMaxHandleTop();

    handleTop.value = Math.min(Math.max(handleTop.value, minTop), maxTop);
  }, [handleTop]);

  return (
    <View pointerEvents="box-none" style={styles.portal}>
      <Animated.View style={[styles.container, rootAnimatedStyles]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.panelBody,
            panelBodyAnimatedStyles,
            panelChromeAnimatedStyles,
          ]}>
          {showAutoLockCountdown && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {devNeedCountdown ? 'Auto Lock after' : 'Auto Lock'}
              </Text>
              <AnimateableText
                animatedProps={countdownTextProps}
                style={countdownTextStyles}
              />
            </View>
          )}

          <View
            style={[
              styles.panelBlock,
              showAutoLockCountdown && styles.panelBlockGap,
            ]}>
            <View style={styles.row}>
              <Text style={styles.label}>Blocking Modals</Text>
              <AnimateableText
                animatedProps={modalSummaryTextProps}
                style={[styles.summaryText, modalSummaryTextStyles]}
              />
            </View>
            <AnimateableText
              animatedProps={modalDetailTextProps}
              style={styles.detailText}
            />
          </View>
        </Animated.View>

        <GestureDetector gesture={composedGesture}>
          <Animated.View
            style={[
              styles.handle,
              handleAnimatedStyles,
              handleChromeAnimatedStyles,
            ]}>
            <RcIconLogo width={48} height={48} />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.badge,
                modalBadgeWrapStyles,
                badgePositionAnimatedStyles,
              ]}>
              <AnimateableText
                animatedProps={modalBadgeTextProps}
                style={styles.badgeText}
              />
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

const getFloatingDiagnosticsPanelStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      portal: {
        position: 'absolute',
        inset: 0,
        zIndex: 999,
      },
      unlockStatusPortal: {
        position: 'absolute',
        inset: 0,
        zIndex: 1000,
      },
      container: {
        position: 'absolute',
        backgroundColor: 'transparent',
      },
      unlockStatusBar: {
        position: 'absolute',
        left: 0,
        top: 0,
        width: UNLOCK_STATUS_BAR_WIDTH,
        height: UNLOCK_STATUS_BAR_HEIGHT,
        borderRadius: 18,
        borderCurve: 'continuous',
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        shadowColor: '#000000',
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: {
          width: 0,
          height: 4,
        },
        elevation: 8,
      },
      unlockStatusBarUnlocked: {
        backgroundColor: colord('#0F172A').alpha(0.84).toRgbString(),
        borderColor: colord('#37D67A').alpha(0.42).toRgbString(),
      },
      unlockStatusBarLocked: {
        backgroundColor: colord('#0F172A').alpha(0.84).toRgbString(),
        borderColor: colord('#FFB648').alpha(0.48).toRgbString(),
      },
      unlockStatusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        borderCurve: 'continuous',
      },
      unlockStatusDotUnlocked: {
        backgroundColor: '#37D67A',
      },
      unlockStatusDotLocked: {
        backgroundColor: '#FFB648',
      },
      unlockStatusText: {
        color: '#FFFFFF',
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '700',
      },
      handle: {
        position: 'absolute',
        width: HANDLE_SIZE,
        height: HANDLE_SIZE,
        borderRadius: HANDLE_SIZE / 2,
        borderCurve: 'continuous',
        opacity: 0.94,
        backgroundColor: colors['blue-default'],
        justifyContent: 'center',
        alignItems: 'center',
      },
      panelBody: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        backgroundColor: colord('#000000').alpha(0.56).toRgbString(),
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: 14,
        paddingVertical: 10,
        overflow: 'hidden',
      },
      label: {
        color: colord('#ffffff').alpha(0.82).toRgbString(),
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '500',
      },
      row: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      },
      panelBlock: {
        width: '100%',
      },
      panelBlockGap: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: colord('#ffffff').alpha(0.12).toRgbString(),
      },
      summaryText: {
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '500',
      },
      detailText: {
        marginTop: 6,
        color: colord('#ffffff').alpha(0.72).toRgbString(),
        fontSize: 12,
        lineHeight: 16,
      },
      badge: {
        position: 'absolute',
        top: 6,
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        borderCurve: 'continuous',
        paddingHorizontal: 6,
        backgroundColor: '#FFB648',
        justifyContent: 'center',
        alignItems: 'center',
      },
      badgeText: {
        color: '#111827',
        fontSize: 11,
        lineHeight: 14,
        fontWeight: '700',
      },
    };
  },
);
