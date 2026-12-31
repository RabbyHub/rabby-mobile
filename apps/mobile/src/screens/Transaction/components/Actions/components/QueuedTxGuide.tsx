import { useAccountSelectModalCtx } from '@/components/AccountSelectModalTx/hooks';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import { apisTransactionHistory } from '@/core/apis/transactionHistory';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { storeApiAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { findTxSigningAccount } from '@/utils/account';
import { navigationRef } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useHistoryLayerNavigation } from '../../../historyLayerNavigation';
import { openHistoryAtPendingTx } from '../../../utils/openHistoryAtPendingTx';
import { makeHistoryDetailColors } from '../../detailColors';

/** Tells that the tx waits for an earlier one, and leads to that one. */
export const QueuedTxGuide = ({ data }: { data: TransactionGroup }) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { isUnderContext, fnCloseModal } = useAccountSelectModalCtx();
  const historyLayer = useHistoryLayerNavigation();
  const [loading, setLoading] = useState(false);
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleViewFirst = useMemoizedFn(async () => {
    if (loading) {
      return;
    }
    const { address, chainId, nonce } = data;
    const getRouteKey = () =>
      historyLayer
        ? historyLayer.getCurrentRouteKey()
        : navigationRef.getCurrentRoute()?.key;
    const routeKey = getRouteKey();
    // the user may have left, or this tx got confirmed: its result stays shown
    const isStillHere = () =>
      isMountedRef.current && getRouteKey() === routeKey;

    setLoading(true);
    try {
      const accounts = storeApiAccounts.getAccounts();
      const account =
        findTxSigningAccount(accounts, data) ||
        accounts.find(item => isSameAddress(item.address, address));
      const firstNonce = await apisTransactionHistory.refreshFirstPendingNonce({
        address,
        chainId,
        account,
      });
      if (!isStillHere()) {
        return;
      }
      if (!account || firstNonce === undefined || firstNonce > nonce) {
        throw new Error('No pending transaction to locate');
      }
      const target = { address, chainId, nonce: firstNonce };
      if (historyLayer) {
        historyLayer.backToPendingTx(target);
        return;
      }
      await openHistoryAtPendingTx({
        target,
        account,
        closeModal: isUnderContext ? fnCloseModal : undefined,
      });
    } catch (error) {
      console.error('[QueuedTxGuide] locate first tx failed', error);
      if (isStillHere()) {
        toast.info(t('page.transactions.detail.FirstTxNotFound'));
      }
    } finally {
      setLoading(false);
    }
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {t('page.transactions.detail.QueuedTitle')}
      </Text>
      <Text style={styles.desc}>
        {t('page.transactions.detail.QueuedDesc')}
      </Text>
      <Button
        type="ghost"
        height={44}
        containerStyle={styles.button}
        buttonStyle={styles.buttonInner}
        titleStyle={styles.buttonTitle}
        title={t('page.transactions.detail.ViewFirstTx')}
        // or Android keeps announcing "busy" once loading is over
        accessibilityLabel={t('page.transactions.detail.ViewFirstTx')}
        loading={loading}
        onPress={handleViewFirst}
      />
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  container: {
    marginHorizontal: 8,
    padding: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: makeHistoryDetailColors({ isLight, colors2024 }).cardInner,
  },
  title: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  desc: {
    marginTop: 4,
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  button: {
    marginTop: 12,
  },
  buttonInner: {
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 0,
    backgroundColor: colors2024['brand-light-1'],
  },
  buttonTitle: {
    fontSize: 16,
  },
}));
