/* eslint-disable react-native/no-inline-styles */
import RcIconRightCC from '@/assets2024/icons/history/IconRightArrowCC.svg';
import { useAccountSelectModalCtx } from '@/components/AccountSelectModalTx/hooks';
import { CopyAddressIcon } from '@/components/AddressViewer/CopyAddress';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { getAliasName } from '@/core/apis/contact';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { useThemeTurbo } from '@/hooks/theme';
import { apisSingleHome } from '@/screens/Home/hooks/singleHome';
import { ellipsisAddress } from '@/utils/address';
import { createGetStylesTurbo } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useCallback, useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useGetCexList } from '../hook';
import { DetailAddressText } from './DetailAddressText';

export type AddressItemInDetailProps = {
  address: string;
  accounts: KeyringAccountWithAlias[];
  disableNavigate?: boolean;
  addressTextStyle?: React.ComponentProps<typeof Text>['style'];
};

export const AddressItemInDetail = ({
  address,
  accounts,
  disableNavigate: propDisableNavigate = false,
  addressTextStyle,
}: AddressItemInDetailProps) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const account = useMemo(
    () => accounts.find(item => isSameAddress(item.address, address)),
    [accounts, address],
  );
  const disableNavigate = useMemo(() => {
    if (propDisableNavigate) {
      return true;
    }

    return !account;
  }, [propDisableNavigate, account]);

  const { getCexInfoByAddress } = useGetCexList();
  const cexInfo = useMemo(() => {
    return getCexInfoByAddress(address);
  }, [address, getCexInfoByAddress]);

  const accountSelectCtx = useAccountSelectModalCtx();

  const handleGoAddressDetail = useCallback(() => {
    if (account) {
      if (accountSelectCtx.isUnderContext) {
        accountSelectCtx.fnCloseModal();
      }
      apisSingleHome.navigateToSingleHome(account);
    }
  }, [account, accountSelectCtx]);

  return (
    <View>
      <TouchableOpacity
        disabled={disableNavigate}
        style={styles.itemAliaName}
        onPress={handleGoAddressDetail}>
        <View style={{ alignItems: 'flex-end', flexDirection: 'column' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {cexInfo?.logo_url ? (
              <FastImage
                source={{ uri: cexInfo.logo_url }}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  borderCurve: 'continuous',
                  marginRight: 4,
                }}
              />
            ) : account ? (
              <WalletIcon
                type={account.type}
                address={account.address}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  borderCurve: 'continuous',
                  marginRight: 4,
                }}
              />
            ) : null}
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.itemContentText,
                styles.itemContentTextAliasName,
                { marginRight: 4 },
              ]}>
              {getAliasName(address) || ellipsisAddress(address)}
            </Text>
            {!disableNavigate && (
              <RcIconRightCC
                width={12}
                height={12}
                color={colorsTurbo['neutral-foot']}
              />
            )}
            {!account ? (
              <CopyAddressIcon
                address={address}
                color={colorsTurbo['neutral-foot']}
              />
            ) : null}
          </View>
          <DetailAddressText address={address} style={addressTextStyle} />
        </View>
      </TouchableOpacity>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  itemAliaName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemContentText: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  itemContentTextAliasName: {
    maxWidth: 180,
  },
}));
