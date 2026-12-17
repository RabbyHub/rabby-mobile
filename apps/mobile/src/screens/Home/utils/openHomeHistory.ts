import { StackActions } from '@react-navigation/native';

import { RootNames } from '@/constant/layout';
import {
  storeApiAccountsSwitcher,
  switchSceneCurrentAccount,
} from '@/hooks/accountsSwitcher';
import { getHomeEffectiveAddressSnapshot } from '@/store/homeActiveAddress';

export async function openHomeHistory(navigation: {
  dispatch: (action: ReturnType<typeof StackActions.push>) => void;
}) {
  const effectiveHome = getHomeEffectiveAddressSnapshot();
  if (!effectiveHome.isUsingAllMode && effectiveHome.singleAccount) {
    await switchSceneCurrentAccount('History', effectiveHome.singleAccount);
    navigation.dispatch(
      StackActions.push(RootNames.StackTransaction, {
        screen: RootNames.History,
        params: {
          currentAddress: effectiveHome.singleAccount.address.toLowerCase(),
        },
      }),
    );
    return;
  }

  storeApiAccountsSwitcher.toggleUseAllAccountsOnScene('MultiHistory', true);
  navigation.dispatch(
    StackActions.push(RootNames.StackTransaction, {
      screen: RootNames.MultiAddressHistory,
      params: {},
    }),
  );
}
