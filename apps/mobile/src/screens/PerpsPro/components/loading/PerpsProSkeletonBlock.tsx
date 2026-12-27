import { CustomSkeleton } from '@/components2024/CustomSkeleton';
import { useSkeletonPulse } from '@/components2024/CustomSkeleton/useSkeletonPulse';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import {
  Animated,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type PerpsProSkeletonBlockProps = {
  height: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  width: number | `${number}%`;
};

const fixedShape = { overflow: 'hidden', borderRadius: 2 } as const;

// RNEUI still starts a second timing loop and measures each block when its
// inner animation is "none". Keep the CustomSkeleton pulse on the shape
// itself. Only fixed-size blocks can lose the wrapping layout box.
const FixedBlock = ({
  height,
  width,
  style,
  testID = 'RNE__Skeleton',
}: PerpsProSkeletonBlockProps) => {
  const opacity = useSkeletonPulse();

  return (
    <Animated.View
      accessibilityLabel="loading..."
      accessibilityRole="none"
      accessible={false}
      style={[fixedShape, { width, height, opacity }, style]}
      testID={testID}
    />
  );
};

/**
 * Keeps the shared skeleton behavior while giving compact Perps Pro shapes a
 * token-backed base color that remains visible on their first rendered frame.
 */
export const PerpsProSkeletonBlock: React.FC<PerpsProSkeletonBlockProps> =
  React.memo(({ style, ...props }) => {
    const { styles } = useTheme2024({ getStyle });

    if (Platform.OS === 'android' && typeof props.width === 'number') {
      return <FixedBlock {...props} style={[styles.visibleBase, style]} />;
    }

    return (
      <CustomSkeleton
        {...props}
        animation="none"
        style={[styles.visibleBase, style]}
      />
    );
  });

PerpsProSkeletonBlock.displayName = 'PerpsProSkeletonBlock';

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  visibleBase: {
    backgroundColor: colors2024['neutral-info'],
  },
}));
