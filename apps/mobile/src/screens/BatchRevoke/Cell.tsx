import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
  },
}));

export const Cell: React.FC<any> = ({ children }) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });

  return <View style={styles.root}>{children}</View>;
};

export const CellText: React.FC<any> = ({ children }) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });

  return (
    <Text numberOfLines={1} ellipsizeMode="tail" style={styles.text}>
      {children}
    </Text>
  );
};

export function getCellWidths() {
  const { width: windowWidth } = getDimensionsSnapshot('window');

  return {
    ASSET: (84 / 393) * windowWidth,
    REVOKE_FROM: (132 / 393) * windowWidth,
    GAS_FEE: (81 / 393) * windowWidth,
  };
}
