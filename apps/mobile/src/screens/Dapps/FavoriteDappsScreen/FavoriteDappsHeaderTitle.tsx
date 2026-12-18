import React from 'react';

import { useTheme2024 } from '@/hooks/theme';
import { useDappsHome } from '@/hooks/useDappsHome';
import { createGetStyles2024 } from '@/utils/styles';
import { Text } from '@/components/Typography';

/**
 * Route-level header title for the favourites list.
 *
 * Declared on the route (`headerTitle: () => <FavoriteDappsHeaderTitle />`)
 * so the native header renders the final title from the first frame; the old
 * effect installed it after mount, which swapped the header mid-transition.
 */
export function FavoriteDappsHeaderTitle() {
  const { favoriteApps } = useDappsHome();
  const { styles } = useTheme2024({ getStyle });

  return <Text style={styles.title}>Favorites（{favoriteApps.length}）</Text>;
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    color: colors2024['neutral-title-1'],
  },
}));
