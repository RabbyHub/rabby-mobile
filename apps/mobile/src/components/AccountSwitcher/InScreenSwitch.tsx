import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { memo } from 'react';
import { View } from 'react-native';

import TouchableView from '../Touchable/TouchableView';
import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';
import {
  useSceneAccountInfo,
  useSwitchSceneCurrentAccount,
  usePreFetchBeforeEnterScene,
} from '@/hooks/accountsSwitcher';
import { ellipsisAddress } from '@/utils/address';
import useMount from 'react-use/lib/useMount';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import { CaretArrowIconCC } from '../Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';

function AccountSwitcherComponent({
  forScene,
  disableSwitch = false,
}: RNViewProps &
  AccountSwitcherAopProps<{
    disableSwitch?: boolean;
  }>) {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });

  const { isVisible: isOpen, toggleSceneVisible } =
    useAccountSceneVisible(forScene);
  const { switchSceneCurrentAccount } = useSwitchSceneCurrentAccount();
  const { isSceneUsingAllAccounts, finalSceneCurrentAccount } =
    useSceneAccountInfo({
      forScene,
    });

  const { preFetchData } = usePreFetchBeforeEnterScene();

  useMount(() => {
    if (!isSceneUsingAllAccounts) {
      switchSceneCurrentAccount(forScene, finalSceneCurrentAccount, {
        maybeReEntrant: true,
      });
    }
  });

  return (
    <TouchableView
      style={styles.container}
      disabled={disableSwitch}
      onPress={() => {
        const nextOpen = !isOpen;
        toggleSceneVisible(forScene, nextOpen);
        if (nextOpen) {
          preFetchData();
        }
      }}>
      <View style={styles.addressRowWrapper}>
        {!!finalSceneCurrentAccount && (
          <AddressItem
            account={finalSceneCurrentAccount}
            style={styles.addressItem}>
            {({ WalletIcon }) => {
              return (
                <View style={styles.addressRow}>
                  <WalletIcon style={styles.walletIcon} />
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={styles.address}>
                    {finalSceneCurrentAccount.aliasName ||
                      ellipsisAddress(finalSceneCurrentAccount?.address)}
                  </Text>
                </View>
              );
            }}
          </AddressItem>
        )}
        {!disableSwitch && (
          <CaretArrowIconCC
            dir={!isOpen ? 'right' : 'down'}
            style={[styles.addressCaretIcon]}
            width={26}
            height={26}
            bgColor={colorsTurbo['neutral-line']}
            lineColor={colorsTurbo['neutral-title-1']}
          />
        )}
      </View>
    </TouchableView>
  );
}

export const AccountSwitcher = memo(AccountSwitcherComponent);

const getStyle = createGetStylesTurbo(ctx => {
  return {
    container: {
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      paddingVertical: 16,
      backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    titleText: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '800',
      lineHeight: 24,
      fontSize: 20,
      color: ctx.colorsTurbo['neutral-title-1'],
    },
    addressRowWrapper: {
      flexDirection: 'row',
      width: '100%',
      alignItems: 'center',
    },
    addressItem: {
      flex: 1,
    },
    addressRow: {
      flexDirection: 'row',
      width: '100%',
      alignItems: 'center',
    },
    walletIcon: {
      borderRadius: 7,
      borderCurve: 'continuous',
      width: 24,
      height: 24,
      marginRight: 8,
    },
    address: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '700',
      lineHeight: 20,
      fontSize: 16,
      color: ctx.colorsTurbo['neutral-title-1'],
      flex: 1,
    },
    addressCaretIcon: {
      marginLeft: 'auto',
    },
    reverseCaret: {
      // transform: [{ rotate: '180deg' }],
    },
  };
});
