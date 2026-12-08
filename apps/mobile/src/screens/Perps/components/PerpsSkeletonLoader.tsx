import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Skeleton } from '@rneui/themed';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Text } from '@/components/Typography';

const linearStyle = StyleSheet.create({
  gradient: {
    height: '100%' as const,
  },
});

export const PerpsSkeletonGradient = () => {
  return (
    <LinearGradient
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={linearStyle.gradient}
      colors={[
        'rgba(190,190,190,.2)',
        'rgba(129,129,129,.24)',
        'rgba(190,190,190,.2)',
      ]}
    />
  );
};

export const PerpsPositionSkeletonLoader: React.FC = () => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <View style={styles.positionSection}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {t('page.perpsDetail.PerpsPosition.title')}
        </Text>
      </View>
      <View style={styles.list}>
        {new Array(6).fill(0).map((_, index) => (
          <View key={index} style={styles.marketItemFromDetail}>
            <View style={styles.marketItemLeft}>
              <Skeleton
                animation="wave"
                width={100}
                height={20}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={styles.skeleton}
              />
            </View>
            <View style={styles.marketItemRight}>
              <Skeleton
                animation="wave"
                width={80}
                height={20}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={styles.skeleton}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

export const PerpsSkeletonLoader: React.FC = () => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <View style={styles.container}>
      {/* Account Card Skeleton */}
      <View style={styles.accountCard}>
        <View style={styles.accountStatsRow}>
          <Skeleton
            animation="wave"
            width={120}
            height={36}
            LinearGradientComponent={PerpsSkeletonGradient}
            style={styles.skeleton}
          />
          <Skeleton
            animation="wave"
            height={36}
            width={100}
            LinearGradientComponent={PerpsSkeletonGradient}
            style={styles.skeleton}
          />
        </View>
        <Skeleton
          animation="wave"
          width={80}
          height={18}
          LinearGradientComponent={PerpsSkeletonGradient}
          style={styles.skeleton}
        />
      </View>

      {/* Position Section Skeleton */}
      <View style={styles.positionSection}>
        <Skeleton
          animation="wave"
          width={100}
          height={18}
          LinearGradientComponent={PerpsSkeletonGradient}
          style={[styles.skeleton, styles.sectionTitle]}
        />
        <View style={styles.marketItem}>
          <View style={styles.marketItemLeft}>
            <Skeleton
              animation="wave"
              circle
              width={36}
              height={36}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={[styles.skeleton, styles.marketIcon]}
            />
            <View style={styles.marketItemInfo}>
              <Skeleton
                animation="wave"
                width={80}
                height={16}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={[styles.skeleton, styles.marketName]}
              />
              <Skeleton
                animation="wave"
                width={60}
                height={14}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={styles.skeleton}
              />
            </View>
          </View>
          <View style={styles.marketItemRight}>
            <Skeleton
              animation="wave"
              width={100}
              height={20}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={[styles.skeleton, styles.marketPrice]}
            />
            <Skeleton
              animation="wave"
              width={60}
              height={16}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={styles.skeleton}
            />
          </View>
        </View>
      </View>

      {/* Market Section Header Skeleton */}
      <View style={styles.marketHeader}>
        <Skeleton
          animation="wave"
          width={120}
          height={18}
          LinearGradientComponent={PerpsSkeletonGradient}
          style={styles.skeleton}
        />
      </View>

      {/* Market Items Skeleton */}
      {Array.from({ length: 5 }).map((_, index) => (
        <View key={index} style={styles.marketItem}>
          <View style={styles.marketItemLeft}>
            <Skeleton
              animation="wave"
              circle
              width={36}
              height={36}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={[styles.skeleton, styles.marketIcon]}
            />
            <View style={styles.marketItemInfo}>
              <Skeleton
                animation="wave"
                width={80}
                height={16}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={[styles.skeleton, styles.marketName]}
              />
              <Skeleton
                animation="wave"
                width={60}
                height={14}
                LinearGradientComponent={PerpsSkeletonGradient}
                style={styles.skeleton}
              />
            </View>
          </View>
          <View style={styles.marketItemRight}>
            <Skeleton
              animation="wave"
              width={100}
              height={20}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={[styles.skeleton, styles.marketPrice]}
            />
            <Skeleton
              animation="wave"
              width={60}
              height={16}
              LinearGradientComponent={PerpsSkeletonGradient}
              style={styles.skeleton}
            />
          </View>
        </View>
      ))}
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    // paddingTop: 16,
  },
  skeleton: {
    backgroundColor: 'rgba(190,190,190,0.2)',
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  accountCard: {
    backgroundColor: colorsTurbo['neutral-card-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    height: 106,
    alignItems: 'flex-start',
    justifyContent: 'center',
    padding: 16,
    marginBottom: 30,
  },
  accountValueRow: {
    marginTop: 8,
    marginBottom: 8,
  },
  accountStatsRow: {
    // marginTop: 24,
    gap: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 4,
  },
  statItem: {
    flex: 1,
  },
  statLabel: {
    marginBottom: 8,
  },
  positionSection: {
    marginBottom: 12,
  },
  sectionTitle: {
    marginBottom: 12,
  },
  marketHeader: {
    marginBottom: 6,
    paddingVertical: 8,
  },
  marketItemFromDetail: {
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  marketItem: {
    backgroundColor: colorsTurbo['neutral-card-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  marketItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  marketIcon: {
    borderRadius: 100,
    borderCurve: 'continuous',
  },
  marketItemInfo: {
    marginLeft: 12,
  },
  marketName: {
    marginBottom: 6,
  },
  marketItemRight: {
    alignItems: 'flex-end',
  },
  marketPrice: {
    marginBottom: 6,
  },
  header: {
    paddingHorizontal: 4,
    marginBottom: 12,
    gap: 12,
    flexDirection: 'row',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
  },
  list: {
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
}));
