import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { formatAssetUsdValue } from '@/utils/number';
import { ellipsisAddress } from '@/utils/address';
import { isNumber } from 'lodash';
import React from 'react';
import { View } from 'react-native';
import { WalletIcon } from '../WalletIcon/WalletIcon';
import { Text } from '@/components/Typography';
import { SelectableAddressItem } from '../SelectableAddressItem';

export type ViewAccount = {
  address: string;
  index: number;
  balance?: number | null;
  aliasName?: string;
};

export interface Props {
  account: ViewAccount;
  brandName: string;
  onPress?: () => void;
  isImported?: boolean;
  isSelected?: boolean;
}

const ImportedBadge: React.FC = () => {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>Imported</Text>
    </View>
  );
};

export const AccountListItem: React.FC<Props> = ({
  account,
  brandName,
  onPress,
  isSelected,
  isImported,
}) => {
  const displayName = account.aliasName || ellipsisAddress(account.address);

  return (
    <SelectableAddressItem
      icon={
        <WalletIcon
          type={brandName}
          address={account.address}
          width={46}
          height={46}
          style={{ borderRadius: 12, borderCurve: 'continuous' }}
        />
      }
      title={displayName}
      balance={
        isNumber(account.balance)
          ? formatAssetUsdValue(account.balance)
          : undefined
      }
      badge={isImported ? <ImportedBadge /> : undefined}
      selected={isImported || isSelected}
      disabled={isImported}
      onPress={onPress}
    />
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    backgroundColor: colorsTurbo['brand-light-1'],
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  badgeText: {
    color: colorsTurbo['brand-default'],
    fontWeight: '700',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
  },
}));
