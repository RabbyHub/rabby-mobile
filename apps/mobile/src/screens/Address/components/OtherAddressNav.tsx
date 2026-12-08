import React from 'react';
import { TouchableOpacity } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import ArrowRightSVG from '@/assets2024/icons/common/arrow-right-cc.svg';
import { Text } from '@/components/Typography';

export const OtherAddressNav = ({ onPress, text }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <TouchableOpacity onPress={onPress} style={styles.sectionFooter}>
      <Text style={styles.headlineText}>{text}</Text>
      <ArrowRightSVG
        style={styles.arrow}
        width={14}
        height={14}
        color={colorsTurbo['neutral-secondary']}
      />
    </TouchableOpacity>
  );
};
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  headlineText: {
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
  },
  sectionFooter: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    marginTop: 2,
  },
}));
