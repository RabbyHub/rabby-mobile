import {
  HYPE_CORE_DEPOSIT_WALLET,
  PERPS_MINI_USD_VALUE,
  PerpsOpenOrderType,
} from '@/constant/perps';
import { apisPerps } from '@/core/apis';
import { requestETHRpc } from '@/core/apis/provider';
import { getTransactionHistoryListSnapshot } from '@/core/serviceApi/transactionHistory';
import { isPerpsUnifiedCollateralMode } from '@/hooks/perps/actions/enableUnifiedAccount';
import { setPerpsAgentUnifiedAccount } from '@/hooks/perps/actions/setAgentUnifiedAccount';
import { getSimpleWithdrawalBridgeAsset } from '@/hooks/perps/funding/simpleWithdrawalHistory';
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
  type UserNonFundingLedgerUpdates,
} from '@rabby-wallet/hyperliquid-sdk';
import { useMemoizedFn, useUnmountedRef } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { useWalletOrderActivity } from './walletOrderActivity';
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
const DEPOSIT_LEDGER_LOOKBACK_MS = 10 * 60 * 1000;
export const RELAY_HYPERLIQUID_SOLVER_ADDRESS =
  '0xf70da97812cb96acdf810712aa562db8dfa3dbef';

export type WalletDepositRoute = 'arbDirect' | 'hypeDirect' | 'bridge';

type InboundUsdcCredit = {
  kind: 'deposit' | 'send' | 'internalTransfer';
  hash: string;
  sender: string;
  time: number;
  usdc: number;
  fingerprint: string;
};

const extractInboundUsdcCredit = (
  item: UserNonFundingLedgerUpdates,
  accountAddress: string,
): InboundUsdcCredit | null => {
  const hash = (item.hash || '').toLowerCase();
  const delta = item.delta;
  if (!delta) {
    return null;
  }
  if (delta.type === 'deposit') {
    const usdc = Number(delta.usdc || 0);
    if (!(usdc > 0)) {
      return null;
    }
    return {
      kind: 'deposit',
      hash,
      sender: '',
      time: item.time,
      usdc,
      fingerprint: `deposit:${hash}:${item.time}:${usdc}`,
    };
  }
  if (delta.type === 'internalTransfer') {
    const fee = Number((delta as { fee?: string }).fee || 0);
    const usdc = Number(delta.usdc || 0) - fee;
    if (!(usdc > 0)) {
      return null;
    }
    return {
      kind: 'internalTransfer',
      hash,
      sender: '',
      time: item.time,
      usdc,
      fingerprint: `internalTransfer:${hash}:${item.time}:${usdc}`,
    };
  }
  if (delta.type === 'send') {
    const destination = delta.destination || '';
    const user = delta.user || '';
    if (!destination || !isSameAddress(destination, accountAddress)) {
      return null;
    }
    // Exclude internal spot <-> perps self-transfers and bridge withdrawals.
    if (
      (user && isSameAddress(user, destination)) ||
      getSimpleWithdrawalBridgeAsset(destination)
    ) {
      return null;
    }
    const token = (delta.token || 'USDC').toUpperCase();
    if (token !== 'USDC' && !token.startsWith('USDC:')) {
      return null;
    }
    const usdc = Number(delta.usdcValue ?? delta.amount ?? 0);
    if (!(usdc > 0)) {
      return null;
    }
    return {
      kind: 'send',
      hash,
      sender: user.toLowerCase(),
      time: item.time,
      usdc,
      fingerprint: `send:${hash}:${item.time}:${usdc}:${user.toLowerCase()}`,
    };
  }
  return null;
};

const buildBaselineLedgerCounts = (
  entries: readonly UserNonFundingLedgerUpdates[],
  accountAddress: string,
): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const credit = extractInboundUsdcCredit(entry, accountAddress);
    if (credit) {
      counts.set(credit.fingerprint, (counts.get(credit.fingerprint) || 0) + 1);
    }
  }
  return counts;
};

const findMatchedWalletDepositCredit = ({
  entries,
  accountAddress,
  txHash,
  depositRoute,
  bridgeId,
  expectedReceiveUsd,
  baselineCounts,
  minFallbackTime,
}: {
  entries: readonly UserNonFundingLedgerUpdates[];
  accountAddress: string;
  txHash: string;
  depositRoute: WalletDepositRoute;
  bridgeId?: string;
  expectedReceiveUsd: number;
  baselineCounts: ReadonlyMap<string, number> | null;
  minFallbackTime: number;
}): InboundUsdcCredit | null => {
  const remainingBaseline = baselineCounts ? new Map(baselineCounts) : null;
  const normalizedTxHash = txHash.toLowerCase();
  const newCredits: InboundUsdcCredit[] = [];

  for (const entry of entries) {
    const credit = extractInboundUsdcCredit(entry, accountAddress);
    if (!credit) {
      continue;
    }
    if (remainingBaseline) {
      const seen = remainingBaseline.get(credit.fingerprint) || 0;
      if (seen > 0) {
        remainingBaseline.set(credit.fingerprint, seen - 1);
        continue;
      }
    } else if (depositRoute !== 'arbDirect' && credit.time < minFallbackTime) {
      continue;
    }
    newCredits.push(credit);
  }

  if (depositRoute === 'arbDirect') {
    return (
      newCredits.find(
        credit => credit.kind === 'deposit' && credit.hash === normalizedTxHash,
      ) ?? null
    );
  }

  if (depositRoute === 'hypeDirect') {
    const tolerance = Math.max(0.05, expectedReceiveUsd * 0.01);
    const matches = newCredits.filter(
      credit =>
        credit.kind === 'send' &&
        isSameAddress(credit.sender, HYPE_CORE_DEPOSIT_WALLET) &&
        Math.abs(credit.usdc - expectedReceiveUsd) <= tolerance,
    );
    return matches.length === 1 ? matches[0] : null;
  }

  // Cross-chain bridge: never match Arb Bridge2 deposits or HyperEVM direct
  // deposits. Require tight quote alignment, prefer/enforce the known bridge
  // solver sender when Relay is used, and never guess between ambiguous rows.
  const bridgeTolerance = Math.max(0.15, expectedReceiveUsd * 0.03);
  const inBandBridgeCredits = newCredits.filter(
    credit =>
      (credit.kind === 'send' || credit.kind === 'internalTransfer') &&
      (!credit.sender ||
        !isSameAddress(credit.sender, HYPE_CORE_DEPOSIT_WALLET)) &&
      Math.abs(credit.usdc - expectedReceiveUsd) <= bridgeTolerance,
  );
  if (!inBandBridgeCredits.length) {
    return null;
  }

  const relayMatches = inBandBridgeCredits.filter(
    credit =>
      credit.kind === 'send' &&
      !!credit.sender &&
      isSameAddress(credit.sender, RELAY_HYPERLIQUID_SOLVER_ADDRESS),
  );
  if (bridgeId?.trim().toLowerCase() === 'relay') {
    return relayMatches.length === 1 ? relayMatches[0] : null;
  }
  if (relayMatches.length === 1) {
    return relayMatches[0];
  }
  return inBandBridgeCredits.length === 1 ? inBandBridgeCredits[0] : null;
};

type SourceTxStatus = 'pending' | 'confirmed' | 'failed';

const checkSourceTxStatus = async ({
  accountAddress,
  txHash,
  sourceChainServerId,
}: {
  accountAddress: string;
  txHash: string;
  sourceChainServerId?: string;
}): Promise<SourceTxStatus> => {
  if (isDepositTxFailed(accountAddress, txHash)) {
    return 'failed';
  }
  const normalizedHash = txHash.toLowerCase();
  try {
    const { completeds } = getTransactionHistoryListSnapshot(accountAddress);
    const completedGroup = completeds.find(group =>
      group.txs.some(tx => tx.hash?.toLowerCase() === normalizedHash),
    );
    if (completedGroup) {
      return completedGroup.isFailed ||
        completedGroup.isSubmitFailed ||
        completedGroup.isWithdrawed
        ? 'failed'
        : 'confirmed';
    }
  } catch {
    // Fall through to RPC receipt check.
  }
  if (!sourceChainServerId) {
    return 'confirmed';
  }
  try {
    const receipt = await requestETHRpc<{ status?: string } | null>(
      {
        method: 'eth_getTransactionReceipt',
        params: [txHash],
      },
      sourceChainServerId,
      perpsStore.getState().currentPerpsAccount,
    );
    if (!receipt) {
      return 'pending';
    }
    if (receipt.status === '0x0' || receipt.status === '0') {
      return 'failed';
    }
    return 'confirmed';
  } catch {
    return 'pending';
  }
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
  depositUsdValue?: number;
  depositRoute?: WalletDepositRoute;
  sourceChainServerId?: string;
  bridgeId?: string;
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

  const runWalletOrder = useMemoizedFn(
    async (
      {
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
      },
      {
        dismissRunToast,
        showRunLoading,
      }: {
        dismissRunToast: () => void;
        showRunLoading: (message: string) => void;
      },
    ): Promise<boolean> => {
      const isCurrent = () =>
        isSameAddress(
          perpsStore.getState().currentPerpsAccount?.address || '',
          accountAddress,
        );

      // Snapshot pre-broadcast ledger credits so settlement requires a matching
      // Hyperliquid deposit/inbound credit (never triggered by unrelated margin
      // release from closing positions, self-transfers, or other deposits).
      const sdk = apisPerps.getPerpsSDK();
      const depositRoute: WalletDepositRoute = order.depositRoute ?? 'bridge';
      const ledgerStartTime = Math.max(
        0,
        Date.now() - DEPOSIT_LEDGER_LOOKBACK_MS,
      );
      let baselineLedgerCounts: Map<string, number> | null = null;
      try {
        const baselineEntries = await sdk.info.getUserNonFundingLedgerUpdates(
          accountAddress,
          ledgerStartTime,
        );
        if (Array.isArray(baselineEntries)) {
          baselineLedgerCounts = buildBaselineLedgerCounts(
            baselineEntries,
            accountAddress,
          );
        }
      } catch {
        // Fall back to timestamp filtering if pre-broadcast ledger fetch fails.
      }
      const broadcastStartedAt = Date.now();

      // For direct-sign accounts, biometrics already completed before entering
      // this callback so we can show "Depositing..." immediately. For hardware /
      // external signers, wait until broadcast finishes so the toast does not
      // obscure the interactive signing modal.
      if (isSelfSign) {
        showRunLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      const txHash = await broadcastDeposit();
      if (!txHash || !isCurrent()) {
        dismissRunToast();
        return false;
      }

      if (!isSelfSign) {
        showRunLoading(t('page.perpsDetail.PerpsWalletOrderStatus.depositing'));
      }

      onDepositBroadcasted?.();

      const deadline = Date.now() + WALLET_DEPOSIT_TIMEOUT_MS;
      let settledAvailable = 0;
      let matchedDepositUsd: number | null = null;
      let arrived = false;
      let depositFailed = false;
      let sourceTxConfirmed = depositRoute === 'arbDirect';

      while (Date.now() < deadline && isCurrent()) {
        if (!sourceTxConfirmed) {
          const sourceStatus = await checkSourceTxStatus({
            accountAddress,
            txHash,
            sourceChainServerId: order.sourceChainServerId,
          });
          if (sourceStatus === 'failed') {
            depositFailed = true;
            break;
          }
          if (sourceStatus === 'confirmed') {
            sourceTxConfirmed = true;
          }
        } else if (isDepositTxFailed(accountAddress, txHash)) {
          depositFailed = true;
          break;
        }

        if (sourceTxConfirmed) {
          try {
            const ledgerEntries = await sdk.info.getUserNonFundingLedgerUpdates(
              accountAddress,
              ledgerStartTime,
            );
            const matchedCredit = Array.isArray(ledgerEntries)
              ? findMatchedWalletDepositCredit({
                  entries: ledgerEntries,
                  accountAddress,
                  txHash,
                  depositRoute,
                  bridgeId: order.bridgeId,
                  expectedReceiveUsd: order.expectedReceiveUsd,
                  baselineCounts: baselineLedgerCounts,
                  minFallbackTime: broadcastStartedAt - 60_000,
                })
              : null;
            if (matchedCredit) {
              const liveAvailable = await readLiveUsdcAvailableUsd(
                accountAddress,
              );
              const minUsableAvailable =
                Math.min(order.targetMargin, matchedCredit.usdc) * 0.5;
              if (liveAvailable > 0 && liveAvailable >= minUsableAvailable) {
                settledAvailable = liveAvailable;
                matchedDepositUsd = matchedCredit.usdc;
                arrived = true;
                break;
              }
            }
          } catch {
            // Ignore transient poll errors and retry until timeout.
          }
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
        targetMargin: Math.min(
          order.targetMargin,
          matchedDepositUsd ?? order.expectedReceiveUsd,
        ),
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

  const executeWalletFundedOpen = useMemoizedFn(
    async (params: Parameters<typeof runWalletOrder>[0]) => {
      // Claim before the baseline request, including calls from other markets.
      if (useWalletOrderActivity.getState().busy) {
        return false;
      }
      useWalletOrderActivity.setState({ busy: true });
      let hideToast: (() => void) | undefined;
      const dismissRunToast = () => {
        hideToast?.();
        hideToast = undefined;
      };
      try {
        return await runWalletOrder(params, {
          dismissRunToast,
          showRunLoading: message => {
            dismissRunToast();
            hideToast = showWalletOrderLoadingToast(
              message,
              WALLET_DEPOSIT_TIMEOUT_MS + 30_000,
            );
          },
        });
      } finally {
        useWalletOrderActivity.setState({ busy: false });
        dismissRunToast();
      }
    },
  );

  return {
    executeWalletFundedOpen,
  };
};
