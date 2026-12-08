import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { HomeTopChart } from './HomeTopChart';
import { GlobalWarning } from '@/components2024/GlobalWarning/Warining';
import { CenterBg } from './BgComponents';
import { apisAddressBalance } from '@/hooks/useCurrentBalance';
import { useSingleHomeAddress, useSingleHomeIsLoss } from '../hooks/singleHome';
import { useGlobalStatus } from '@/hooks/useGlobalStatus';
import { FOLD_ASSETS_HEADER_HEIGHT } from '@/constant/layout';

export const HomeTopArea = () => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { currentAddress } = useSingleHomeAddress();
  const { isDisConnect } = useGlobalStatus();

  const { isLoss } = useSingleHomeIsLoss();

  const pathColor = useMemo(
    () => (!isLoss ? colorsTurbo['green-default'] : colorsTurbo['red-default']),
    [colorsTurbo, isLoss],
  );

  return (
    <View style={[styles.container]}>
      <CenterBg />
      <GlobalWarning
        hasError={isDisConnect}
        description={t('component.globalWarning.networkError.globalDesc')}
        style={styles.globalWarning}
        onRefresh={() => {
          if (!currentAddress) {
            return;
          }
          apisAddressBalance.triggerUpdate({
            address: currentAddress,
            force: true,
            fromScene: 'SingleAddressHome',
          });
        }}
      />

      <HomeTopChart
        pathColor={pathColor}
        isNoAssets={false}
        isOffline={false}
      />
    </View>
  );
};

const getStyles = createGetStylesTurbo(() => ({
  container: {
    position: 'relative',
    marginBottom: 20,
    minHeight: FOLD_ASSETS_HEADER_HEIGHT,
    // overflow: 'hidden',
    // height: HEADER_TOP_AREA_HEIGHT,
  },
  globalWarning: {
    marginHorizontal: 16,
    marginBottom: 13,
  },
  relativeWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: 78,
    zIndex: -100,
    overflow: 'hidden',
  },
  bg: {
    position: 'absolute',
    left: 0,
    width: '100%',
    zIndex: -100,
  },
}));
