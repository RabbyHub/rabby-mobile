import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

export const Empty = ({
  description,
  style,
}: {
  description: string;
  style?: StyleProp<ViewStyle>;
}) => {
  const { styles, isLight } = useThemeTurbo({ getStyle });

  return (
    <View style={[styles.container, style]}>
      {isLight ? <RcIconEmpty /> : <RcIconEmptyDark />}
      <Text style={styles.desc}>{description}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    paddingTop: 21,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-info'],
  },
}));
