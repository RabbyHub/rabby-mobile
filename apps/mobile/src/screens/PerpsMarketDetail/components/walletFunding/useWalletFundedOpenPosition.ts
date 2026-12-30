import { PERPS_MINI_USD_VALUE, PerpsOpenOrderType } from '@/constant/perps';
import { apisPerps } from '@/core/apis';
import { getTransactionHistoryListSnapshot } from '@/core/serviceApi/transactionHistory';
import { isPerpsUnifiedCollateralMode } from '@/hooks/perps/actions/enableUnifiedAccount';
import { setPerpsAgentUnifiedAccount } from '@/hooks/perps/actions/setAgentUnifiedAccount';
import {
  fetchClearinghouseStateHttp,
  fetchUserAbstraction,
  getDexByCoin,
  invalidateUserAbstractionCache,
  perpsStore,
} from '@/hooks/perps/usePerpsStore';
import { sleep } from '@/utils/async';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  USDC_TOKEN_ID,
  UserAbstractionResp,
} from '@rabby-wallet/hyperliquid-sdk';
import { useMemoizedFn, useUnmountedRef } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { computeSettledOpenPositionSize } from './walletFundingMath';
import {
  showWalletOrderErrorToast,
  showWalletOrderLoadingToast,
  showWalletOrderSuccessToast,
} from './walletFundingToast';

export const WALLET_DEPOSIT_POLL_INTERVAL_MS = 2000;
export const WALLET_DEPOSIT_TIMEOUT_MS = 60_000;
export const WALLET_ORDER_MAX_PRICE_CHANGE_RATIO = 0.01;
const POST_DEPOSIT_APPROVE_MAX_ATTEMPTS = 3;
const POST_DEPOSIT_APPROVE_RETRY_DELAY_MS = 1000;

// Module-level active run & global toast ownership so leaving PerpsMarketDetail
// after broadcasting the deposit does not silently abort settlement polling,
// order submission, or final success/failure feedback.
let activeWalletOrderRunId = 0;
let activeWalletOrderHideToast: (() => void) | null = null;

const dismissActiveWalletOrderToast = () => {
  activeWalletOrderHideToast?.();
  activeWalletOrderHideToast = null;
};

const showActiveWalletOrderLoadingToast = (message: string) => {
  dismissActiveWalletOrderToast();
  activeWalletOrderHideToast = showWalletOrderLoadingToast(
    message,
    WALLET_DEPOSIT_TIMEOUT_MS + 30_000,
  );
};

export const isDepositTxFailed = (
  accountAddress: string,
  txHash: string,
): boolean => {
  if (!txHash) {
    return false;
  }
  const normalizedHash = txHash.toLowerCase();
  const state = perpsStore.getState();
  const localItems = [
    ...(state.localLoadingHistory || []),
    ...(state.hiddenLocalFundingHistory || []),
  ];
  if (
    localItems.some(item => {
      const hash = (item.sourceHash || item.hash || '').toLowerCase();
      return hash === normalizedHash && item.status === 'failed';
    })
  ) {
    return true;
  }

  try {
    const { completeds } = getTransactionHistoryListSnapshot(accountAddress);
    return completeds.some(
      group =>
        (group.isFailed || group.isSubmitFailed || group.isWithdrawed) &&
        group.txs.some(tx => tx.hash?.toLowerCase() === normalizedHash),
    );
  } catch {
    return false;
  }
};

export const readLiveMarkPrice = (
  coin: string,
  getLatestMarkPrice?: () => number,
): number => {
  const wsPrice = Number(getLatestMarkPrice?.() || 0);
  if (Number.isFinite(wsPrice) && wsPrice > 0) {
    return wsPrice;
  }
  const market = perpsStore.getState().marketDataMap?.[coin];
  const storePx = Number(market?.markPx || market?.midPx || 0);
  return Number.isFinite(storePx) && storePx > 0 ? storePx : 0;
};

const isUserRejectedError = (error: unknown) => {
  const code = (error as { code?: number } | null)?.code;
  if (code === 4001) {
    return true;
  }
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : '';
  return /user\s*(rejected|cancelled|canceled|denied)/i.test(msg);
};

export type PendingWalletOrderParams = {
  coin: string;
  targetMargin: number;
  expectedReceiveUsd: number;
  baselineAvailableUsd: number;
  leverage: number;
  bothFee: number;
  marginMode: 'cross' | 'isolated';
  direction: 'Long' | 'Short';
  midPx: string;
  effectivePx: number;
  szDecimals: number;
  tpTriggerPx?: string;
  slTriggerPx?: string;
  orderType?: PerpsOpenOrderType;
  limitPx?: string;
};

export const readLiveUsdcAvailableUsd = async (
  address: string,
): Promise<number> => {
  const sdk = apisPerps.getPerpsSDK();
  const userAbstraction = perpsStore.getState().userAbstraction;

  if (userAbstraction === UserAbstractionResp.portfolioMargin) {
    const spotState = await sdk.info.getSpotClearingHouseState(address);
    const entry = spotState?.tokenToAvailableAfterMaintenance?.find(
      ([tokenId]) => tokenId === USDC_TOKEN_ID,
    );
    return entry ? Math.max(0, Number(entry[1]) || 0) : 0;
  }

  if (userAbstraction === UserAbstractionResp.unifiedAccount) {
    const [defaultClearinghouse, spotState] = await Promise.all([
      sdk.info.getClearingHouseState(address),
      sdk.info.getSpotClearingHouseState(address),
    ]);
    const spotUsdc = spotState?.balances?.find(
      item => item.coin?.toUpperCase() === 'USDC',
    );
    const spotAvailable = spotUsdc
      ? Math.max(0, Number(spotUsdc.total || 0) - Number(spotUsdc.hold || 0))
      : 0;
    const defaultWithdrawable = Math.max(
      0,
      Number(defaultClearinghouse?.withdrawable || 0),
    );
    return spotAvailable + defaultWithdrawable;
  }

  // Manual / default mode: deposits settle into default Perps USDC.
  // Never include unrelated Spot balances that cannot fund a Perps order.
  const defaultClearinghouse = await sdk.info.getClearingHouseState(address);
  return Math.max(0, Number(defaultClearinghouse?.withdrawable || 0));
};

const ensureHip3UnifiedAccount = async ({
  isCurrent,
  onBeforePromptUser,
  onRequestConfirmEnableUnifiedAccount,
}: {
  isCurrent: () => boolean;
  onBeforePromptUser: () => void;
  onRequestConfirmEnableUnifiedAccount?: () => Promise<boolean>;
}): Promise<boolean> => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account) {
    throw new Error('No currentPerpsAccount');
  }
  if (isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
    return true;
  }

  const sdk = apisPerps.getPerpsSDK();
  try {
    await setPerpsAgentUnifiedAccount(sdk.exchange);
    await invalidateUserAbstractionCache(account.address);
    for (const delay of [100, 250, 500]) {
      await sleep(delay);
      if (!isCurrent()) {
        return false;
      }
      await fetchUserAbstraction(account).catch(() => undefined);
      if (isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
        return true;
      }
    }
  } catch {
    // Agent enablement failed; require explicit user confirmation before any
    // user-signed userSetAbstraction typed-data signature.
  }

  if (!isCurrent()) {
    return false;
  }
  if (isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
    return true;
  }

  if (!onRequestConfirmEnableUnifiedAccount) {
    return false;
  }

  onBeforePromptUser();
  const confirmed = await onRequestConfirmEnableUnifiedAccount();
  if (!confirmed || !isCurrent()) {
    return false;
  }
  return isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction);
};

export const useWalletFundedOpenPosition = ({
  onEnsureApproveStatus,
  onRequestConfirmEnableUnifiedAccount,
  handleOpenPosition,
  getLatestMarkPrice,
}: {
  onEnsureApproveStatus?: () => Promise<unknown>;
  onRequestConfirmEnableUnifiedAccount?: () => Promise<boolean>;
  getLatestMarkPrice?: () => number;
  handleOpenPosition: (params: {
    coin: string;
    size: string;
    leverage: number;
    marginMode: 'cross' | 'isolated';
    direction: 'Long' | 'Short';
    midPx: string;
    tpTriggerPx?: string;
    slTriggerPx?: string;
    orderType?: PerpsOpenOrderType;
    limitPx?: string;
    silentToast?: boolean;
  }) => Promise<
    | {
        oid: number;
        avgPx: string;
        totalSz: string;
      }
    | undefined
  >;
}) => {
  const { t } = useTranslation();
  const unmounted = useUnmountedRef();

  const executeWalletFundedOpen = useMemoizedFn(
    async ({
      accountAddress,
      isSelfSign = true,
      broadcastDeposit,
      order,
      onDepositBroadcasted,
    }: {
      accountAddress: string;
      isSelfSign?: boolean;
      broadcastDeposit: () => Promise<string | undefined>;
      order: PendingWalletOrderParams;
      onDepositBroadcasted?: () => void;
    }): Promise<boolean> => {
      const runId = ++activeWalletOrderRunId;
      const dismissRunToast = () => {
        if (activeWalletOrderRunId === runId) {
          dismissActiveWalletOrderToast();
        }
      };
      const showRunLoading = (message: string) => {
        if (activeWalletOrderRunId === runId) {
          showActiveWalletOrderLoadingToast(message);
        }
      };
      const isCurrent = () => {
        const currentAddr =
          perpsStore.getState().currentPerpsAccount?.address || '';
        return (
          activeWalletOrderRunId === runId &&
          isSameAddress(currentAddr, accountAddress)
        );
      };

      // Capture baseline using the exact same mode-aware reader used during
      // settlement polling so pre-existing balances never trigger false arrival.
      let baselineAvailableUsd = order.baselineAvailableUsd;
      try {
        baselineAvailableUsd = await readLiveUsdcAvailableUsd(accountAddress);
      } catch {
        // Fall back to caller-supplied baseline if pre-broadcast fetch fails.
      }

      // For direct-sign accounts, biometrics already completed before entering
      // this callback so we can show "Depositing..." immediately. For hardware /
      // external signers, wait until broadcast finishes so the toast does not
      // obscure the interactive signing modal.
      if (isSelfSign) {
        showRunLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      let txHash: string | undefined;
      try {
        txHash = await broadcastDeposit();
      } catch (error) {
        if (isCurrent()) {
          dismissRunToast();
        }
        throw error;
      }

      if (!txHash || !isCurrent()) {
        dismissRunToast();
        return false;
      }

      if (!isSelfSign) {
        showRunLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      onDepositBroadcasted?.();

      const minExpectedIncrease = Math.max(
        0.5,
        Math.min(order.expectedReceiveUsd * 0.5, 2),
      );
      const deadline = Date.now() + WALLET_DEPOSIT_TIMEOUT_MS;
      let settledAvailable = 0;
      let arrived = false;
      let depositFailed = false;

      while (Date.now() < deadline && isCurrent()) {
        if (isDepositTxFailed(accountAddress, txHash)) {
          depositFailed = true;
          break;
        }
        try {
          const liveAvailable = await readLiveUsdcAvailableUsd(accountAddress);
          const delta = liveAvailable - baselineAvailableUsd;
          if (delta >= minExpectedIncrease && liveAvailable > 0) {
            settledAvailable = liveAvailable;
            arrived = true;
            break;
          }
        } catch {
          // Ignore transient poll errors and retry until timeout.
        }
        if (isDepositTxFailed(accountAddress, txHash)) {
          depositFailed = true;
          break;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          break;
        }
        await sleep(Math.min(WALLET_DEPOSIT_POLL_INTERVAL_MS, remaining));
      }

      if (!isCurrent()) {
        dismissRunToast();
        return false;
      }

      if (depositFailed) {
        dismissRunToast();
        showWalletOrderErrorToast(t('page.gasAccount.depositFailed'));
        return false;
      }

      if (!arrived) {
        dismissRunToast();
        showWalletOrderErrorToast(
          t('page.perpsDetail.PerpsWalletOrderStatus.timedOut'),
        );
        return false;
      }

      // Deposit arrived: refresh state, ensure Hyperliquid approval
      // (approveBuilderFee for self-sign; approveAgent + approveBuilderFee for
      // hardware/external signers), then submit order.
      if (isSelfSign) {
        showRunLoading(
          t('page.perpsDetail.PerpsWalletOrderStatus.submittingOrder'),
        );
      } else {
        // Hide loading toast before hardware/external approve signing modal
        dismissRunToast();
      }

      try {
        await fetchClearinghouseStateHttp(getDexByCoin(order.coin));
      } catch {
        // Non-blocking refresh
      }

      if (onEnsureApproveStatus) {
        let approveError: unknown = null;
        const maxAttempts = isSelfSign ? POST_DEPOSIT_APPROVE_MAX_ATTEMPTS : 1;
        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
          if (!isCurrent()) {
            dismissRunToast();
            return false;
          }
          try {
            await onEnsureApproveStatus();
            approveError = null;
            break;
          } catch (error) {
            approveError = error;
            if (isUserRejectedError(error) || attempt >= maxAttempts) {
              break;
            }
            await sleep(POST_DEPOSIT_APPROVE_RETRY_DELAY_MS);
          }
        }

        if (approveError) {
          dismissRunToast();
          if (isCurrent() && !isUserRejectedError(approveError)) {
            const msg =
              approveError instanceof Error
                ? approveError.message
                : String(approveError);
            showWalletOrderErrorToast(msg);
          }
          return false;
        }
      }

      if (!isCurrent()) {
        dismissRunToast();
        return false;
      }

      // HIP-3 (non-default DEX) requires Unified Account to collateralize with
      // USDC. Try agent-based enablement first; if user-signed enablement is
      // needed, route through explicit EnableUnifiedAccountPopup confirmation
      // and abort order placement if declined (leaving deposited funds intact).
      if (getDexByCoin(order.coin)) {
        let unifiedReady = false;
        let promptedUser = false;
        try {
          unifiedReady = await ensureHip3UnifiedAccount({
            isCurrent,
            onBeforePromptUser: () => {
              promptedUser = true;
              dismissRunToast();
            },
            onRequestConfirmEnableUnifiedAccount,
          });
        } catch (error) {
          dismissRunToast();
          if (isCurrent()) {
            const msg = error instanceof Error ? error.message : String(error);
            showWalletOrderErrorToast(msg);
          }
          return false;
        }

        if (!unifiedReady || !isCurrent()) {
          dismissRunToast();
          return false;
        }

        if (promptedUser) {
          showRunLoading(
            t('page.perpsDetail.PerpsWalletOrderStatus.submittingOrder'),
          );
        }

        const postUnifiedAvailable = await readLiveUsdcAvailableUsd(
          accountAddress,
        ).catch(() => null);
        if (postUnifiedAvailable != null && postUnifiedAvailable > 0) {
          settledAvailable = postUnifiedAvailable;
        }
      }

      if (!isCurrent()) {
        dismissRunToast();
        return false;
      }

      if (!isSelfSign) {
        showRunLoading(
          t('page.perpsDetail.PerpsWalletOrderStatus.submittingOrder'),
        );
      }

      const initialPrice = Number(order.midPx) || 0;
      const livePrice = readLiveMarkPrice(
        order.coin,
        unmounted.current ? undefined : getLatestMarkPrice,
      );

      if (initialPrice > 0 && livePrice > 0) {
        const priceChangeRatio =
          Math.abs(livePrice - initialPrice) / initialPrice;
        if (priceChangeRatio > WALLET_ORDER_MAX_PRICE_CHANGE_RATIO) {
          dismissRunToast();
          showWalletOrderErrorToast(
            t('page.perpsDetail.PerpsWalletOrderStatus.priceChanged'),
          );
          return false;
        }
      }

      const executionMidPx = livePrice > 0 ? livePrice.toString() : order.midPx;
      const executionEffectivePx =
        order.orderType === 'limit'
          ? order.effectivePx
          : livePrice > 0
          ? livePrice
          : order.effectivePx;

      const finalSize = computeSettledOpenPositionSize({
        targetMargin: Math.min(order.targetMargin, order.expectedReceiveUsd),
        settledAvailable,
        leverage: order.leverage,
        bothFee: order.bothFee,
        effectivePx: executionEffectivePx,
        szDecimals: order.szDecimals,
      });

      const finalNotional = Number(finalSize) * executionEffectivePx;
      if (Number(finalSize) <= 0 || finalNotional < PERPS_MINI_USD_VALUE) {
        dismissRunToast();
        showWalletOrderErrorToast(
          Number(finalSize) <= 0
            ? t('page.perpsDetail.PerpsOpenPositionPopup.insufficientBalance')
            : t('page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize'),
        );
        return false;
      }

      const openRes = await handleOpenPosition({
        coin: order.coin,
        size: finalSize,
        leverage: order.leverage,
        marginMode: order.marginMode,
        direction: order.direction,
        midPx: executionMidPx,
        tpTriggerPx: order.tpTriggerPx,
        slTriggerPx: order.slTriggerPx,
        orderType: order.orderType,
        limitPx: order.limitPx,
        silentToast: true,
      });

      if (!isCurrent()) {
        dismissRunToast();
        return false;
      }

      dismissRunToast();
      if (openRes) {
        showWalletOrderSuccessToast(
          t('page.perpsDetail.PerpsWalletOrderStatus.submitted'),
        );
        return true;
      }

      return false;
    },
  );

  return {
    executeWalletFundedOpen,
  };
};
