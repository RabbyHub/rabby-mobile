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
import { getHomeBottomBarSpace } from '@/constant/layout';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { useTheme2024 } from '@/hooks/theme';
import { useEntryFreezeEnabled } from '@/store/entryFreeze';
import {
  getLatestHomeTabPerfReport,
  shouldShowHomeTabPerfReport,
  subscribeHomeTabPerfReport,
  type HomeTabPerfMark,
  type HomeTabPerfReport,
} from '@/screens/Home/utils/homeTabPerf';
import { createGetStyles2024 } from '@/utils/styles';

const SHOW_MS = 4500;
const ANIM_MS = 180;
const HIDDEN_TRANSLATE_Y = 24;

function getVisibleHomeTabPerfReport() {
  const report = getLatestHomeTabPerfReport();
  return report && shouldShowHomeTabPerfReport(report) ? report : null;
}

function findMark(report: HomeTabPerfReport, name: string) {
  for (let index = report.marks.length - 1; index >= 0; index -= 1) {
    if (report.marks[index]?.name === name) {
      return report.marks[index];
    }
  }
  return null;
}

function markValue(mark: HomeTabPerfMark | null) {
  return mark ? `${mark.atMs}ms` : null;
}

function getReportTitle(report: HomeTabPerfReport) {
  if (report.kind === 'enter-ongoing') {
    return `Enter Ongoing · ${report.firstMount ? 'first mount' : 'cached'}`;
  }
  if (report.kind === 'leave-ongoing') {
    return `Leave Ongoing → ${report.toTab}`;
  }
  return `${report.fromTab} → ${report.toTab}`;
}

function MetricRow({
  label,
  testID,
  value,
}: {
  label: string;
  testID: string;
  value: string;
}) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.metricRow}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text testID={testID} style={styles.metricValue}>
        {value}
      </Text>
    </View>
  );
}

export function HomeTabPerfToastContent({
  report,
  onClose,
}: {
  report: HomeTabPerfReport;
  onClose?: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const firstFrame = findMark(report, 'first-frame');
  const overlayVisible = findMark(report, 'overlay-visible');
  const ongoingHidden = findMark(report, 'ongoing-hidden');
  const pageCommit = findMark(report, 'page-committed');
  const pagerSettled = findMark(report, 'pager-settled');
  const tabActive = findMark(report, 'tab-active');
  const imageLoaded = findMark(report, 'image-load-end');

  return (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>🧪 Home Tab Perf</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {getReportTitle(report)} · {report.source}
          </Text>
        </View>
        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close home tab perf toast"
            testID="home-tab-perf-close"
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
        label="Total"
        testID="home-tab-perf-total"
        value={`${report.totalMs}ms`}
      />
      {overlayVisible ? (
        <MetricRow
          label="Overlay visible"
          testID="home-tab-perf-overlay"
          value={markValue(overlayVisible)!}
        />
      ) : null}
      {ongoingHidden ? (
        <MetricRow
          label="Ongoing hidden"
          testID="home-tab-perf-hidden"
          value={markValue(ongoingHidden)!}
        />
      ) : null}
      {pageCommit ? (
        <MetricRow
          label="Page mount"
          testID="home-tab-perf-mount"
          value={markValue(pageCommit)!}
        />
      ) : null}
      {pagerSettled ? (
        <MetricRow
          label="Pager settle"
          testID="home-tab-perf-pager"
          value={markValue(pagerSettled)!}
        />
      ) : null}
      {tabActive ? (
        <MetricRow
          label="Tab active"
          testID="home-tab-perf-active"
          value={markValue(tabActive)!}
        />
      ) : null}
      <MetricRow
        label="First frame"
        testID="home-tab-perf-first-frame"
        value={firstFrame ? markValue(firstFrame)! : `${report.totalMs}ms`}
      />
      {imageLoaded ? (
        <MetricRow
          label="Images"
          testID="home-tab-perf-images"
          value={markValue(imageLoaded)!}
        />
      ) : null}
      <MetricRow
        label="Store catch-ups"
        testID="home-tab-perf-scope-catchups"
        value={String(report.scopeCatchUps)}
      />
      <Text style={styles.footer}>
        Non-production only — controlled by the Entry Freeze switch
      </Text>
    </>
  );
}

export function HomeTabPerfToastHost() {
  const insets = useSafeAreaInsets();
  const columnInset = useSystemColumnInset();
  const { styles } = useTheme2024({ getStyle });
  const showPanel = useEntryFreezeEnabled();
  const [report, setReport] = useState<HomeTabPerfReport | null>(() =>
    showPanel ? getVisibleHomeTabPerfReport() : null,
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
    if (!showPanel) {
      clearTimers();
      closingRef.current = false;
      setReport(null);
      return;
    }

    setReport(getVisibleHomeTabPerfReport());
    return subscribeHomeTabPerfReport(() => {
      setReport(getVisibleHomeTabPerfReport());
    });
  }, [clearTimers, showPanel]);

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

  if (!isNonProductionDiagnosticsEnabled || !showPanel || !report) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      testID="home-tab-perf-toast-root"
      style={[
        styles.root,
        {
          paddingBottom: getHomeBottomBarSpace(insets.bottom),
          paddingLeft: 12 + columnInset.left,
          paddingRight: 12 + columnInset.right,
        },
      ]}>
      <Animated.View
        pointerEvents="box-none"
        testID="home-tab-perf-toast"
        style={[styles.toast, animatedStyle]}>
        <HomeTabPerfToastContent report={report} onClose={hideToast} />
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
  footer: {
    color: colors2024['neutral-title-2'],
    fontSize: 11,
    marginTop: 6,
    opacity: 0.55,
  },
}));
