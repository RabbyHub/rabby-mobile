import React from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { RootNames } from '@/constant/layout';
import { useNavigation, useRoute } from '@react-navigation/core';
import {
  GetNestedScreenRouteProp,
  RootStackParamsList,
} from '@/navigation-type';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createGetStylesTurbo } from '@/utils/styles';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { AccountsPanelInSheetModal } from '@/components/AccountSelector/AccountsPanel';
import { StackActions } from '@react-navigation/native';
import { CHAINS_ENUM } from '@/constant/chains';
import { preloadTransactionHotNavigator } from '@/perfs/preloads';
import type { Account } from '@/types/account';
import { storeApiAccounts } from '@/hooks/account';

type CurrentAddressProps = NativeStackScreenProps<
  RootStackParamsList,
  'StackAddress'
>;

export function ReceiveAddressListScreen(): JSX.Element {
  const { styles } = useThemeTurbo({ getStyle });
  const navigation = useNavigation<CurrentAddressProps['navigation']>();
  const isSelectingRef = React.useRef(false);
  const unlockSelectingTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'AddressNavigatorParamList',
        'ReceiveAddressList'
      >
    >();

  React.useEffect(() => {
    preloadTransactionHotNavigator().catch(error => {
      console.error(
        'preloadTransactionHotNavigator::receiveAddressList::error',
        error,
      );
    });

    return () => {
      if (unlockSelectingTimerRef.current) {
        clearTimeout(unlockSelectingTimerRef.current);
        unlockSelectingTimerRef.current = null;
      }
    };
  }, []);

  const handleSelect = React.useCallback(
    async (account: Account | null) => {
      if (!account || isSelectingRef.current) {
        return;
      }

      isSelectingRef.current = true;

      try {
        await preloadTransactionHotNavigator();
      } catch (error) {
        console.error(
          'preloadTransactionHotNavigator::receiveAddressSelect::error',
          error,
        );
      }

      const params: {
        chainEnum?: CHAINS_ENUM;
        tokenSymbol?: string;
      } = {};
      if (route.params?.chainEnum) {
        params.chainEnum = route.params.chainEnum;
      }
      if (route.params?.tokenSymbol) {
        params.tokenSymbol = route.params.tokenSymbol;
      }
      navigation.dispatch(
        StackActions.push(RootNames.StackTransaction, {
          screen: RootNames.Receive,
          params: {
            account: account,
            ...params,
          },
        }),
      );

      unlockSelectingTimerRef.current = setTimeout(() => {
        isSelectingRef.current = false;
        unlockSelectingTimerRef.current = null;
      }, 1000);
    },
    [navigation, route.params?.chainEnum, route.params?.tokenSymbol],
  );

  React.useEffect(() => {
    const accounts = storeApiAccounts.getAccounts();
    if (accounts.length === 1) {
      handleSelect(accounts[0]);
    }
  }, [handleSelect]);

  return (
    <NormalScreenContainer2024
      type="linear"
      overwriteStyle={styles.overwriteStyle}>
      <AccountsPanelInSheetModal
        containerStyle={styles.accountRoot}
        onSelectAccount={handleSelect}
        scene="receive"
      />
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStylesTurbo(() => ({
  overwriteStyle: {
    paddingTop: 76,
  },
  accountRoot: {
    paddingTop: 0,
    backgroundColor: 'transparent',
    // paddingBottom: 24,
    height: '100%',
    maxHeight: '100%',
  },
}));
