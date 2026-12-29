import { toast } from '@/components2024/Toast';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { formatAssetUsdValue } from '@/utils/number';
import { ellipsisAddress } from '@/utils/address';
import { isNumber } from 'lodash';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { WalletIcon } from '../WalletIcon/WalletIcon';
import { Text } from '@/components/Typography';
import { SelectableAddressItem } from '../SelectableAddressItem';

export type ViewAccount = {
  address: string;
  index: number;
  aliasName?: string;
};

export interface Props {
  account: ViewAccount;
  brandName: string;
  balance?: number;
  balanceLoading: boolean;
  onSelect: (address: string, index: number) => void;
  isImported?: boolean;
  isSelected?: boolean;
}

const ImportedBadge: React.FC = () => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{t('page.newAddress.hd.imported')}</Text>
    </View>
  );
};

export const AccountListItem = React.memo(function AccountListItem({
  account,
  brandName,
  balance,
  balanceLoading,
  onSelect,
  isSelected,
  isImported,
}: Props) {
  const { t } = useTranslation();
  const onPress = () => {
    if (isImported) {
      toast.success(t('page.newAddress.ledger.imported'));
      return;
    }
    onSelect(account.address, account.index);
  };
  const { styles } = useTheme2024({ getStyle });
  const displayName = account.aliasName || ellipsisAddress(account.address);

  return (
    <SelectableAddressItem
      icon={
        <WalletIcon
          type={brandName}
          address={account.address}
          width={46}
          height={46}
          style={styles.walletIcon}
        />
      }
      title={displayName}
      balance={isNumber(balance) ? formatAssetUsdValue(balance) : undefined}
      balanceLoading={balanceLoading}
      badge={isImported ? <ImportedBadge /> : undefined}
      selected={isImported || isSelected}
      disabled={isImported}
      onPress={onPress}
    />
  );
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  walletIcon: {
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    backgroundColor: colors2024['brand-light-1'],
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  badgeText: {
    color: colors2024['brand-default'],
    fontWeight: '700',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
  },
}));
