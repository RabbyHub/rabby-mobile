import { useCallback, useEffect, useMemo, useRef } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { navigateToHomeWithAccount } from '@/hooks/homeNavigation';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { useRoute } from '@react-navigation/native';
import { useAccounts } from '@/hooks/account';
import { useSortAddressList } from '../Address/useSortAddressList';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import addressBalanceStore from '@/store/balance';
import { syncMultiAddressesHistory } from '@/databases/hooks/history';
import { accountEvents } from '@/core/apis/account';
import { Button } from '@/components2024/Button';
import type { AddressItem } from '@/components2024/WalletSuccessCard';
import { WalletSuccessCard } from '@/components2024/WalletSuccessCard';

export const SyncExtensionAccountSuccessfulScreen = () => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { top, bottom } = useSafeAreaInsets();
  const columnInset = useSystemColumnInset();

  const navigation = useRabbyAppNavigation();

  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'AddressNavigatorParamList',
        'SyncExtensionAccountSuccess'
      >
    >();
  const navState = route.params;

  const { accounts: acc, fetchAccounts } = useAccounts();

  const list = useSortAddressList(acc);
  const newAccounts = useMemo(
    () => navState?.newAccounts ?? [],
    [navState?.newAccounts],
  );

  const matchedAccounts = useMemo(
    () =>
      list.filter(account =>
        newAccounts.some(
          newAccount =>
            isSameAddress(account.address, newAccount.address) &&
            account.type === (newAccount.type || newAccount.brandName),
        ),
      ),
    [list, newAccounts],
  );

  const fallbackAccounts = useMemo(
    () =>
      newAccounts.map(account => ({
        ...account,
        type: account.type || account.brandName,
        brandName: account.brandName || account.type,
        aliasName: account.aliasName || '',
        balance: account.balance || 0,
        evmBalance: account.evmBalance || 0,
      })),
    [newAccounts],
  );

  // The global account store may still be refreshing immediately after extension
  // sync, especially when first-time password setup also updates keychain state.
  const accounts = matchedAccounts.length ? matchedAccounts : fallbackAccounts;
  const balanceSnapshots = addressBalanceStore.useAddressesSnapshot(
    useMemo(() => {
      return accounts.map(account => account.address.toLowerCase());
    }, [accounts]),
  );
  const balanceAccounts = useMemo(() => {
    const balanceMap = balanceSnapshots.reduce(
      (result, snapshot) => {
        if (snapshot.value) {
          result[snapshot.address] = snapshot.value;
        }

        return result;
      },
      {} as Record<
        string,
        {
          totalBalance: number;
          evmBalance: number;
        }
      >,
    );

    return accounts.map(account => {
      const balance = balanceMap[account.address.toLowerCase()];
      return {
        ...account,
        balance: balance?.totalBalance ?? account.balance ?? 0,
        evmBalance: balance?.evmBalance ?? account.evmBalance ?? 0,
      };
    });
  }, [accounts, balanceSnapshots]);

  const initialSyncKey = useMemo(() => {
    return Array.from(
      new Set(
        fallbackAccounts.map(
          account =>
            `${account.address.toLowerCase()}::${
              account.type || account.brandName || ''
            }`,
        ),
      ),
    )
      .sort()
      .join('|');
  }, [fallbackAccounts]);
  const syncedKeyRef = useRef('');

  useEffect(() => {
    if (!initialSyncKey || syncedKeyRef.current === initialSyncKey) {
      return;
    }
    syncedKeyRef.current = initialSyncKey;

    const syncTargets =
      matchedAccounts.length >= fallbackAccounts.length
        ? matchedAccounts
        : fallbackAccounts;

    addressBalanceStore.batchGetTotalBalance(
      syncTargets.map(account => account.address),
      true,
      {
        scene: 'SyncExtension',
        requester: 'SyncExtensionAccountSuccessfulScreen',
        endpoint: 'openapi.getTotalBalanceV2',
      },
    );
    syncMultiAddressesHistory(syncTargets.slice(0, 5).map(e => e.address));

    accountEvents.emit('ACCOUNT_ADDED', {
      accounts: syncTargets,
      scene: 'syncExtension',
    });
  }, [fallbackAccounts, initialSyncKey, matchedAccounts]);

  const sortedList = useSortAddressList(
    balanceAccounts?.length ? balanceAccounts : accounts,
  );

  const addressItems: AddressItem[] = useMemo(
    () =>
      sortedList.map(account => ({
        address: account.address,
        brandName: account.type,
        showBalance: true,
      })),
    [sortedList],
  );

  const singleAccount = sortedList.length === 1 ? sortedList[0] : null;
  const confirmingRef = useRef(false);

  const handleConfirm = useCallback(async () => {
    if (confirmingRef.current) {
      return;
    }
    confirmingRef.current = true;
    try {
      // 强制刷新 accountStore（覆盖 2s 缓存与批量同步场景），避免新同步账户或备注在首页丢失
      await fetchAccounts({ force: true });
      navigateToHomeWithAccount(singleAccount, { navigation });
    } finally {
      confirmingRef.current = false;
    }
  }, [fetchAccounts, navigation, singleAccount]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.keyboardAvoidingView,
        {
          paddingLeft: columnInset.left,
          paddingRight: columnInset.right,
        },
      ]}>
      <View style={[styles.container, { paddingTop: top }]}>
        {addressItems.length > 0 && (
          <WalletSuccessCard
            style={styles.card}
            disableAutoFetchBalance
            title={
              singleAccount
                ? t('page.importSuccess.titleImported')
                : t('page.importSuccess.titleMultiple', {
                    count: sortedList.length,
                  })
            }
            addresses={addressItems}
          />
        )}
      </View>

      <View style={[styles.footer, { paddingBottom: bottom + 20 }]}>
        <Button
          containerStyle={styles.btnContainer}
          type="primary"
          title={
            singleAccount
              ? t('page.importSuccess.viewAddress')
              : t('global.Done')
          }
          onPress={handleConfirm}
        />
      </View>
    </KeyboardAvoidingView>
  );
};

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  keyboardAvoidingView: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors2024['neutral-bg-1'],
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    flex: 1,
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  btnContainer: {
    width: '100%',
  },
}));
