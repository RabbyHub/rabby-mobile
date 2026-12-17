import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CloseBoldSVG from '@/assets2024/icons/common/close-bold-cc.svg';

import { Text } from '@/components/Typography';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { useTheme2024 } from '@/hooks/theme';
import { useEntryFreezeSlowToastEnabled } from '@/store/entryFreezeSlowToast';
import { createGetStyles2024 } from '@/utils/styles';
import {
  getEntryFreezeSlowReport,
  subscribeEntryFreezeSlowReport,
  type EntryFreezeSlowReport,
  type EntryFreezeSurface,
} from '@/utils/entryFreezeDiagnostics';

const SHOW_MS = 4000;
const ANIM_MS = 180;
const HIDDEN_TRANSLATE_Y = 24;

const SURFACE_LABELS: Record<EntryFreezeSurface, string> = {
  screen: 'screen',
  'bottom-sheet': 'sheet',
  modal: 'modal',
};

/**
 * Screens measure the transition from the navigator's explicit transitionStart,
 * so `load` is total minus that precise native transition. Presentation
 * surfaces reveal their body when the opening action starts, so `load` is the
 * content mount clock from that point. `entry` remains the separate
 * completed-open reference recorded by `BottomSheetModal` onChange(0), and
 * `post-entry` is only the part of the load that lands after the opening
 * animation has completed.
 */
const METRIC_LABELS: Record<
  EntryFreezeSurface,
  { load: string; entry: string }
> = {
  screen: {
    load: 'Load (excl. transition)',
    entry: 'Transition',
  },
  'bottom-sheet': {
    load: 'Load (from open)',
    entry: 'Sheet open',
  },
  modal: {
    load: 'Load (from open)',
    entry: 'Modal open',
  },
};

function MetricRow({
  label,
  testID,
  valueMs,
  thresholdMs,
  exceeded = false,
}: {
  label: string;
  testID: string;
  valueMs: number;
  thresholdMs?: number;
  exceeded?: boolean;
}) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.metricRow}>
      <Text style={[styles.metricLabel, exceeded && styles.metricWarning]}>
        {label}
      </Text>
      <View style={styles.metricValues}>
        <Text
          testID={testID}
          style={[styles.metricValue, exceeded && styles.metricWarning]}>
          {valueMs}ms
        </Text>
        {thresholdMs == null ? null : (
          <Text
            style={[styles.metricThreshold, exceeded && styles.metricWarning]}>
            limit {thresholdMs}ms
          </Text>
        )}
      </View>
    </View>
  );
}

export function EntryFreezeSlowToastContent({
  report,
  onClose,
}: {
  report: EntryFreezeSlowReport;
  onClose?: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const surfaceLabel = SURFACE_LABELS[report.surface] || report.surface;
  const metricLabels =
    METRIC_LABELS[report.surface] || METRIC_LABELS['bottom-sheet'];

  return (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>🧪 Entry Freeze: slow white screen</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {report.name} · {surfaceLabel}
          </Text>
        </View>
        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close slow entry toast"
            testID="entry-freeze-slow-close"
            onPress={onClose}
            hitSlop={10}
            style={styles.closeButton}>
            <CloseBoldSVG
              width={14}
              height={14}
              color={colors2024['neutral-title-2']}
            />
          </Pressable>
        ) : null}
      </View>
      <MetricRow
        label="Total white"
        testID="entry-freeze-slow-total"
        valueMs={report.totalMs}
      />
      <MetricRow
        label={metricLabels.load}
        testID="entry-freeze-slow-load"
        valueMs={report.loadMs}
        thresholdMs={report.loadThresholdMs}
        exceeded={report.loadExceeded}
      />
      <MetricRow
        label={metricLabels.entry}
        testID="entry-freeze-slow-entry"
        valueMs={report.entryMs}
      />
      <MetricRow
        label="Post-entry"
        testID="entry-freeze-slow-post-entry"
        valueMs={report.postEntryMs}
        thresholdMs={report.postEntryThresholdMs}
        exceeded={report.postEntryExceeded}
      />
      <Text style={styles.footer}>
        Non-production diagnostic only — hidden in production
      </Text>
    </>
  );
}

/**
 * Non-production diagnostic toast for slow Entry Freeze reveals. Uses
 * Reanimated for the enter/exit motion so it stays visible when the JS thread
 * is the thing that just stalled the screen entry.
 */
export function EntryFreezeSlowToastHost() {
  const insets = useSafeAreaInsets();
  const columnInset = useSystemColumnInset();
  const { styles } = useTheme2024({ getStyle });
  const showSlowToast = useEntryFreezeSlowToastEnabled();
  const [report, setReport] = useState<EntryFreezeSlowReport | null>(() =>
    showSlowToast ? getEntryFreezeSlowReport() : null,
  );
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(HIDDEN_TRANSLATE_Y);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closingRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const hideToast = useCallback(() => {
    if (!report || closingRef.current) {
      return;
    }

    closingRef.current = true;
    clearTimers();
    opacity.value = withTiming(0, { duration: ANIM_MS });
    translateY.value = withTiming(HIDDEN_TRANSLATE_Y, { duration: ANIM_MS });
    unmountTimerRef.current = setTimeout(() => {
      unmountTimerRef.current = null;
      closingRef.current = false;
      setReport(null);
    }, ANIM_MS + 20);
  }, [clearTimers, opacity, report, translateY]);

  useEffect(() => {
    if (!showSlowToast) {
      clearTimers();
      closingRef.current = false;
      setReport(null);
      return;
    }

    return subscribeEntryFreezeSlowReport(() => {
      setReport(getEntryFreezeSlowReport());
    });
  }, [clearTimers, showSlowToast]);

  useEffect(() => {
    if (!report) {
      return;
    }

    closingRef.current = false;
    clearTimers();

    opacity.value = withTiming(1, { duration: ANIM_MS });
    translateY.value = withSpring(0, { damping: 18, stiffness: 260 });

    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      hideToast();
    }, SHOW_MS);

    return () => {
      clearTimers();
    };
  }, [clearTimers, hideToast, opacity, report, translateY]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!isNonProductionDiagnosticsEnabled || !showSlowToast || !report) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      testID="entry-freeze-slow-toast-root"
      style={[
        styles.root,
        {
          paddingBottom: insets.bottom + 12,
          // Keep the toast inside the content column on the Duo outer screen,
          // preserving the 12pt content padding inside the system column.
          paddingLeft: 12 + columnInset.left,
          paddingRight: 12 + columnInset.right,
        },
      ]}>
      <Animated.View
        pointerEvents="box-none"
        testID="entry-freeze-slow-toast"
        style={[styles.toast, animatedStyle]}>
        <EntryFreezeSlowToastContent report={report} onClose={hideToast} />
      </Animated.View>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  root: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 12,
    zIndex: 1000,
    elevation: 1000,
  },
  toast: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-black'],
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  headerRow: {
    marginBottom: 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  title: {
    color: colors2024['neutral-title-2'],
    fontSize: 14,
    fontWeight: '700',
  },
  meta: {
    color: colors2024['neutral-title-2'],
    fontSize: 12,
    opacity: 0.65,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  metricValues: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  metricLabel: {
    color: colors2024['neutral-title-2'],
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.72,
  },
  metricValue: {
    color: colors2024['neutral-title-2'],
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metricThreshold: {
    color: colors2024['neutral-title-2'],
    fontSize: 12,
    fontWeight: '500',
    opacity: 0.55,
  },
  metricWarning: {
    color: colors2024['orange-default'],
    opacity: 1,
  },
  footer: {
    color: colors2024['neutral-title-2'],
    fontSize: 11,
    marginTop: 6,
    opacity: 0.55,
  },
}));
