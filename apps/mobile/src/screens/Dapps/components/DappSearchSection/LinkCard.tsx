import { RcIconGlobeCC, RcIconJumpCC } from '@/assets/icons/dapp';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { Text } from '@/components/Typography';

export const LinkCard = ({
  url,
  onPress,
  style,
}: {
  url: string;
  style?: StyleProp<ViewStyle>;
  onPress?: (origin: string) => void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle,
  });

  if (url) {
    return (
      <TouchableOpacity
        onPress={() => onPress?.(url)}
        style={[styles.card, style]}>
        <RcIconGlobeCC color={colorsTurbo['neutral-info']} />
        <Text style={styles.text} numberOfLines={1}>
          {url}
        </Text>
        <RcIconJumpCC color={colorsTurbo['neutral-body']} />
      </TouchableOpacity>
    );
  }

  return null;
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    padding: 24,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    gap: 8,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  text: {
    flex: 1,
    color: colorsTurbo['brand-default'],
    fontSize: 17,
    lineHeight: 22,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
}));
