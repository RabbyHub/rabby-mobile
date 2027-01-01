import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { apiProvider } from '@/core/apis';
import { apiCustomTestnet } from '@/core/apis/customTestnet';
import { sendRequest } from '@/core/apis/sendRequest';
import { apisTransactionHistory } from '@/core/apis/transactionHistory';
import { getTransactionHistoryListSnapshot } from '@/core/serviceApi/transactionHistory';
import type {
  TransactionGroup,
  TransactionHistoryItem,
} from '@/core/services/transactionHistory';
import { useAccounts } from '@/hooks/account';
import { useSwitchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import type { Account } from '@/types/account';
import { findTxSigningAccount } from '@/utils/account';
import { findChain } from '@/utils/chain';
import { EVENTS, eventBus } from '@/utils/events';
import { intToHex } from '@/utils/number';
import {
  getFirstPendingNonces,
  getPendingTxPosition,
} from '@/utils/pendingTxQueue';
import { createGetStyles2024 } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import { maxBy } from 'lodash';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

type ReplaceType = 'speedUp' | 'cancel';

/**
 * What a speed up does not carry over. Without them it would be another tx: an
 * EIP-7702 revoke that revokes nothing, or a Tempo batch without its calls.
 */
const NOT_CARRIED_OVER = ['authorizationList', 'calls', 'keyAuthorization'];

const checkCanSpeedUp = (rawTx: object) =>
  NOT_CARRIED_OVER.every(field => {
    const value = (rawTx as Record<string, unknown>)[field];
    return Array.isArray(value) ? !value.length : !value;
  });

const isSameTx = (a: TransactionHistoryItem, b: TransactionHistoryItem) =>
  a.hash && b.hash ? a.hash === b.hash : a.reqId === b.reqId;

/**
 * Cancel / Speed Up for the first pending transaction of an address on a
 * network. Both only open the signing flow, the user still confirms there.
 */
export const PendingTxActions = ({
  data,
  style,
  speedUpColor,
}: {
  data: TransactionGroup;
  style?: StyleProp<ViewStyle>;
  speedUpColor?: string;
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { switchSceneSigningAccount } = useSwitchSceneCurrentAccount();
  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const [replacing, setReplacing] = useState<ReplaceType | null>(null);
  const isReplacingRef = useRef(false);
  const canSpeedUp = checkCanSpeedUp(data.maxGasTx.rawTx);

  // what is shown may be a poll behind the queue
  const checkIsReplaceable = () => {
    const { pendings } = getTransactionHistoryListSnapshot(data.address);
    const latest = pendings.find(
      item =>
        item.chainId === data.chainId &&
        item.nonce === data.nonce &&
        item.nonceKey === data.nonceKey,
    );
    if (!latest || latest.isNonceUsed) {
      toast.info(t('page.activities.signedTx.tips.nonceUsed'));
      return false;
    }
    if (
      getPendingTxPosition(getFirstPendingNonces(pendings), latest) !== 'first'
    ) {
      toast.info(t('page.activities.signedTx.tips.canNotCancel'));
      return false;
    }
    if (!isSameTx(latest.maxGasTx, data.maxGasTx)) {
      // already replaced: show that tx first, it is the one to act on
      eventBus.emit(EVENTS.RELOAD_TX, { addressList: [data.address] });
      return false;
    }
    return true;
  };

  // The nonce can be used up without this device knowing: a new tx with it
  // would only fail. Refuses only when the network says so.
  const checkIsNonceUsed = async (account: Account) => {
    try {
      const nextNonce = await apisTransactionHistory.settleUsedNonces({
        address: data.address,
        chainId: data.chainId,
        account,
      });
      return data.nonce < nextNonce;
    } catch (error) {
      console.error('[PendingTxActions] check nonce failed', error);
      return false;
    }
  };

  /**
   * Requests a tx with the same nonce and a higher gas price. It replaces the
   * tx shown: speeding up a cancel must not bring the canceled tx back.
   */
  const replaceTx = async (type: ReplaceType) => {
    const { maxGasTx } = data;
    const account = findTxSigningAccount(accounts, data);
    const chain = findChain({ id: data.chainId });
    if (!account) {
      throw new Error('No account find');
    }
    if (!chain) {
      throw new Error('Unknown chain');
    }
    if (await checkIsNonceUsed(account)) {
      toast.info(t('page.activities.signedTx.tips.nonceUsed'));
      return;
    }

    await switchSceneSigningAccount('MultiHistory', account);
    try {
      const gasLevels = chain.isTestnet
        ? await apiCustomTestnet.getCustomTestnetGasMarket({
            chainId: chain.id,
          })
        : await apiProvider.gasMarketV2({ chain, tx: maxGasTx.rawTx }, account);
      const gasPrice = intToHex(
        Math.round(
          Math.max(
            Number(
              maxGasTx.rawTx.gasPrice || maxGasTx.rawTx.maxFeePerGas || 0,
            ) * 2,
            maxBy(gasLevels, level => level.price)?.price || 0,
          ),
        ),
      );
      const tx =
        type === 'speedUp'
          ? {
              from: maxGasTx.rawTx.from,
              value: maxGasTx.rawTx.value,
              data: maxGasTx.rawTx.data,
              nonce: maxGasTx.rawTx.nonce,
              chainId: maxGasTx.rawTx.chainId,
              to: maxGasTx.rawTx.to,
              gasPrice,
              isSpeedUp: true,
              reqId: maxGasTx.reqId,
            }
          : {
              from: maxGasTx.rawTx.from,
              to: maxGasTx.rawTx.from,
              gasPrice,
              value: '0x0',
              chainId: data.chainId,
              nonce: intToHex(data.nonce),
              isCancel: true,
              reqId: maxGasTx.reqId,
            };

      // the queue may have changed while the nonce and gas were read
      if (!checkIsReplaceable()) {
        return;
      }
      await sendRequest({
        data: { method: 'eth_sendTransaction', params: [tx] },
        session: INTERNAL_REQUEST_SESSION,
        account,
      }).catch(error => {
        // rejected by the user, or already reported by the signing flow
        console.error(error);
      });
    } finally {
      await switchSceneSigningAccount('MultiHistory', null);
    }
  };

  const handleReplaceTx = async (type: ReplaceType) => {
    if (isReplacingRef.current) {
      return;
    }
    isReplacingRef.current = true;
    setReplacing(type);
    try {
      await replaceTx(type);
    } catch (error) {
      console.error(error);
      toast.error((error as Error).message);
    } finally {
      isReplacingRef.current = false;
      setReplacing(null);
    }
  };

  const handlePress = useMemoizedFn((type: ReplaceType) => {
    if (!isReplacingRef.current && checkIsReplaceable()) {
      handleReplaceTx(type);
    }
  });

  // labelled, or Android keeps announcing "busy" once loading is over
  return (
    <View style={[styles.container, style]}>
      <Button
        type="plain"
        height={BUTTON_HEIGHT}
        containerStyle={styles.button}
        buttonStyle={styles.buttonInner}
        titleStyle={styles.title}
        title={t('page.transactions.detail.Cancel')}
        accessibilityLabel={t('page.transactions.detail.Cancel')}
        loading={replacing === 'cancel'}
        disabled={replacing === 'speedUp'}
        onPress={() => handlePress('cancel')}
      />
      <Button
        type="primary"
        noShadow
        height={BUTTON_HEIGHT}
        containerStyle={styles.button}
        // left to Button while it shows the loading or disabled color
        buttonStyle={[
          styles.buttonInner,
          !!speedUpColor &&
            !replacing &&
            canSpeedUp && { backgroundColor: speedUpColor },
        ]}
        titleStyle={styles.title}
        title={t('page.transactions.detail.SpeedUp')}
        accessibilityLabel={t('page.transactions.detail.SpeedUp')}
        loading={replacing === 'speedUp'}
        disabled={replacing === 'cancel' || !canSpeedUp}
        onPress={() => handlePress('speedUp')}
      />
    </View>
  );
};

const BUTTON_HEIGHT = 40;

const getStyle = createGetStyles2024(() => ({
  container: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    flex: 1,
  },
  buttonInner: {
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  title: {
    fontSize: 14,
  },
}));
