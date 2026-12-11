import React from 'react';
import { View, ViewProps } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Text } from '@/components/Typography';

interface Props {
  title: string;
  children: React.ReactNode;
  style?: ViewProps['style'];
}
const InfoContainer = ({ title, children, style }: Props) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.divider} />
      <View style={styles.content}>{children}</View>
    </View>
  );
};

export default InfoContainer;

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    position: 'relative',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  title: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  content: {
    // paddingHorizontal: 12,
    // paddingVertical: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colorsTurbo['neutral-line'],
  },
}));
