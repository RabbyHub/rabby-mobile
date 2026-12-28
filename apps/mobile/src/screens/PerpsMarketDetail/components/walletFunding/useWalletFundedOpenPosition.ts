import { toast, toastIndicator } from '@/components2024/Toast';
import { PerpsOpenOrderType } from '@/constant/perps';
import { apisPerps } from '@/core/apis';
import {
  executeEnablePerpsUnifiedAccount,
  isPerpsUnifiedCollateralMode,
} from '@/hooks/perps/actions/enableUnifiedAccount';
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
import { useMemoizedFn } from 'ahooks';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { computeSettledOpenPositionSize } from './walletFundingMath';

export const WALLET_DEPOSIT_POLL_INTERVAL_MS = 2000;
export const WALLET_DEPOSIT_TIMEOUT_MS = 60_000;
const POST_DEPOSIT_APPROVE_MAX_ATTEMPTS = 3;
const POST_DEPOSIT_APPROVE_RETRY_DELAY_MS = 1000;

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
  coin: string,
): Promise<number> => {
  const sdk = apisPerps.getPerpsSDK();
  const isUnified = isPerpsUnifiedCollateralMode(
    perpsStore.getState().userAbstraction,
  );
  // Wallet deposits (Bridge2 / Relay / CoreDepositWallet) settle into default
  // Perps USDC (or Spot USDC in unified mode), even when opening a HIP-3 market.
  const dex = getDexByCoin(coin);

  const [defaultClearinghouse, dexClearinghouse, spotState] = await Promise.all(
    [
      sdk.info.getClearingHouseState(address).catch(() => null),
      dex
        ? sdk.info.getClearingHouseState(address, dex).catch(() => null)
        : Promise.resolve(null),
      sdk.info.getSpotClearingHouseState(address).catch(() => null),
    ],
  );

  if (isUnified && spotState?.balances) {
    const usdc = spotState.balances.find(
      item => item.coin?.toUpperCase() === 'USDC',
    );
    if (usdc) {
      const avail = Math.max(
        0,
        Number(usdc.total || 0) - Number(usdc.hold || 0),
      );
      if (avail > 0) {
        return avail;
      }
    }
  }

  const defaultWithdrawable = Number(defaultClearinghouse?.withdrawable || 0);
  const dexWithdrawable = Number(dexClearinghouse?.withdrawable || 0);
  const spotUsdc = spotState?.balances?.find(
    item => item.coin?.toUpperCase() === 'USDC',
  );
  const spotAvailable = spotUsdc
    ? Math.max(0, Number(spotUsdc.total || 0) - Number(spotUsdc.hold || 0))
    : 0;

  return Math.max(defaultWithdrawable, dexWithdrawable, spotAvailable);
};

const ensureHip3UnifiedAccountSilently = async (
  isCurrent: () => boolean,
): Promise<void> => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account) {
    throw new Error('No currentPerpsAccount');
  }
  if (isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
    return;
  }

  const sdk = apisPerps.getPerpsSDK();
  try {
    await setPerpsAgentUnifiedAccount(sdk.exchange);
    await invalidateUserAbstractionCache(account.address);
    for (const delay of [100, 250, 500]) {
      await sleep(delay);
      if (!isCurrent()) {
        return;
      }
      await fetchUserAbstraction(account).catch(() => undefined);
      if (isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
        return;
      }
    }
  } catch {
    // Fall back to user-signed unified account enablement (silent for self-sign accounts).
  }

  if (!isCurrent()) {
    return;
  }
  if (!isPerpsUnifiedCollateralMode(perpsStore.getState().userAbstraction)) {
    await executeEnablePerpsUnifiedAccount(account);
  }
};

export const useWalletFundedOpenPosition = ({
  onEnsureApproveStatus,
  handleOpenPosition,
}: {
  onEnsureApproveStatus?: () => Promise<unknown>;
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
  const activeRunIdRef = useRef(0);
  const hideToastRef = useRef<(() => void) | null>(null);

  const dismissCurrentToast = useMemoizedFn(() => {
    hideToastRef.current?.();
    hideToastRef.current = null;
  });

  const showTopLoading = useMemoizedFn((message: string) => {
    dismissCurrentToast();
    hideToastRef.current = toastIndicator(message, {
      isTop: true,
      duration: WALLET_DEPOSIT_TIMEOUT_MS + 30_000,
    });
  });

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
      const runId = ++activeRunIdRef.current;
      const isCurrent = () => {
        const currentAddr =
          perpsStore.getState().currentPerpsAccount?.address || '';
        return (
          activeRunIdRef.current === runId &&
          isSameAddress(currentAddr, accountAddress)
        );
      };

      // For direct-sign accounts, biometrics already completed before entering
      // this callback so we can show "Depositing..." immediately. For hardware /
      // external signers, wait until broadcast finishes so the toast does not
      // obscure the interactive signing modal.
      if (isSelfSign) {
        showTopLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      let txHash: string | undefined;
      try {
        txHash = await broadcastDeposit();
      } catch (error) {
        if (isCurrent()) {
          dismissCurrentToast();
        }
        throw error;
      }

      if (!txHash || !isCurrent()) {
        dismissCurrentToast();
        return false;
      }

      if (!isSelfSign) {
        showTopLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      onDepositBroadcasted?.();

      const minExpectedIncrease = Math.max(
        0.5,
        Math.min(order.expectedReceiveUsd * 0.5, 2),
      );
      const deadline = Date.now() + WALLET_DEPOSIT_TIMEOUT_MS;
      let settledAvailable = 0;
      let arrived = false;

      while (Date.now() < deadline && isCurrent()) {
        try {
          const liveAvailable = await readLiveUsdcAvailableUsd(
            accountAddress,
            order.coin,
          );
          const delta = liveAvailable - order.baselineAvailableUsd;
          if (delta >= minExpectedIncrease && liveAvailable > 0) {
            settledAvailable = liveAvailable;
            arrived = true;
            break;
          }
        } catch {
          // Ignore transient poll errors and retry until timeout.
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          break;
        }
        await sleep(Math.min(WALLET_DEPOSIT_POLL_INTERVAL_MS, remaining));
      }

      if (!isCurrent()) {
        dismissCurrentToast();
        return false;
      }

      if (!arrived) {
        dismissCurrentToast();
        toast.error(t('page.perpsDetail.PerpsWalletOrderStatus.timedOut'), {
          position: toast.positions.TOP + 80,
          duration: 4000,
        });
        return false;
      }

      // Deposit arrived: refresh state, ensure Hyperliquid approval
      // (approveBuilderFee for self-sign; approveAgent + approveBuilderFee for
      // hardware/external signers), then submit order.
      if (isSelfSign) {
        showTopLoading(
          t('page.perpsDetail.PerpsWalletOrderStatus.submittingOrder'),
        );
      } else {
        // Hide loading toast before hardware/external approve signing modal
        dismissCurrentToast();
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
            dismissCurrentToast();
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
          dismissCurrentToast();
          if (isCurrent() && !isUserRejectedError(approveError)) {
            const msg =
              approveError instanceof Error
                ? approveError.message
                : String(approveError);
            toast.error(msg, {
              position: toast.positions.TOP + 80,
              duration: 4000,
            });
          }
          return false;
        }
      }

      if (!isCurrent()) {
        dismissCurrentToast();
        return false;
      }

      // HIP-3 (non-default DEX) requires Unified Account to collateralize with
      // USDC; silently enable it after deposit settles and approval succeeds.
      if (getDexByCoin(order.coin)) {
        try {
          await ensureHip3UnifiedAccountSilently(isCurrent);
        } catch (error) {
          dismissCurrentToast();
          if (isCurrent()) {
            const msg = error instanceof Error ? error.message : String(error);
            toast.error(msg, {
              position: toast.positions.TOP + 80,
              duration: 4000,
            });
          }
          return false;
        }
      }

      if (!isCurrent()) {
        dismissCurrentToast();
        return false;
      }

      if (!isSelfSign) {
        showTopLoading(
          t('page.perpsDetail.PerpsWalletOrderStatus.submittingOrder'),
        );
      }

      const finalSize = computeSettledOpenPositionSize({
        targetMargin: Math.min(order.targetMargin, order.expectedReceiveUsd),
        settledAvailable,
        leverage: order.leverage,
        bothFee: order.bothFee,
        effectivePx: order.effectivePx,
        szDecimals: order.szDecimals,
      });

      if (Number(finalSize) <= 0) {
        dismissCurrentToast();
        toast.error(
          t('page.perpsDetail.PerpsOpenPositionPopup.insufficientBalance'),
          {
            position: toast.positions.TOP + 80,
          },
        );
        return false;
      }

      const openRes = await handleOpenPosition({
        coin: order.coin,
        size: finalSize,
        leverage: order.leverage,
        marginMode: order.marginMode,
        direction: order.direction,
        midPx: order.midPx,
        tpTriggerPx: order.tpTriggerPx,
        slTriggerPx: order.slTriggerPx,
        orderType: order.orderType,
        limitPx: order.limitPx,
        silentToast: true,
      });

      if (!isCurrent()) {
        dismissCurrentToast();
        return false;
      }

      dismissCurrentToast();
      if (openRes) {
        toast.success(t('page.perpsDetail.PerpsWalletOrderStatus.submitted'), {
          position: toast.positions.TOP + 80,
          duration: 3000,
        });
        return true;
      }

      return false;
    },
  );

  return {
    executeWalletFundedOpen,
  };
};
