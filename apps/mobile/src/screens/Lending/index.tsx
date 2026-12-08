import React, { useEffect } from 'react';
import { View } from 'react-native';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import {
  PropsForAccountSwitchScreen,
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useFetchLendingData } from './hooks';
import MyAssetHome from './MyAssetHome';

function DashBoardScreen(): JSX.Element {
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const { fetchData } = useFetchLendingData();
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <NormalScreenContainer2024
      type={isLight ? 'bg0' : 'bg1'}
      overwriteStyle={styles.overwriteStyle}>
      <AccountSwitcherModal forScene="Lending" inScreen />
      <View style={styles.container}>
        <MyAssetHome />
      </View>
    </NormalScreenContainer2024>
  );
}

const ForMultipleAddress = (
  props: Omit<
    React.ComponentProps<typeof DashBoardScreen>,
    keyof PropsForAccountSwitchScreen
  >,
) => {
  const { sceneCurrentAccountDepKey } = useSceneAccountInfo({
    forScene: 'Lending',
  });
  return (
    <ScreenSceneAccountProvider
      value={{
        forScene: 'Lending',
        ofScreen: 'Lending',
        sceneScreenRenderId: `${sceneCurrentAccountDepKey}-Lending`,
      }}>
      <DashBoardScreen {...props} />
    </ScreenSceneAccountProvider>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  overwriteStyle: {
    position: 'relative',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-0']
      : colorsTurbo['neutral-bg-1'],
  },
  container: {
    flex: 1,
  },
}));

export default ForMultipleAddress;
