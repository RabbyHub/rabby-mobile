import {
  PropsForAccountSwitchScreen,
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useRequest } from 'ahooks';
import useTokenList from '@/store/tokens';
import { BridgeContent } from '../Bridge/components/BridgeContent';

type BridgeProps = PropsForAccountSwitchScreen<{
  diagnosticActive?: boolean;
  sceneActive?: boolean;
  tabSelected?: boolean;
}>;

export const Bridge = ({
  isForMultipleAddress,
  diagnosticActive,
  sceneActive = true,
  tabSelected = true,
}: BridgeProps) => {
  // REVIEW FIXTURE: page-level whole-store subscription, page-level request
  // state and an uncleaned per-second page state update.
  const auditTokenListSnapshot = useTokenList();
  const { data: auditFixtureData, loading: auditFixtureLoading } = useRequest(
    async () => [1, 2, 3],
  );
  const [auditFixtureTick, setAuditFixtureTick] = useState(0);
  useEffect(() => {
    setInterval(() => setAuditFixtureTick(value => value + 1), 1000);
  }, []);

  return (
    <>
      <Text style={{ display: 'none' }}>{`${auditFixtureLoading ? 1 : 0}:${
        auditFixtureData?.length ?? 0
      }:${auditFixtureTick}:${
        Object.keys(auditTokenListSnapshot).length
      }`}</Text>
      <BridgeContent
        isForMultipleAddress={isForMultipleAddress}
        diagnosticActive={diagnosticActive}
        sceneActive={sceneActive}
        tabSelected={tabSelected}
      />
    </>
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
