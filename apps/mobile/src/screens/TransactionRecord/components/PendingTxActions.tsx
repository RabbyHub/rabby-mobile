import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { apiProvider } from '@/core/apis';
import { apiCustomTestnet } from '@/core/apis/customTestnet';
import { sendRequest } from '@/core/apis/sendRequest';
import { getTransactionHistoryListSnapshot } from '@/core/serviceApi/transactionHistory';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { useAccounts } from '@/hooks/account';
import { useSwitchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import { findTxSigningAccount } from '@/utils/account';
import { findChain } from '@/utils/chain';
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
 * Cancel / Speed Up for the first pending transaction of an address on a
 * network. Both only open the signing flow, the user still confirms there.
 */
export const PendingTxActions = ({
  data,
  style,
}: {
  data: TransactionGroup;
  style?: StyleProp<ViewStyle>;
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { switchSceneSigningAccount } = useSwitchSceneCurrentAccount();
  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const [replacing, setReplacing] = useState<ReplaceType | null>(null);
  const isReplacingRef = useRef(false);

  // what is shown may be a poll behind the queue
  const checkIsFirstPending = () => {
    const { pendings } = getTransactionHistoryListSnapshot(data.address);
    const latest = pendings.find(
      item => item.chainId === data.chainId && item.nonce === data.nonce,
    );
    const isFirst =
      !!latest &&
      getPendingTxPosition(getFirstPendingNonces(pendings), latest) === 'first';
    if (!isFirst) {
      toast.info(t('page.activities.signedTx.tips.canNotCancel'));
    }
    return isFirst;
  };

  /** Requests a tx with the same nonce and a higher gas price. */
  const replaceTx = async (type: ReplaceType) => {
    const { maxGasTx } = data;
    const originTx = data.originTx || maxGasTx;
    const account = findTxSigningAccount(accounts, data);
    const chain = findChain({ id: data.chainId });
    if (!account) {
      throw new Error('No account find');
    }
    if (!chain) {
      throw new Error('Unknown chain');
    }

    await switchSceneSigningAccount('MultiHistory', account);
    try {
      const gasLevels = chain.isTestnet
        ? await apiCustomTestnet.getCustomTestnetGasMarket({
            chainId: chain.id,
          })
        : await apiProvider.gasMarketV2(
            {
              chain,
              tx: type === 'speedUp' ? originTx.rawTx : maxGasTx.rawTx,
            },
            account,
          );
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
              from: originTx.rawTx.from,
              value: originTx.rawTx.value,
              data: originTx.rawTx.data,
              nonce: originTx.rawTx.nonce,
              chainId: originTx.rawTx.chainId,
              to: originTx.rawTx.to,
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
    if (!isReplacingRef.current && checkIsFirstPending()) {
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
        buttonStyle={styles.buttonInner}
        titleStyle={styles.title}
        title={t('page.transactions.detail.SpeedUp')}
        accessibilityLabel={t('page.transactions.detail.SpeedUp')}
        loading={replacing === 'speedUp'}
        disabled={replacing === 'cancel'}
        onPress={() => handlePress('speedUp')}
      />
    </View>
  );
};

const BUTTON_HEIGHT = 40;

const getStyle = createGetStyles2024(() => ({
  container: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
  },
  buttonInner: {
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  title: {
    fontSize: 16,
  },
}));
