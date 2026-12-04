import React from 'react';
import { View } from 'react-native';

import RcImgFeaturesEmptyDark from '@/assets2024/icons/home/more-features-empty-dark.svg';
import RcImgFeaturesEmpty from '@/assets2024/icons/home/more-features-empty.svg';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const DRAWING_HEIGHT = 126;
const TEXT_GAP = 4;
const TEXT_LINE_HEIGHT = 18;

/** Height of the drawing and the one line under it. */
export const HOME_FEATURE_EMPTY_STATE_HEIGHT =
  DRAWING_HEIGHT + TEXT_GAP + TEXT_LINE_HEIGHT;

/**
 * What a floor shows once it has no feature card left: the drawing and one
 * line under it. Both floors use it, each with its own line and its own
 * place on the screen.
 *
 * The box is the same as the favorites and history empty states, and like
 * them it has one drawing per theme: the light one has white sheets, which
 * glare on the dark background.
 */
export const HomeFeatureEmptyState = React.memo(function HomeFeatureEmptyState({
  text,
}: {
  text: string;
}) {
  const { styles, isLight } = useTheme2024({ getStyle });

  return (
    <View style={styles.box}>
      {isLight ? (
        <RcImgFeaturesEmpty width={163} height={DRAWING_HEIGHT} />
      ) : (
        <RcImgFeaturesEmptyDark width={163} height={DRAWING_HEIGHT} />
      )}
      <Text style={styles.text} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  box: {
    alignItems: 'center',
    gap: TEXT_GAP,
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    fontSize: 14,
    lineHeight: TEXT_LINE_HEIGHT,
    textAlign: 'center',
    color: colors2024['neutral-secondary'],
  },
}));
