import PerpsProHistoryEmptyIllustration from '@/assets2024/icons/perps/PerpsProHistoryEmpty.svg';
import PerpsProHistoryEmptyDarkIllustration from '@/assets2024/icons/perps/PerpsProHistoryEmptyDark.svg';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { PERPS_PRO_FONT_FAMILY } from '@/screens/PerpsPro/components/common/perpsProVisual';
import { createGetStylesTurbo } from '@/utils/styles';

export const PerpsProHistorySkeleton = () => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View accessibilityLabel="Loading history" style={styles.skeletonList}>
      {[0, 1, 2, 3, 4].map(index => (
        <View key={index} style={styles.skeletonRow}>
          <View style={styles.skeletonHeader}>
            <View style={styles.skeletonTitle} />
            <View style={styles.skeletonBadge} />
          </View>
          <View style={styles.skeletonLine} />
          <View style={styles.skeletonLineShort} />
        </View>
      ))}
    </View>
  );
};

export const PerpsProHistoryEmpty = () => {
  const { isLight, styles } = useThemeTurbo({ getStyle });
  const Illustration = isLight
    ? PerpsProHistoryEmptyIllustration
    : PerpsProHistoryEmptyDarkIllustration;
  const { t } = useTranslation();
  return (
    <View style={styles.empty} testID="perps-pro-history-empty">
      <Illustration
        accessible={false}
        height={126}
        testID="perps-pro-history-empty-illustration"
        width={163}
      />
      <Text style={styles.emptyMessage}>
        {t('page.perps.pro.history.noHistory')}
      </Text>
    </View>
  );
};

export const PerpsProHistoryError: React.FC<{
  onRetry: () => void;
}> = ({ onRetry }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  return (
    <View style={styles.center}>
      <Text style={styles.message}>
        {t('page.perps.pro.history.loadFailed')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [
          styles.retryButton,
          pressed && styles.buttonPressed,
        ]}>
        <Text style={styles.retryText}>{t('page.perps.pro.common.retry')}</Text>
      </Pressable>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  skeletonList: {
    paddingTop: 12,
    flex: 1,
    gap: 8,
  },
  skeletonRow: {
    backgroundColor: colorsTurbo['neutral-card-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  skeletonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  skeletonTitle: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 4,
    borderCurve: 'continuous',
    height: 20,
    width: 112,
  },
  skeletonBadge: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 4,
    borderCurve: 'continuous',
    height: 20,
    width: 64,
  },
  skeletonLine: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 3,
    borderCurve: 'continuous',
    height: 14,
    width: '100%',
  },
  skeletonLineShort: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 3,
    borderCurve: 'continuous',
    height: 14,
    width: '72%',
  },
  center: {
    alignItems: 'center',
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    minHeight: 280,
    paddingHorizontal: 32,
  },
  message: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  retryButton: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
    height: 36,
    justifyContent: 'center',
    minWidth: 88,
    paddingHorizontal: 16,
  },
  buttonPressed: {
    opacity: 0.6,
  },
  retryText: {
    color: colorsTurbo['blue-default'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  empty: {
    alignItems: 'center',
    flex: 1,
    paddingTop: 188,
  },
  emptyMessage: {
    color: colorsTurbo['neutral-info'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 12,
    textAlign: 'center',
  },
}));
