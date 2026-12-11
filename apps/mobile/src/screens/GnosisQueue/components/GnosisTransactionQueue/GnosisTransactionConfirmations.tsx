import type { SafeTransactionItem } from '@rabby-wallet/gnosis-sdk/dist/api';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { RcIconTagYou } from '@/assets/icons/address';
import { RcIconCheckedFilledCC, RcIconUncheckCC } from '@/assets/icons/common';
import { NameAndAddress } from '@/components/NameAndAddress';
import { useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Typography';

interface TransactionConfirmationsProps {
  confirmations: SafeTransactionItem['confirmations'];
  threshold: number;
  owners: string[];
}

export const GnosisTransactionConfirmations = React.memo(
  ({ confirmations, threshold, owners }: TransactionConfirmationsProps) => {
    const { t } = useTranslation();
    const {
      styles,
      colors2024,
      classicalColors: themeColors,
    } = useTheme2024({ getStyle: getStyles });
    const { accounts: visibleAccounts } = useAccounts({
      disableAutoFetch: true,
    });

    return (
      <View style={styles.txConfirm}>
        <View style={styles.txConfirmHead}>
          {confirmations.length >= threshold ? (
            <Text style={styles.txConfirmTitle}>
              {t('page.signTx.enoughSafeSigCollected')}
            </Text>
          ) : (
            <Text style={styles.txConfirmTitle}>
              <Text style={styles.number}>
                {threshold - confirmations.length}
              </Text>{' '}
              more confirmation needed
            </Text>
          )}
        </View>
        <View>
          {owners.map(owner => {
            const isChecked = confirmations.find(confirm =>
              isSameAddress(confirm.owner, owner),
            );
            const isTagYou = visibleAccounts.find(account =>
              isSameAddress(account.address, owner),
            );
            return (
              <View style={[styles.listItem]} key={owner}>
                {isChecked ? (
                  <RcIconCheckedFilledCC style={styles.iconCheck} />
                ) : (
                  <RcIconUncheckCC style={styles.iconCheck} />
                )}
                <NameAndAddress
                  address={owner}
                  nameStyle={[styles.nameStyle, styles.selected]}
                  addressStyle={[styles.addressStyle, styles.selected]}
                  style={styles.nameAndAddress}
                  hideCopy
                />
                {isTagYou ? <RcIconTagYou /> : null}
              </View>
            );
          })}
        </View>
      </View>
    );
  },
);

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    txConfirm: {
      backgroundColor: colors['neutral-card-2'],
      borderRadius: 6,
      borderCurve: 'continuous',
    },
    txConfirmHead: {
      padding: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors['neutral-line'],
    },
    txConfirmTitle: {
      fontSize: 13,
      color: colors2024['neutral-foot'],
    },
    number: {
      fontWeight: '500',
      color: colors2024['neutral-title-1'],
    },
    listItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      minWidth: 0,
    },
    iconCheck: {
      width: 16,
      height: 16,
    },
    nameAndAddress: {
      flexShrink: 1,
      minWidth: 0,
    },
    nameStyle: {
      fontSize: 15,
      fontWeight: '500',
      lineHeight: 18,
      color: colors2024['neutral-foot'],
    },
    addressStyle: {
      fontSize: 15,
      fontWeight: '500',
      lineHeight: 18,
      color: colors2024['neutral-foot'],
    },
    selected: {
      color: colors2024['neutral-title-1'],
    },
  }),
);
