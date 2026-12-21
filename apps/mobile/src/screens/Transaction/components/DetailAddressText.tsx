import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const EVM_ADDRESS_LENGTH = 42;

export function DetailAddressText({
  address,
  style,
}: {
  address?: string;
  style?: StyleProp<TextStyle>;
}) {
  const { styles } = useTheme2024({ getStyle });
  const text = address || '';

  return (
    <Text
      style={[styles.address, style]}
      // An EVM address fits two lines of the box; heavier glyphs (iOS Bold
      // Text, checksum capitals) or a narrower row shrink it instead of adding
      // a third line. Don't force the break with '\n': iOS only shrinks when
      // the line holding the last laid-out glyph is cut, so text pushed past a
      // hard line break is dropped instead. Other text wraps freely.
      {...(text.length === EVM_ADDRESS_LENGTH
        ? {
            numberOfLines: 2,
            adjustsFontSizeToFit: true,
            minimumFontScale: 0.7,
          }
        : {})}>
      {text}
    </Text>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  address: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'right',
    // any lowercase address fits two lines at full size: the first line takes
    // at least 21 chars, and 21 "0"s are ~188.6pt in iOS's 14pt rounded font
    // (~178pt with Android's bundled SF Pro Rounded file)
    width: 190,
    maxWidth: '100%',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
}));
