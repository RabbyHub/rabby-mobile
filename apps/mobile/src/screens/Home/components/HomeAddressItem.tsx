import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';

import { ArrowCircleCC } from '@/assets2024/icons/address';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { AddressItemContextMenu } from '@/screens/Address/components/AddressItemContextMenu';
import { trigger } from 'react-native-haptic-feedback';
import { BALANCE_HIDE_TYPE } from '../hooks/useHideBalance';
import { apisSingleHome } from '../hooks/singleHome';
import { Text } from '@/components/Typography';
import { formatSmallCurrencyValue } from '@/hooks/useCurve';
import { beginFeatureActivation } from '@/core/utils/featureActivationDiagnostics';

export const HomeAddressItem: React.FC<{
  account: KeyringAccountWithAlias;
  updateTime?: number;
  style?: StyleProp<ViewStyle>;
  changePercent?: string;
  isLoss?: boolean;
  hideType?: BALANCE_HIDE_TYPE;
}> = ({
  style,
  account,
  changePercent: prop_changePercent,
  isLoss,
  hideType,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { balance, isZeroPercentChange, changePercent } = useMemo(() => {
    const ret = {
      balance: formatSmallCurrencyValue(0),
      isZeroPercentChange: false,
      changePercent: '0%',
    };
    ret.balance = formatSmallCurrencyValue(Number(account.balance || 0));
    ret.changePercent = prop_changePercent || '0%';
    ret.isZeroPercentChange = ret.changePercent === '0%';
    return ret;
  }, [prop_changePercent, account.balance]);

  return (
    <AddressItemContextMenu
      account={account}
      preViewBorderRadius={16}
      key={`${account.type}-${account.address}`}
      actions={['copy', 'pin', 'edit']}>
      <TouchableOpacity
        style={StyleSheet.flatten([style])}
        delayLongPress={200} // long press delay
        onPress={() => {
          const activationCycleId = beginFeatureActivation(
            'single-address',
            'home_address_card_pressed',
          );
          trigger('impactLight', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
          apisSingleHome.navigateToSingleHome(account, { activationCycleId });
        }}
        onLongPress={() => {
          // setIsPressing(true);
          trigger('impactLight', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        }}>
        <AddressItem account={account} fetchAccount={false}>
          {({
            WalletIcon,
            WalletName,
            // WalletBalance,
            WalletPin,
          }) => (
            <View style={styles.accountItem}>
              <WalletIcon width={46} height={46} borderRadius={12} />
              <View style={styles.accountContent}>
                {hideType === 'HIDE' ? (
                  <>
                    <Text style={styles.accountName}>*****</Text>
                    <Text style={styles.accountBalance}>*****</Text>
                  </>
                ) : (
                  <>
                    <WalletName style={[styles.accountName]} />
                    <View style={[styles.accountBalanceRow]}>
                      <Text style={styles.accountBalance}>{balance}</Text>
                      {typeof changePercent === 'string' ? (
                        <Text
                          style={[
                            styles.percent,
                            {
                              color: !isZeroPercentChange
                                ? isLoss
                                  ? colorsTurbo['red-default']
                                  : colorsTurbo['green-default']
                                : colorsTurbo['neutral-secondary'],
                            },
                          ]}>{`${
                          isZeroPercentChange ? '' : isLoss ? '-' : '+'
                        }${changePercent}`}</Text>
                      ) : null}
                    </View>
                  </>
                )}
              </View>
              <View style={styles.accountItemExtra}>
                <ArrowCircleCC
                  // style={styles.arrow}
                  color={colorsTurbo['neutral-body']}
                  backgroundColor={colorsTurbo['neutral-bg-5']}
                />
              </View>
              <WalletPin style={styles.walletPin} />
            </View>
          )}
        </AddressItem>
      </TouchableOpacity>
    </AddressItemContextMenu>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  accountItem: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-2']
      : colorsTurbo['neutral-bg-3'],
    padding: 12,
    width: '100%',
    position: 'relative',
  },
  accountContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    flex: 1,
  },
  accountName: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  accountBalanceRow: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  accountBalance: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['neutral-body'],
  },
  walletPin: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  accountItemExtra: {
    marginLeft: 12,
  },
  percent: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  hidden: {
    display: 'none',
  },
  arrow: {
    width: 26,
    height: 26,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
}));
