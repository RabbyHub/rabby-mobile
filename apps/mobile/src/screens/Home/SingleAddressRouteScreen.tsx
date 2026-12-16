import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';

import { apisAddressBalance } from '@/hooks/useCurrentBalance';
import { SingleAddressLoadingScreen } from '@/perfs/loadables/SingleAddressLoadingScreen';
import { SingleAddressHomeScreen } from '@/perfs/loadables/singleAddressScreens';
import { prepareSingleAddressTokenAssetsProjection } from '@/store/tokens';
import {
  useSingleHomeAccount,
  useSingleHomeChain,
} from '@/screens/Home/hooks/singleHome';
import { singleAddressNoAssetsDecisionCoordinator } from '@/screens/Home/singleAddressNoAssetsDecisionResource';

type OpeningTransitionEvent = {
  data?: {
    closing?: boolean;
  };
};

export default function SingleAddressRouteScreen() {
  const navigation = useNavigation();
  const { currentAccount } = useSingleHomeAccount();
  const { selectedChain } = useSingleHomeChain();
  const [contentReady, setContentReady] = useState(false);

  useEffect(() => {
    if (!currentAccount) {
      return;
    }

    apisAddressBalance.triggerUpdate({
      address: currentAccount.address,
      force: true,
      fromScene: 'SingleAddressHome',
    });
    singleAddressNoAssetsDecisionCoordinator.prepare(currentAccount);
  }, [currentAccount]);

  useEffect(() => {
    if (contentReady) {
      return;
    }

    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let revealed = false;

    const revealContent = () => {
      if (revealed) {
        return;
      }
      revealed = true;
      if (currentAccount?.address) {
        prepareSingleAddressTokenAssetsProjection({
          address: currentAccount.address,
          chainServerId: selectedChain,
        });
      }
      setContentReady(true);
    };

    const unsubscribeTransition = navigation.addListener(
      'transitionEnd' as never,
      ((event: OpeningTransitionEvent) => {
        if (event.data?.closing === false) {
          revealContent();
        }
      }) as never,
    );
    fallbackTimer = setTimeout(revealContent, 500);

    return () => {
      unsubscribeTransition();
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
      }
    };
  }, [contentReady, currentAccount?.address, navigation, selectedChain]);

  return contentReady ? (
    <SingleAddressHomeScreen />
  ) : (
    <SingleAddressLoadingScreen />
  );
}
