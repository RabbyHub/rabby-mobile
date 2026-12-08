import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { PerpsProEmptyIllustration } from './PerpsProEmptyIllustration';

export const PerpsProEmptyState: React.FC<{
  message: string;
  testID: string;
}> = React.memo(({ message, testID }) => {
  const { isLight, styles } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.container} testID={testID}>
      <PerpsProEmptyIllustration
        isLight={isLight}
        testID={`${testID}-illustration`}
      />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
});

PerpsProEmptyState.displayName = 'PerpsProEmptyState';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    alignItems: 'center',
    flex: 1,
    paddingTop: 80,
  },
  message: {
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
    marginTop: 12,
    textAlign: 'center',
  },
}));
