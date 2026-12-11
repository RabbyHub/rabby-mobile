import React from 'react';
import { View, ScrollView } from 'react-native';
import { Skeleton } from '@rneui/themed';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';

const SKELETON_COUNT = 6;

export const LoadingSkeleton = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
        <View key={i} style={styles.card}>
          <Skeleton
            animation="wave"
            LinearGradientComponent={LoadingLinear}
            width={168}
            height={34}
            style={styles.skeletonBar}
          />
        </View>
      ))}
    </ScrollView>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 1,
  },
  content: {
    gap: 12,
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  skeletonBar: {
    borderRadius: 100,
    borderCurve: 'continuous',
  },
}));
