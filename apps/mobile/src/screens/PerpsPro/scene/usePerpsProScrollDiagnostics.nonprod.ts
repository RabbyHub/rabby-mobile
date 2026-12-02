import { useCallback, useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { AppState, PixelRatio, Platform, ToastAndroid } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import {
  runOnJS,
  runOnUI,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';

import { isNonPublicProductionEnv } from '@/constant';
import { BUILD_CHANNEL, BUILD_GIT_INFO } from '@/constant/env';
import { storeApiExpSettingData } from '@/hooks/appSettings';
import {
  getRegressionScenarioRuntimeControlSnapshot,
  subscribeRegressionScenarioRuntimeControl,
} from '@/devtools/regressionScenarios/runtime';
import { claimRegressionScenarioAction } from '@/devtools/regressionScenarios/runtimeStore';
import { logger } from '@/utils/logger';
import { getEffectiveFileLoggingEnabled } from '@/utils/logging/settings';
import {
  appendPerpsProScrollFrame,
  isPerpsProScrollCaptureCommand,
  PERPS_SCROLL_CAPTURE_MS,
  PERPS_SCROLL_COLUMNS,
  type PerpsProPageMetricsObserver,
  type PerpsProScrollBuffer,
  type PerpsProScrollDiagnosticsInput,
} from './perpsProScrollDiagnostics';

type Capture = { id: string; runId: string; region: string; startedAt: number };
const LOG_TAG = '[PerpsProScrollCapture]';

export function usePerpsProScrollDiagnostics({
  controller,
  coordinator,
  geometry,
  layout,
}: PerpsProScrollDiagnosticsInput): PerpsProPageMetricsObserver | undefined {
  const navigation = useNavigation();
  const captureRef = useRef<Capture | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pageMetricsRef = useRef([
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]);
  const layoutRef = useRef(layout);
  const pageMetrics = useSharedValue(pageMetricsRef.current);
  const sceneLayout = useSharedValue<readonly number[]>(layout);
  const buffer = useSharedValue<PerpsProScrollBuffer | null>(null);
  const frameStopRequested = useSharedValue(false);
  const stopRef = useRef<(reason: string) => void>(() => {});
  const stop = useCallback((reason: string, expectedId?: string) => {
    if (expectedId && captureRef.current?.id !== expectedId) {
      return;
    }
    stopRef.current(reason);
  }, []);
  const {
    driverOffset,
    visualOffset,
    sessionActive,
    sessionEpoch,
    sessionTargetIndex,
    touchIntentState,
    touchStartAbsoluteX,
    touchStartAbsoluteY,
    lastAbsoluteY,
  } = coordinator;

  const frame = useFrameCallback(info => {
    const capture = buffer.value;
    if (!capture || frameStopRequested.value) {
      return;
    }
    const index = controller.activeIndex.value;
    const target = controller.targets[index];
    const g = geometry.value;
    const metrics = pageMetrics.value[index] ?? [0, 0, 0];
    let reason: 'timeout' | 'capacity' | null = null;
    // Mutate only this private UI buffer. No subscribers, JS crossings or I/O.
    buffer.modify(current => {
      if (current) {
        reason = appendPerpsProScrollFrame(
          current,
          [
            info.timestamp,
            info.timeSincePreviousFrame ?? 0,
            index,
            controller.epoch.value,
            controller.touchSessionId.value,
            controller.touchIntent.value,
            touchIntentState.value,
            sessionActive.value ? 1 : 0,
            sessionEpoch.value,
            sessionTargetIndex.value,
            touchStartAbsoluteX.value,
            touchStartAbsoluteY.value,
            lastAbsoluteY.value,
            driverOffset.value,
            visualOffset.value,
            target?.offset.value ?? 0,
            target?.maxOffset.value ?? 0,
            g.headerTranslateY,
            g.headerOpacity,
            g.marketTranslateY,
            g.regionAlertTranslateY,
            g.tradeTranslateY,
            g.infoTabsTranslateY,
            ...metrics,
            ...sceneLayout.value,
          ],
          performance.now(),
        );
      }
      return current;
    }, false);
    if (reason) {
      // Prevent another terminal callback if the JS thread is temporarily busy.
      frameStopRequested.value = true;
      runOnJS(stop)(reason, capture.id);
    }
  }, false);

  // Keep stop's JS identity stable without recreating the frame worklet.
  stopRef.current = reason => {
    const capture = captureRef.current;
    if (!capture) {
      return;
    }
    captureRef.current = null;
    clearTimeout(timerRef.current);
    frame.setActive(false);
    const write = (rows: number[][]) => {
      // Bound each log line as well as the entire capture. The existing logger
      // writes these batches and the existing App File Logs page exports them.
      for (let offset = 0; offset < rows.length; offset += 20) {
        logger.info(LOG_TAG, {
          phase: 'frames',
          ...capture,
          offset,
          rows: rows.slice(offset, offset + 20),
        });
      }
      logger.info(LOG_TAG, {
        phase: 'end',
        ...capture,
        reason,
        frameCount: rows.length,
        endedAt: Date.now(),
      });
      void logger.flush().then(
        () =>
          ToastAndroid.show(
            `Perps scroll saved: ${capture.region} (${rows.length} frames)`,
            ToastAndroid.SHORT,
          ),
        () =>
          ToastAndroid.show('Perps scroll log write failed', ToastAndroid.LONG),
      );
    };
    runOnUI(() => {
      const current = buffer.value;
      buffer.value = null;
      runOnJS(write)(current?.id === capture.id ? current.rows : []);
    })();
  };

  useEffect(() => {
    if (layout.every((value, index) => value === layoutRef.current[index])) {
      return;
    }
    layoutRef.current = layout;
    if (captureRef.current) {
      sceneLayout.value = layoutRef.current;
    }
  }, [layout, sceneLayout]);

  const onPageMetrics = useCallback<PerpsProPageMetricsObserver>(
    (index, content, viewport) => {
      const previous = pageMetricsRef.current[index];
      if (!previous || (previous[0] === content && previous[1] === viewport)) {
        return;
      }
      pageMetricsRef.current = pageMetricsRef.current.map((value, i) =>
        i === index ? [content, viewport, previous[2] + 1] : value,
      );
      if (captureRef.current) {
        pageMetrics.value = pageMetricsRef.current;
      }
    },
    [pageMetrics],
  );

  useEffect(() => {
    if (Platform.OS !== 'android' || !isNonPublicProductionEnv) {
      return;
    }
    const reconcile = () => {
      const { enabled, command } =
        getRegressionScenarioRuntimeControlSnapshot();
      const now = Date.now();
      const allowed =
        navigation.isFocused() &&
        AppState.currentState === 'active' &&
        storeApiExpSettingData.getScreenE2EEnabled() &&
        isPerpsProScrollCaptureCommand(enabled, command, now);
      if (!allowed || !command) {
        stop('inactive-or-command-ended');
        return;
      }
      if (captureRef.current?.id === command.commandId) {
        return;
      }
      stop('command-replaced');
      if (!getEffectiveFileLoggingEnabled()) {
        ToastAndroid.show(
          'Enable App File Logs before scroll capture',
          ToastAndroid.LONG,
        );
        return;
      }
      if (
        !claimRegressionScenarioAction(
          command.runId,
          `perps-pro-scroll:${command.commandId}`,
        )
      ) {
        return;
      }
      const capture: Capture = {
        id: command.commandId,
        runId: command.runId,
        region: command.params.region,
        startedAt: now,
      };
      captureRef.current = capture;
      const duration = Math.min(
        PERPS_SCROLL_CAPTURE_MS,
        command.expiresAt - now,
      );
      logger.info(LOG_TAG, {
        phase: 'start',
        ...capture,
        schema: 1,
        durationMs: duration,
        columns: PERPS_SCROLL_COLUMNS,
        model: DeviceInfo.getModel(),
        androidVersion: DeviceInfo.getSystemVersion(),
        version: DeviceInfo.getVersion(),
        build: DeviceInfo.getBuildNumber(),
        commit: BUILD_GIT_INFO.BUILD_GIT_HASH,
        channel: BUILD_CHANNEL,
        pixelRatio: PixelRatio.get(),
        // These are event/command values, not measurements of final native paint.
        geometrySource: 'reanimated-derived',
        offsetSource: 'native-scroll-event',
      });
      pageMetrics.value = pageMetricsRef.current;
      sceneLayout.value = layoutRef.current;
      runOnUI(() => {
        frameStopRequested.value = false;
        buffer.value = {
          id: capture.id,
          deadline: performance.now() + duration,
          rows: [],
        };
      })();
      frame.setActive(true);
      timerRef.current = setTimeout(
        () => stop('timeout', capture.id),
        duration,
      );
      ToastAndroid.show(
        `Perps scroll started: ${capture.region} (30s)`,
        ToastAndroid.SHORT,
      );
    };
    const unsubscribe = subscribeRegressionScenarioRuntimeControl(reconcile);
    const focus = navigation.addListener('focus', reconcile);
    const blur = navigation.addListener('blur', () => stop('blur'));
    const appState = AppState.addEventListener('change', reconcile);
    reconcile();
    return () => {
      unsubscribe();
      focus();
      blur();
      appState.remove();
      stop('unmount');
    };
    // Reanimated's frame control object is stable across renders.
  }, [
    buffer,
    frame,
    frameStopRequested,
    navigation,
    pageMetrics,
    sceneLayout,
    stop,
  ]);

  return Platform.OS === 'android' && isNonPublicProductionEnv
    ? onPageMetrics
    : undefined;
}
