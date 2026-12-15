import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export const PERPS_HEADER_CAPSULE_HEIGHT = 44;

/**
 * Background of the round Perps header controls (Figma 90701:430156 "BG").
 * The design draws iOS 26 Liquid Glass; this is the fallback for systems that
 * cannot render it (iOS < 26, Android) and is used everywhere for now. A glass
 * implementation should replace the background here only, keeping the shape.
 */
export const PerpsHeaderCapsule: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}> = ({ children, style, testID }) => {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={[styles.capsule, style]} testID={testID}>
      {children}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  capsule: {
    alignItems: 'center',
    // Light: the design's glass layers composited over the page (#F2F3F3);
    // dark has no design and uses the dark card fill.
    backgroundColor: isLight ? '#F2F3F3' : colors2024['neutral-bg-2'],
    borderColor: isLight ? '#E8E8E8' : colors2024['neutral-line'],
    borderRadius: PERPS_HEADER_CAPSULE_HEIGHT / 2,
    borderCurve: 'continuous',
    borderWidth: 0.5,
    flexDirection: 'row',
    height: PERPS_HEADER_CAPSULE_HEIGHT,
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.02,
    shadowRadius: 7.5,
  },
}));
