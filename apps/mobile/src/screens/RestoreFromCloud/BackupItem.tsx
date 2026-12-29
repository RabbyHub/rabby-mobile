import { createGetStyles2024 } from '@/utils/styles';
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { RcIconCheckedFilledCC, RcIconUncheckCC } from '@/assets/icons/common';
import dayjs from 'dayjs';
import React from 'react';
import { AddressAndCopy } from '@/components/Address/AddressAndCopy';
import { isNumber, noop } from 'lodash';
import { formatUsdValue } from '@/utils/number';
import { getAccountBalance } from '@/components/HDSetting/util';
import { isAddress } from 'web3-utils';
import { useTranslation } from 'react-i18next';
import { BackupData } from '@/core/utils/cloudBackup';
import { Text } from '@/components/Typography';

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    root: {
      borderWidth: 1,
      borderColor: 'transparent',
      borderRadius: 8,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-card-1'],
    },
    rootSelected: {
      borderColor: colors['blue-default'],
    },
    rootImported: {
      opacity: 0.5,
      borderColor: 'transparent',
    },
    body: {
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    bodyTitle: {
      color: colors2024['neutral-title-1'],
      fontSize: 18,
      fontWeight: '500',
      lineHeight: 20,
    },
    bodyDesc: {
      color: colors2024['neutral-foot'],
      fontSize: 12,
      marginTop: 6,
      lineHeight: 14,
    },
    footer: {
      padding: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors['neutral-line'],
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    itemBalance: {
      color: colors2024['neutral-body'],
      fontSize: 14,
    },
    itemAddress: {
      fontSize: 15,
    },
    importedText: {
      color: colors2024['neutral-foot'],
      fontSize: 14,
      marginLeft: 6,
    },
    imported: {
      flexDirection: 'row',
    },
  }),
);

interface BackupItemProps {
  item: BackupData;
  index: number;
  onPress: () => void;
  selected: boolean;
  imported: boolean;
  style?: StyleProp<ViewStyle>;
}
export const BackupItem: React.FC<BackupItemProps> = ({
  item,
  selected,
  imported,
  onPress,
  index,
  style,
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle: getStyles });
  const [balance, setBalance] = React.useState<number>();
  const createdAtStr = React.useMemo(
    () => dayjs(Number(item.createdAt)).format('YYYY-MM-DD HH:mm'),
    [item.createdAt],
  );
  React.useEffect(() => {
    if (!isAddress(item.address)) {
      return;
    }
    getAccountBalance(item.address, true).then(setBalance);
  }, [item.address]);

  if (!isAddress(item.address)) {
    return null;
  }

  return (
    <TouchableOpacity
      onPress={imported ? noop : onPress}
      style={StyleSheet.flatten([
        styles.root,
        selected && styles.rootSelected,
        imported && styles.rootImported,
        style,
      ])}>
      <View style={styles.body}>
        <View>
          <Text style={styles.bodyTitle}>Seed Phrase {index + 1}</Text>
          <Text style={styles.bodyDesc}>
            {t('page.newAddress.seedPhrase.backupRestoreCreatedAt')}
            {createdAtStr}
          </Text>
        </View>
        {imported ? (
          <View style={styles.imported}>
            <RcIconCheckedFilledCC width={16} height={16} />
            <Text style={styles.importedText}>
              {t('page.newAddress.seedPhrase.backupRestoreImported')}
            </Text>
          </View>
        ) : selected ? (
          <RcIconCheckedFilledCC width={24} height={24} />
        ) : (
          <RcIconUncheckCC width={24} height={24} />
        )}
      </View>
      <View style={styles.footer}>
        <AddressAndCopy address={item.address} style={styles.itemAddress} />
        {isNumber(balance) && (
          <Text style={styles.itemBalance}>{formatUsdValue(balance)}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
};
