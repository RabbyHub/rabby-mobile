import IconEmptyWatchlist from '@/assets2024/images/watchlist/empty-watchlist.png';
import IconEmptyWatchlistDark from '@/assets2024/images/watchlist/empty-watchlist-dark.png';
import { useThemeTurbo } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View, ViewProps, Image } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export const EmptyWatchlist = ({ style }: { style?: ViewProps['style'] }) => {
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  // Match the page container's top inset so the list centers this group on the full page.
  const { safeOffHeader } = useSafeSizes();
  return (
    <View style={[styles.container, { marginTop: -safeOffHeader }, style]}>
      <View style={styles.empty}>
        <Image
          source={isLight ? IconEmptyWatchlist : IconEmptyWatchlistDark}
          width={163}
          height={126}
          style={styles.img}
        />
        <View style={styles.emptyText}>
          <View style={styles.line} />
          <Text style={styles.title}>{t('page.watchlist.empty.title')}</Text>
          <View style={styles.line} />
        </View>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  img: {
    width: 163,
    height: 126,
  },
  container: {
    height: 186,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 21,
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    textAlign: 'center',
  },
  line: {
    width: 40,
    height: 0,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
  },
  emptyText: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
}));
