import { RcIconHistoryCC } from '@/assets2024/icons/browser';
import { bindHasPendingTxListener } from '@/core/serviceApi/transactionHistory';
import { useTheme2024 } from '@/hooks/theme';
import { HomePendingSpinner } from '@/screens/Home/components/HomePending';
import React, { useEffect, useState } from 'react';
import { useActiveDappAccount } from '../BrowserHistoryLayer/useActiveDappAccount';

const ICON_SIZE = 18;

function useHasPendingTx(address: string | undefined) {
  // Keeps whose tx is pending, so another wallet never shows this one's state.
  const [pendingAddress, setPendingAddress] = useState<string>();

  useEffect(() => {
    if (!address) {
      return;
    }
    let isActive = true;
    let unsubscribe: (() => void) | undefined;

    bindHasPendingTxListener(address, hasPendingTx => {
      if (isActive) {
        setPendingAddress(hasPendingTx ? address : undefined);
      }
    })
      .then(dispose => {
        if (isActive) {
          unsubscribe = dispose;
        } else {
          dispose();
        }
      })
      .catch(error => {
        console.error('[BrowserHistoryEntryIcon] watch pending failed', error);
      });

    return () => {
      isActive = false;
      unsubscribe?.();
    };
  }, [address]);

  return !!address && pendingAddress === address;
}

/** Spins while the wallet that the current dapp is connected with has a pending tx. */
export const BrowserHistoryEntryIcon = () => {
  const { colors2024 } = useTheme2024();
  const hasPendingTx = useHasPendingTx(useActiveDappAccount()?.address);

  return hasPendingTx ? (
    <HomePendingSpinner size={ICON_SIZE} />
  ) : (
    <RcIconHistoryCC
      width={ICON_SIZE}
      height={ICON_SIZE}
      color={colors2024['neutral-title-1']}
    />
  );
};
