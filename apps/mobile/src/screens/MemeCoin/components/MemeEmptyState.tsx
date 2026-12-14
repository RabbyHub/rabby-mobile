import React from 'react';
import { TouchableOpacity } from 'react-native';
import RcEmptyMemeDark from '@/assets2024/memecoin/empty-meme-dark.svg';
import RcEmptyMeme from '@/assets2024/memecoin/empty-meme-light.svg';
import RcEmptyPaymentDark from '@/assets2024/memecoin/empty-payment-dark.svg';
import RcEmptyPayment from '@/assets2024/memecoin/empty-payment-light.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

const ILLUSTRATIONS = {
  meme: { light: RcEmptyMeme, dark: RcEmptyMemeDark },
  payment: { light: RcEmptyPayment, dark: RcEmptyPaymentDark },
};

/** Centred in whatever space is left when its container lets it grow. */
export const MemeEmptyState = ({
  text,
  onPress,
  illustration = 'meme',
}: {
  text: string;
  onPress?: () => void;
  illustration?: keyof typeof ILLUSTRATIONS;
}) => {
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const RcEmpty = ILLUSTRATIONS[illustration][isLight ? 'light' : 'dark'];
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={!onPress}
      onPress={onPress}
      style={styles.container}>
      <RcEmpty width={163} height={126} />
      <Text style={styles.text}>{text}</Text>
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 4,
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
    color: colorsTurbo['neutral-info'],
    textAlign: 'center',
  },
}));
