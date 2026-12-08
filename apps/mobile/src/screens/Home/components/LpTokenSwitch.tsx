import React from 'react';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { View } from 'react-native';
import { AppSwitch2024 } from '@/components/customized/Switch2024';
import { Text } from '@/components/Typography';

const LpTokenSwitch: React.FC<{
  isEnabled: boolean;
  onValueChange?: (value: boolean) => void;
  size?: number;
}> = ({ isEnabled, onValueChange, size = 18 }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  return (
    <View style={styles.container}>
      <AppSwitch2024
        value={isEnabled}
        barHeight={size}
        circleSize={size}
        backgroundActive={colorsTurbo['green-default']}
        circleBorderActiveColor={colorsTurbo['green-default']}
        onValueChange={onValueChange}
      />
      <Text style={styles.text}>LP-Token</Text>
    </View>
  );
};

export default LpTokenSwitch;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexShrink: 0,
    justifyContent: 'flex-end',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-end',
  },
  text: {
    fontSize: 14,
    lineHeight: 18,
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
}));
