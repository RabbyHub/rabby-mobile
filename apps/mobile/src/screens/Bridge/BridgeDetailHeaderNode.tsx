import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useTheme2024 } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { createGetStyles2024 } from '@/utils/styles';
import { Text } from '@/components/Typography';

/**
 * Route-level header content for the bridge detail page.
 *
 * Data is published by the screen through `navigation.setParams`, so the header
 * is declared once on the route and never swaps header type after mount.
 */
export function BridgeDetailHeaderNode({
  title,
  address,
  accountType,
}: {
  title?: string;
  address?: string;
  accountType?: string;
}) {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const displayTitle = title ?? t('page.bridge.title');

  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{displayTitle}</Text>
      <View style={styles.headerAccount}>
        {address && accountType ? (
          <WalletIcon
            type={accountType as any}
            address={address}
            style={styles.headerWallet}
          />
        ) : null}
        {address ? (
          <Text style={styles.headerAddress}>{ellipsisAddress(address)}</Text>
        ) : null}
      </View>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  header: { alignItems: 'center', gap: 2 },
  headerTitle: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 24,
    color: colors2024['neutral-title-1'],
  },
  headerAccount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerWallet: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  headerAddress: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    color: colors2024['neutral-foot'],
  },
}));
