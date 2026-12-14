import { Text } from '@/components/Typography';
import { HeaderBackPressable } from '@/hooks/navigation';
import { useThemeTurbo } from '@/hooks/theme';
import { PERPS_PRO_FONT_FAMILY } from '@/screens/PerpsPro/components/common/perpsProVisual';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';

export const PERPS_PRO_HISTORY_HEADER_CONTENT_HEIGHT = 56;

/** Renders the Pro History header with a platform-independent 56px content area. */
export const PerpsProHistoryHeader: React.FC<{ title: string }> = ({
  title,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

  return (
    <View
      style={[
        styles.outer,
        {
          height: headerTop + PERPS_PRO_HISTORY_HEADER_CONTENT_HEIGHT,
          paddingTop: headerTop,
        },
      ]}>
      <View style={styles.content}>
        <HeaderBackPressable
          style={[styles.backButton, { left: 16 + columnInset.left }]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.titleLayer,
            {
              left: 56 + columnInset.left,
              right: 56 + columnInset.right,
            },
          ]}>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        </View>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  outer: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  content: {
    height: PERPS_PRO_HISTORY_HEADER_CONTENT_HEIGHT,
    position: 'relative',
  },
  backButton: {
    left: 16,
    marginLeft: 0,
    paddingLeft: 0,
    position: 'absolute',
    top: 16,
    zIndex: 1,
  },
  titleLayer: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 56,
    position: 'absolute',
    right: 56,
    top: 0,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 22,
    textAlign: 'center',
  },
}));
