import {
  PropsForAccountSwitchScreen,
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import React from 'react';
import { BridgeContent } from '../Bridge/components/BridgeContent';

type BridgeProps = PropsForAccountSwitchScreen<{
  disableHeaderRight?: boolean;
  diagnosticActive?: boolean;
  sceneActive?: boolean;
  tabSelected?: boolean;
}>;

export const Bridge = ({
  isForMultipleAddress,
  disableHeaderRight,
  diagnosticActive,
  sceneActive = true,
  tabSelected = true,
}: BridgeProps) => {
  return (
    <BridgeContent
      isForMultipleAddress={isForMultipleAddress}
      disableHeaderRight={disableHeaderRight}
      diagnosticActive={diagnosticActive}
      sceneActive={sceneActive}
      tabSelected={tabSelected}
    />
  );
};

const ForMultipleAddress = (
  props: Omit<
    React.ComponentProps<typeof Bridge>,
    keyof PropsForAccountSwitchScreen
  >,
) => {
  const { sceneCurrentAccountDepKey } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  return (
    <ScreenSceneAccountProvider
      value={{
        forScene: 'MakeTransactionAbout',
        ofScreen: 'MultiSwapBridge',
        sceneScreenRenderId: `${sceneCurrentAccountDepKey}-MultiSwapBridge`,
      }}>
      <Bridge {...props} isForMultipleAddress />
    </ScreenSceneAccountProvider>
  );
};

Bridge.ForMultipleAddress = ForMultipleAddress;
