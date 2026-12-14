import React, { useMemo } from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Image, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Typography';

interface Props {
  logos: string[];
  style?: ViewStyle;
}
const MAX_CEX_LENGTH = 3;
export const ExchangeLogos = ({ logos, style }: Props) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const displayLogos = useMemo(() => {
    if (logos.length > MAX_CEX_LENGTH) {
      return logos.slice(0, MAX_CEX_LENGTH);
    }
    return logos;
  }, [logos]);

  if (logos.length === 0) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      <View style={styles.line} />
      {displayLogos.map(logo => (
        <Image key={logo} source={{ uri: logo }} style={styles.logo} />
      ))}
      {logos.length > MAX_CEX_LENGTH && (
        <Text style={styles.moreCex}>+{logos.length - MAX_CEX_LENGTH}</Text>
      )}
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    gap: 4,
  },
  logo: {
    width: 12,
    height: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  line: {
    width: 1,
    height: 12,
    backgroundColor: colorsTurbo['blue-light-disable'],
  },
  moreCex: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 11,
    lineHeight: 12,
    fontWeight: 400,
  },
}));
