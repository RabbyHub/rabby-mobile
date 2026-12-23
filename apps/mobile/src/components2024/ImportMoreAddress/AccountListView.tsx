import { toast } from '@/components2024/Toast';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { addressUtils } from '@rabby-wallet/base-utils';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { AccountListItem, ViewAccount } from './AccountListItem';
import { PlaceholderView } from './PlaceholderView';
import { Text } from '@/components/Typography';

const { isSameAddress } = addressUtils;

export interface Props {
  /** Where the listed addresses come from, e.g. the seed phrase or Ledger */
  title: string;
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
const FooterComponent = () => <View style={{ height: 84 }} />;

export const AccountListView: React.FC<Props> = ({
  title,
  accounts,
  currentAccounts,
  selectedAccounts,
  handleSelectIndex,
  loading,
  brandName,
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerText}>{title}</Text>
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
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item: account }) => {
          const isImported = currentAccounts.some(a =>
            isSameAddress(a.address, account.address),
          );
          const isSelected = selectedAccounts.some(a =>
            isSameAddress(a.address, account.address),
          );

          const onPress = () => {
            if (isImported) {
              toast.success(t('page.newAddress.ledger.imported'));
              return;
            }
            handleSelectIndex(account.address, account.index);
          };

          return (
            <AccountListItem
              account={account}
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
  separator: {
    height: 8,
  },
}));
