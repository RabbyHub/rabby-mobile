import { RcIconEmptyCC } from '@/assets/icons/gnosis';
import RcIconCheck from '@/assets/icons/select-chain/icon-checked.svg';
import { Text } from '@/components/Typography';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import { openapi } from '@/core/request';
import type { Account } from '@/core/startupServices/preference';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import { useSortAddressList } from '@/screens/Address/useSortAddressList';
import { filterMyAccounts } from '@/utils/account';
import { getAccountIdentityKey, isSameAccount } from '@/utils/isSameAccount';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import type { GasAccountInfo } from '@rabby-wallet/rabby-api/dist/types';
import { useRequest } from 'ahooks';
import { sortBy } from 'lodash';
import type { ReactElement } from 'react';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';
import {
  storeApiGasAccount,
  useAccountsWithGasAccountBalance,
} from '../hooks/atom';
import { GasAccountBalance } from './GasAccountBalance';

const GasAccountListItem = React.memo(function GasAccountListItem({
  account,
  gasAccountInfo,
  isSelected,
  onPress,
}: {
  account: KeyringAccountWithAlias;
  gasAccountInfo?: GasAccountInfo;
  isSelected: boolean;
  onPress?: (account: Account) => void;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <AddressItemShadowView
      style={[styles.accountItem, isSelected && styles.accountItemSelected]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        onPress={() => {
          onPress?.(account);
        }}>
        <AddressItem account={account} fetchAccount={false}>
          {({ WalletIcon, WalletName, WalletBalance }) => (
            <View style={styles.itemInner}>
              <WalletIcon width={46} height={46} borderRadius={12} />
              <View style={styles.itemContent}>
                <View style={styles.walletNameContainer}>
                  <WalletName style={styles.walletName} />
                  {isSelected ? <RcIconCheck height={20} /> : null}
                </View>

                <WalletBalance style={styles.walletBalance} />
              </View>
              <View style={styles.balanceWrapper}>
                <GasAccountBalance account={gasAccountInfo} />
              </View>
            </View>
          )}
        </AddressItem>
      </TouchableOpacity>
    </AddressItemShadowView>
  );
});

export const SelectGasAccountList = ({
  onChange,
  value: selectedAccount,
  listHeader,
}: {
  onChange?: (account: Account) => void;
  value?: Account;
  listHeader?: ReactElement;
}) => {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({
    getStyle: getStyles,
  });

  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });

  const filterAccounts = useMemo(
    () => [...filterMyAccounts(accounts)],
    [accounts],
  );

  const _list = useSortAddressList(filterAccounts);

  const cachedAccountsWithGasAccountBalance =
    useAccountsWithGasAccountBalance();

  const { data: gasAccountInfoDict } = useRequest(
    async () => {
      const res = await Promise.all(
        _list.map(item => {
          return openapi
            .getGasAccountInfoV2({
              id: item.address,
            })
            .catch(() => null);
        }),
      );
      const dict: Record<string, GasAccountInfo> = {};
      const updatedAccountsWithBalance: {
        address: string;
        type: string;
        brandName: string;
      }[] = [];
      _list.forEach(({ address, type, brandName }, index) => {
        const info = res[index]?.account;
        if (!info) {
          return;
        }
        dict[address.toLowerCase()] = info;
        if (Number(info.balance || 0) > 0) {
          updatedAccountsWithBalance.push({ address, type, brandName });
        }
      });
      storeApiGasAccount.setAccountsWithGasAccountBalance(
        updatedAccountsWithBalance,
      );
      return dict;
    },
    {
      cacheKey: 'batch-fetch-gas-account-info',
    },
  );

  const list = useMemo(() => {
    const cachedAddresses = new Set(
      cachedAccountsWithGasAccountBalance.map(item =>
        item.address.toLowerCase(),
      ),
    );

    // Stable sort: addresses without a GasAccount balance keep the wallet order.
    return sortBy(_list, item => {
      const address = item.address.toLowerCase();
      if (!gasAccountInfoDict) {
        return cachedAddresses.has(address) ? -1 : 0;
      }
      return -Number(gasAccountInfoDict[address]?.balance || 0);
    });
  }, [_list, gasAccountInfoDict, cachedAccountsWithGasAccountBalance]);

  const renderItem = useCallback(
    ({ item }: { item: KeyringAccountWithAlias }) => (
      <GasAccountListItem
        account={item}
        gasAccountInfo={gasAccountInfoDict?.[item.address.toLowerCase()]}
        isSelected={isSameAccount(item, selectedAccount)}
        onPress={onChange}
      />
    ),
    [gasAccountInfoDict, onChange, selectedAccount],
  );

  return (
    <BottomSheetFlatList
      data={list}
      keyExtractor={getAccountIdentityKey}
      renderItem={renderItem}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        <View style={styles.empty}>
          <RcIconEmptyCC color={colors2024['neutral-foot']} />
          <Text style={styles.emptyText}>
            {t('component.AccountSelectPopup.noAvailableAddress')}
          </Text>
        </View>
      }
    />
  );
};

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  listContent: {
    minHeight: 364,
    paddingHorizontal: 20,
    paddingBottom: 44,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyText: {
    marginTop: 16,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    color: colors2024['neutral-foot'],
  },

  accountItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors2024['neutral-bg-1'],
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    marginBottom: 12,
  },

  accountItemSelected: {
    backgroundColor: colors2024['brand-light-1'],
    borderColor: colors2024['brand-light-2'],
  },

  itemInner: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  balanceWrapper: {
    marginLeft: 'auto',
  },

  itemContent: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    gap: 4,
  },

  walletNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  walletName: {
    // Leave room for the check next to a long name.
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-foot'],
  },

  walletAddress: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-secondary'],
  },

  walletBalance: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
}));
