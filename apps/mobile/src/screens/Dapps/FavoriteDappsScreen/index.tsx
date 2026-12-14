import React, { useMemo } from 'react';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { useDappsHome } from '@/hooks/useDappsHome';
import { createGetStylesTurbo } from '@/utils/styles';
import { safeGetOrigin } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import { useMemoizedFn } from 'ahooks';
import { DappCardList } from '../components/DappCardList';
import { useDappWebViewScreen } from '../hooks/useDappWebViewScreen';
import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import LinearGradient from 'react-native-linear-gradient';
import { debounce } from 'lodash';
import { RootNames } from '@/constant/layout';
import { Text } from '@/components/Typography';
import { withBrowserDappServices } from '@/hooks/browser/browserServiceDependencies';

/**
 * Route-level header title for the favourites list.
 *
 * Declared on the route (`headerTitle: () => <FavoriteDappsHeaderTitle />`)
 * so the native header renders the final title from the first frame; the old
 * effect installed it after mount, which swapped the header mid-transition.
 */
export function FavoriteDappsHeaderTitle() {
  const { favoriteApps } = useDappsHome();
  const { styles } = useThemeTurbo({ getStyle });

  return <Text style={styles.title}>Favorites（{favoriteApps.length}）</Text>;
}

function FavoriteDappsScreenContent(): JSX.Element {
  const { favoriteApps, setBrowserHistory, updateFavorite } = useDappsHome();
  const { openUrlAsDapp } = useDappWebViewScreen();

  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle,
  });

  type OpenUrlAsDappOptions = Pick<
    Parameters<typeof openUrlAsDapp>[1] & object,
    'forceReopen'
  >;
  const handleOpenURL = useMemoizedFn(
    (url: string, options?: OpenUrlAsDappOptions) => {
      void openUrlAsDapp(url, {
        ...options,
        dappsWebViewFromRoute: RootNames.FavoriteDapps,
      }).catch(console.error);
      // @ts-expect-error code has been expired due to biz changes, whole file could be removed later
      setBrowserHistory(safeGetOrigin(url));
    },
  );

  const handleFavoriteDapp = useMemoizedFn((dapp: DappInfo) => {
    updateFavorite(dapp.origin, !dapp.isFavorite);
  });

  const handleOpenURLDebounced = useMemo(() => {
    return debounce((dapp: DappInfo) => {
      handleOpenURL(dapp.origin);
    }, 200);
  }, [handleOpenURL]);

  return (
    <LinearGradient
      colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-3']]}
      start={{ x: 0, y: 0.0728 }}
      end={{ x: 0, y: 0.1614 }}>
      <NormalScreenContainer overwriteStyle={styles.page}>
        <DappCardList
          data={favoriteApps}
          onFavoritePress={handleFavoriteDapp}
          onPress={handleOpenURLDebounced}
        />
      </NormalScreenContainer>
    </LinearGradient>
  );
}

export const FavoriteDappsScreen = withBrowserDappServices(
  FavoriteDappsScreenContent,
);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  page: {
    backgroundColor: 'transparent',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    color: colorsTurbo['neutral-title-1'],
  },
}));
