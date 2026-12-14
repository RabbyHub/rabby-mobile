import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { StyleProp, TextStyle, View } from 'react-native';
import { Text } from '@/components/Typography';

export function BadgeText({
  count,
  style,
  isSuccess,
}: {
  count?: number;
  isSuccess?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  if (!count) {
    return null;
  }

  return (
    <View
      style={[
        styles.badgeBg,
        count > 9 && styles.badgeBgNeedPaddingHorizontal,
        style,
        isSuccess && styles.successBgColor,
      ]}>
      <Text style={[styles.badgeText]}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const BADGE_SIZE = 18;
const getStyles = createGetStylesTurbo(ctx => ({
  badgeBg: {
    backgroundColor: ctx.colorsTurbo['red-default'],
    borderRadius: BADGE_SIZE,
    borderCurve: 'continuous',
    paddingVertical: 1,
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    textAlign: 'center',
    marginRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeBgNeedPaddingHorizontal: {
    paddingHorizontal: 6,
  },
  successBgColor: {
    backgroundColor: ctx.colorsTurbo['green-default'],
  },
  badgeText: {
    color: '#fff', // always white
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    includeFontPadding: false,
  },
}));
