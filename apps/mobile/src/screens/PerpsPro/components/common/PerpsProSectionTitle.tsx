import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/** Take Profit / Stop Loss section title with its 4x14 color bar
 * (Figma 86937:295410).
 */
export const PerpsProSectionTitle: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  tone: 'negative' | 'positive';
}> = ({ children, style, testID, tone }) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View style={[styles.container, style]} testID={testID}>
      <View
        style={[
          styles.bar,
          tone === 'positive' ? styles.positiveBar : styles.negativeBar,
        ]}
      />
      <Text numberOfLines={1} style={styles.text}>
        {children}
      </Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  bar: {
    borderRadius: 2,
    borderCurve: 'continuous',
    height: 14,
    width: 4,
  },
  positiveBar: { backgroundColor: colorsTurbo['green-default'] },
  negativeBar: { backgroundColor: colorsTurbo['red-default'] },
  text: {
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
}));
