import { getAccountBalance } from '@/components/HDSetting/util';
import { toast } from '@/components2024/Toast';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { addressUtils } from '@rabby-wallet/base-utils';
import PQueue from 'p-queue';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View, ViewToken } from 'react-native';
import { AccountListItem, ViewAccount } from './AccountListItem';
import { PlaceholderView } from './PlaceholderView';
import { Text } from '@/components/Typography';

const { isSameAddress } = addressUtils;

export const INITIAL_BALANCE_FETCH_COUNT = 8;
export const BALANCE_FETCH_INTERVAL_MS = 1000;
export const BALANCE_FETCH_INTERVAL_CAP = 8;

export const VIEWABILITY_CONFIG = {
  minimumViewTime: 200,
  itemVisiblePercentThreshold: 30,
};

type BalanceState = {
  balance?: number;
  loading: boolean;
};

export interface Props {
  accounts: ViewAccount[];
  currentAccounts: ViewAccount[];
  selectedAccounts: ViewAccount[];
  handleSelectIndex: (address: string, index: number) => void;
  loading?: boolean;
  brandName: string;
  seedPhraseIndex?: number;
}

export type { ViewAccount } from './AccountListItem';

const FOOTER_PADDING = 36;
const LOADING_PLACEHOLDER_HEIGHT = 60;
const staticStyles = StyleSheet.create({
  footer: {
    height: 84,
  },
  separator: {
    height: 8,
  },
});
const FooterComponent = () => <View style={staticStyles.footer} />;
const ItemSeparator = () => <View style={staticStyles.separator} />;

export const AccountListView: React.FC<Props> = ({
  accounts,
  currentAccounts,
  selectedAccounts,
  handleSelectIndex,
  loading,
  brandName,
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const [balanceMap, setBalanceMap] = React.useState<
    Record<string, BalanceState>
  >({});
  const requestedRef = React.useRef<Set<string>>(new Set());
  const mountedRef = React.useRef(true);
  const balanceQueueRef = React.useRef<PQueue | null>(null);
  if (!balanceQueueRef.current) {
    balanceQueueRef.current = new PQueue({
      interval: BALANCE_FETCH_INTERVAL_MS,
      intervalCap: BALANCE_FETCH_INTERVAL_CAP,
      concurrency: BALANCE_FETCH_INTERVAL_CAP,
    });
  }

  React.useEffect(() => {
    mountedRef.current = true;
    const queue = balanceQueueRef.current;
    const requested = requestedRef.current;
    return () => {
      mountedRef.current = false;
      queue?.clear();
      requested.clear();
    };
  }, []);

  const ensureBalances = React.useCallback((addresses: string[]) => {
    const queue = balanceQueueRef.current;
    if (!queue) {
      return;
    }

    addresses.forEach(address => {
      const key = address.toLowerCase();
      if (requestedRef.current.has(key)) {
        return;
      }
      requestedRef.current.add(key);

      queue
        .add(() => getAccountBalance(address))
        .then(balance => {
          if (!mountedRef.current) {
            return;
          }
          setBalanceMap(prev => ({
            ...prev,
            [key]: {
              balance: typeof balance === 'number' ? balance : undefined,
              loading: false,
            },
          }));
        })
        .catch(() => {
          if (!mountedRef.current) {
            return;
          }
          setBalanceMap(prev => ({
            ...prev,
            [key]: { loading: false },
          }));
        });
    });
  }, []);

  React.useEffect(() => {
    if (!accounts.length) {
      return;
    }
    ensureBalances(
      accounts.slice(0, INITIAL_BALANCE_FETCH_COUNT).map(a => a.address),
    );
  }, [accounts, ensureBalances]);

  const handleViewableItemsChanged = React.useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const visibleAddresses = viewableItems
        .filter(token => token.isViewable !== false && token.item?.address)
        .map(token => (token.item as ViewAccount).address);
      if (visibleAddresses.length) {
        ensureBalances(visibleAddresses);
      }
    },
    [ensureBalances],
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerText}>
          {t('page.manageAddress.seed-phrase')}
        </Text>
      </View>
      <FlatList
        style={styles.list}
        contentContainerStyle={
          selectedAccounts?.length
            ? {
                paddingBottom:
                  FOOTER_PADDING + (loading ? LOADING_PLACEHOLDER_HEIGHT : 0),
              }
            : undefined
        }
        data={accounts}
        keyExtractor={item => `${item.index}-${item.address}`}
        onViewableItemsChanged={handleViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        ItemSeparatorComponent={ItemSeparator}
        renderItem={({ item: account }) => {
          const isImported = currentAccounts.some(a =>
            isSameAddress(a.address, account.address),
          );
          const isSelected = selectedAccounts.some(a =>
            isSameAddress(a.address, account.address),
          );
          const balanceState = balanceMap[account.address.toLowerCase()];
          const accountWithBalance: ViewAccount = balanceState
            ? {
                ...account,
                balance: balanceState.balance,
                balanceLoading: balanceState.loading,
              }
            : {
                ...account,
                balanceLoading: true,
              };

          const onPress = () => {
            if (isImported) {
              toast.success(t('page.newAddress.ledger.imported'));
              return;
            }
            handleSelectIndex(account.address, account.index);
          };

          return (
            <AccountListItem
              account={accountWithBalance}
              brandName={brandName}
              key={account.address}
              isImported={isImported}
              isSelected={isSelected}
              onPress={onPress}
            />
          );
        }}
        ListFooterComponent={
          loading ? (
            <PlaceholderView />
          ) : selectedAccounts?.length ? (
            <FooterComponent />
          ) : null
        }
      />
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  root: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
    paddingVertical: 16,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  headerText: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  list: {
    width: '100%',
    paddingHorizontal: 12,
  },
}));
