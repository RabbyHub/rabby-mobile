import React from 'react';
import { Platform } from 'react-native';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

export function HistoryHeaderTitle({ children }: React.PropsWithChildren) {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <Text style={styles.title} numberOfLines={1}>
      {children}
    </Text>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '800',
    fontSize: 20,
    fontFamily: 'SF Pro Rounded',
    // Android's explicit LineHeightSpan clamps the first/last line to the
    // rounded Latin font's metrics, clipping taller fallback CJK glyphs.
    lineHeight: Platform.OS === 'android' ? undefined : 24,
    // The default Android font padding makes this title taller than the
    // header's two-line block allows, pushing the account row into the card
    // below. Keep the native line metrics but drop the extra padding (1141).
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
}));
