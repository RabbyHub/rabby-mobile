import React from 'react';
import { View } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Text } from '@/components/Typography';

export const NewTag: React.FC = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.text,
          {
            color: colorsTurbo['red-default'],
          },
        ]}>
        NEW
      </Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['red-light-1'],
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));
