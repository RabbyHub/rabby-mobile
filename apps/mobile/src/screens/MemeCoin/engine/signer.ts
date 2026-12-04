import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { normalizeTxParams } from '@/components/Approval/components/SignTx/util';
import { resolveStoredGasSelection } from '@/components2024/MiniSignV2/domain/gasSelection';
import type {
  GasSelectionOptions,
  SignerConfig,
} from '@/components2024/MiniSignV2/domain/types';
import { SignatureManager } from '@/components2024/MiniSignV2/state/SignatureManager';
import type { Account } from '@/core/startupServices/preference';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import { assertMemeTradeAccount } from './accountGuard';

const USER_CANCELLED = 'User cancelled';

/**
 * Marks every leg's txs, swap or bridge, as MemeCoin's own: a leg's nonce and
 * pre-exec follow the run's earlier legs still pending on the chain, and
 * nothing else.
 */
export const MEME_COIN_TX_GA = { preExecScope: PRE_EXEC_SCOPE.MemeCoin };

export type HeadlessDirectSigner = {
  prefetch(txs: Tx[]): Promise<void>;
  openDirect(txs: Tx[]): Promise<string[]>;
  close(): void;
};

/**
 * Not added to the MiniSign registry on purpose: no portal UI and no direct-mode
 * transparent overlay, so several chains can sign concurrently (spec §5.1).
 * Reuses MiniSign's gas-fee threshold via checkGasFeeTooHigh.
 * Requires isHideErrorUI, otherwise a failure would wait for an error UI that never renders.
 */
export const createHeadlessDirectSigner = ({
  account,
}: {
  account: Account;
}): HeadlessDirectSigner => {
  assertMemeTradeAccount(account);
  const instance = new SignatureManager();
  const config: SignerConfig = {
    account,
    autoUseGasFree: true,
    checkGasFeeTooHigh: true,
    ga: MEME_COIN_TX_GA,
  };

  const gasSelectionOf = (tx: Tx): GasSelectionOptions => {
    const { isSwap, isBridge, isSend, isSpeedUp, isCancel } =
      normalizeTxParams(tx);
    return {
      flags: { isSwap, isBridge, isSend, isSpeedUp, isCancel },
      lastSelection: resolveStoredGasSelection({ gasLevel: 'normal' }),
    };
  };

  return {
    async prefetch(txs) {
      await instance.prefetch({
        txs,
        config,
        gasSelection: gasSelectionOf(txs[0]),
      });
    },
    async openDirect(txs) {
      if (!(await ensureWalletUnlockedForAction())) {
        throw USER_CANCELLED;
      }
      return instance.openDirect(
        {
          txs,
          config,
          enableSecurityEngine: false,
          gasSelection: gasSelectionOf(txs[0]),
        },
        { isHideErrorUI: true },
      );
    },
    close() {
      instance.close();
    },
  };
};
