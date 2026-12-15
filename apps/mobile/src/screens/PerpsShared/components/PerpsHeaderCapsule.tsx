import { GlassSurface } from '@/components2024/GlassSurface';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export const PERPS_HEADER_CAPSULE_HEIGHT = 44;

/**
 * Background of the round Perps header controls (Figma 90701:430156 "BG").
 * Keep the same geometry for native glass and the solid fallback.
 */
export const PerpsHeaderCapsule: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}> = ({ children, style, testID }) => {
  const { styles } = useTheme2024({ getStyle });

  return (
    <GlassSurface
      style={[styles.capsule, style]}
      fallbackStyle={[styles.capsule, styles.fallback, style]}
      testID={testID}>
      {children}
    </GlassSurface>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  capsule: {
    alignItems: 'center',
    borderRadius: PERPS_HEADER_CAPSULE_HEIGHT / 2,
    borderCurve: 'continuous',
    flexDirection: 'row',
    height: PERPS_HEADER_CAPSULE_HEIGHT,
    justifyContent: 'center',
  },
  fallback: {
    // Light: the design's glass layers composited over the page (#F2F3F3);
    // dark has no design and uses the dark card fill.
    backgroundColor: isLight ? '#F2F3F3' : colors2024['neutral-bg-2'],
    borderColor: isLight ? '#E8E8E8' : colors2024['neutral-line'],
    borderWidth: 0.5,
    shadowColor: '#000000',
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.02,
    shadowRadius: 7.5,
  },
}));
