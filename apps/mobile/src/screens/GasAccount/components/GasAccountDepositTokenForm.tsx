import {
  RcIconSwapBottomArrow,
  RcIconSwapReceiveInfo,
} from '@/assets/icons/swap';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import {
  afterBridgeTopUpGasAccount,
  afterTopUpGasAccount,
  buildGasAccountBridgeTxs,
  buildTopUpGasAccount,
  fetchGasAccountBridgeQuote,
  getGasAccountBridgeRawAmount,
} from '@/core/apis/gasAccount';
import { sendRequest } from '@/core/apis/sendRequest';
import type { Account } from '@/core/startupServices/preference';
import { useUsdInput } from '@/hooks/useUsdInput';
import { useAccounts } from '@/hooks/account';
import { useDepositSigner } from '@/hooks/useDepositSigner';
import { trackDepositBroadcasts } from '@/hooks/depositBatchProgress';
import { watchDepositNativeMaxFee } from '@/hooks/depositNativeMax';
import { DepositGasRow } from '@/components2024/MiniSignV2/components/DepositGasRow';
import { useTheme2024 } from '@/hooks/theme';
import { Skeleton } from '@rneui/themed';
import BigNumber from 'bignumber.js';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { InteractionManager, Keyboard, Platform, View } from 'react-native';
import { AssetAvatar, Tip } from '@/components';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { L2_DEPOSIT_ADDRESS_MAP } from '@/constant/gas-account';
import { useGasAccountMethods } from '@/screens/GasAccount/hooks';
import {
  storeApiGasAccount,
  useGasAccountBridgeSupportLoading,
  useGasAccountBridgeSupportUpdatedAt,
  gasAccountStore,
} from '@/screens/GasAccount/hooks/atom';
import type {
  GasAccountAvailableToken,
  GasAccountAvailableTokenRow,
} from '@/screens/GasAccount/hooks/useDepositTokenAvailability';
import {
  getGasAccountAvailableTokenFromRow,
  useGasAccountDepositAvailableTokens,
} from '@/screens/GasAccount/hooks/useDepositTokenAvailability';
import { Linear } from '@/screens/Transaction/components/SkeletonCard';
import { createGetStyles2024 } from '@/utils/styles';
import {
  filterMyAccounts,
  isAccountSupportDirectSign,
  isWatchOrSafeAccount,
} from '@/utils/account';
import { findChain, findChainByServerID } from '@/utils/chain';
import { formatUsdValue } from '@/utils/number';
import { getTokenSymbol, tokenItemToITokenItem } from '@/utils/token';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type {
  GasAccountBridgeQuote,
  Tx,
} from '@rabby-wallet/rabby-api/dist/types';
import { CHAINS_ENUM } from '@debank/common';
import { GasAccountDepositTokenPicker } from './GasAccountDepositTokenPicker';
import {
  getBridgeFromTokenAmount,
  getDepositAmountValidation,
  getDepositBalanceCopy,
  getDepositMaxUsdValue,
  getDepositMaxInput,
  getGasAccountPriceImpact,
  getMinDepositUsdValue,
  getNextDefaultQuoteToken,
} from './GasAccountDepositTokenForm.utils';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useMemoizedFn, useRequest } from 'ahooks';
import { openapi } from '@/core/request';
import { pollDepositStatus } from '@/core/apis/gasAccount';
import { toast } from '@/components2024/Toast';
import type { GasAccountTopUpWaitCallback } from './topUpContinuation';
import { apiProvider } from '@/core/apis';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import AuthButton from '@/components2024/AuthButton';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { apisTransactionHistory } from '@/core/apis/transactionHistory';
import {
  gasAccountServiceApi,
  getGasAccountLastDepositAccount,
} from '@/core/serviceApi/gasAccount';

type DepositAccount = Account;
type DepositRequest = {
  token: GasAccountAvailableToken;
  account: Account;
  amount: number;
};
type PreparedDeposit = {
  request: DepositRequest;
  txs: Tx[];
  quote?: GasAccountBridgeQuote;
  directParams?: Parameters<typeof buildTopUpGasAccount>[0];
};

const EMPTY_TXS: Tx[] = [];

const getInitialDepositToken = (
  availableTokenRows: GasAccountAvailableTokenRow[],
  lastDepositAccount?: Account,
) => {
  const findToken = (matcher: (token: GasAccountAvailableToken) => boolean) => {
    const row = availableTokenRows.find(item => {
      const token = getGasAccountAvailableTokenFromRow(item);
      return !!token && matcher(token);
    });

    return getGasAccountAvailableTokenFromRow(row) || undefined;
  };

  if (lastDepositAccount?.address) {
    const tokenByLastAccount = findToken(token =>
      isSameAddress(token.owner_addr || '', lastDepositAccount.address),
    );
    if (tokenByLastAccount) {
      return tokenByLastAccount;
    }
  }

  return (
    findToken(token => token.chain !== 'eth') ||
    getGasAccountAvailableTokenFromRow(availableTokenRows[0]) ||
    undefined
  );
};

const getNextDepositToken = (
  availableTokenRows: GasAccountAvailableTokenRow[],
  currentToken: GasAccountAvailableToken,
) => {
  const availableTokens = availableTokenRows
    .map(getGasAccountAvailableTokenFromRow)
    .filter((token): token is GasAccountAvailableToken => !!token);

  return getNextDefaultQuoteToken(availableTokens, currentToken);
};

export const GasAccountDepositTokenForm: React.FC<{
  visible?: boolean;
  onClose?(): void;
  onDeposit?(): Promise<void> | void;
  onWaitDepositResult?: GasAccountTopUpWaitCallback;
  minDepositPrice?: number;
  disableL2Deposit?: boolean;
}> = props => {
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const myAccounts = useMemo(
    () => filterMyAccounts(accounts) as Account[],
    [accounts],
  );
  const {
    availableTokenRows,
    isCheckingAvailability,
    checkIsExpireAndUpdate,
    refreshBridgeSupportTokenList,
  } = useGasAccountDepositAvailableTokens(props.minDepositPrice, {
    disableL2Deposit: props.disableL2Deposit,
  });
  const bridgeSupportLoading = useGasAccountBridgeSupportLoading();
  const bridgeSupportUpdatedAt = useGasAccountBridgeSupportUpdatedAt();
  const isTokenListLoading =
    isCheckingAvailability ||
    (bridgeSupportUpdatedAt <= 0 && bridgeSupportLoading);

  const refreshAvailableTokens = useCallback(async () => {
    await Promise.allSettled([
      checkIsExpireAndUpdate(),
      refreshBridgeSupportTokenList(),
    ]);
  }, [checkIsExpireAndUpdate, refreshBridgeSupportTokenList]);

  const scheduleRefreshAvailableTokens = useCallback(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      refreshAvailableTokens();
    });

    return () => {
      task.cancel();
    };
  }, [refreshAvailableTokens]);

  useEffect(() => {
    if (!props.visible) {
      return;
    }

    return scheduleRefreshAvailableTokens();
  }, [props.visible, scheduleRefreshAvailableTokens]);

  if (!myAccounts.length) {
    return null;
  }

  return (
    <GasAccountDepositTokenFormInner
      {...props}
      myAccounts={myAccounts}
      availableTokenRows={availableTokenRows}
      isCheckingAvailability={isTokenListLoading}
    />
  );
};

const GasAccountDepositTokenFormInner: React.FC<{
  visible?: boolean;
  onClose?(): void;
  onDeposit?(): Promise<void> | void;
  onWaitDepositResult?: GasAccountTopUpWaitCallback;
  minDepositPrice?: number;
  myAccounts: DepositAccount[];
  availableTokenRows: GasAccountAvailableTokenRow[];
  isCheckingAvailability: boolean;
}> = ({
  visible,
  onClose,
  onDeposit,
  onWaitDepositResult,
  minDepositPrice,
  myAccounts,
  availableTokenRows,
  isCheckingAvailability,
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({
    getStyle: getStyles,
  });
  const accountId = gasAccountStore(state => state.session.accountId);
  const { login } = useGasAccountMethods();
  const {
    value: usdValue,
    displayedValue,
    onChangeText: setUsdValue,
  } = useUsdInput({ maxDecimals: 4 });
  const didInitRef = useRef(false);

  const [_selectedToken, setSelectedToken] = useState<
    GasAccountAvailableToken | undefined
  >();
  const [tokenPickerVisible, setTokenPickerVisible] = useState(false);
  const [prepared, setPrepared] = useState<PreparedDeposit>();
  const [failedRequest, setFailedRequest] = useState<DepositRequest>();
  const [buildAttempt, setBuildAttempt] = useState(0);
  const submitting = useRef(false);
  const [loading, setLoading] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [nativeMax, setNativeMax] = useState<{
    token: GasAccountAvailableToken;
    value: string;
  }>();
  const [showEstimateTip, setShowEstimateTip] = useState(false);
  const [lastDepositAccount, setLastDepositAccount] = useState<
    Account | undefined
  >();
  const [lastDepositAccountReady, setLastDepositAccountReady] = useState(false);
  const pollCancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      pollCancelRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;
    setLastDepositAccountReady(false);

    getGasAccountLastDepositAccount()
      .then(account => {
        if (!cancelled) {
          setLastDepositAccount(account);
        }
      })
      .catch(error => {
        if (__DEV__) {
          console.error('getGasAccountLastDepositAccount error', error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLastDepositAccountReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [visible]);

  const { data: _tokenInfo } = useRequest(
    async () => {
      if (
        !_selectedToken?.owner_addr ||
        !_selectedToken?.chain ||
        !_selectedToken?.id
      ) {
        return null;
      }
      const res = await openapi.getToken(
        _selectedToken?.owner_addr,
        _selectedToken?.chain,
        _selectedToken?.id,
      );
      return tokenItemToITokenItem(res, _selectedToken?.owner_addr);
    },
    {
      refreshDeps: [
        _selectedToken?.owner_addr,
        _selectedToken?.chain,
        _selectedToken?.id,
      ],
    },
  );

  const selectedToken = useMemo(() => {
    if (
      _selectedToken &&
      _tokenInfo &&
      isSameAddress(_selectedToken.owner_addr, _tokenInfo.owner_addr) &&
      _selectedToken.chain === _tokenInfo.chain &&
      _selectedToken?.id?.toLowerCase() === _tokenInfo?.id?.toLowerCase()
    ) {
      return { ..._selectedToken, ..._tokenInfo };
    }
    return _selectedToken;
  }, [_selectedToken, _tokenInfo]);

  useEffect(() => {
    if (!visible) setTokenPickerVisible(false);
  }, [visible]);

  const didInitSelectedTokenRef = useRef(false);
  const isSelectingDefaultQuoteRef = useRef(false);

  useEffect(() => {
    if (!availableTokenRows.length) {
      setSelectedToken(undefined);
      return;
    }
    if (!lastDepositAccountReady) {
      return;
    }
    if (!didInitSelectedTokenRef.current) {
      didInitSelectedTokenRef.current = true;
      setSelectedToken(prev => {
        if (!prev) {
          const initialToken = getInitialDepositToken(
            availableTokenRows,
            lastDepositAccount,
          );
          isSelectingDefaultQuoteRef.current =
            initialToken?.gasAccountDepositType === 'bridge';
          return initialToken;
        }

        return prev;
      });
    }
  }, [availableTokenRows, lastDepositAccount, lastDepositAccountReady]);

  const selectedOwnerAccount = useMemo(() => {
    const matched = myAccounts.filter(
      item =>
        isSameAddress(item.address, selectedToken?.owner_addr || '') &&
        !isWatchOrSafeAccount(item),
    );

    return (
      matched.find(item =>
        [KEYRING_CLASS.PRIVATE_KEY, KEYRING_CLASS.MNEMONIC].includes(item.type),
      ) || matched[0]
    );
  }, [myAccounts, selectedToken?.owner_addr]);

  const signerAccount = useMemo<DepositAccount>(
    () => selectedOwnerAccount || myAccounts[0]!,
    [myAccounts, selectedOwnerAccount],
  );

  const amountValue = Number(usdValue || 0);
  const minDepositUsd = useMemo(
    () => getMinDepositUsdValue(minDepositPrice),
    [minDepositPrice],
  );
  const isBridgeDeposit = selectedToken?.gasAccountDepositType === 'bridge';
  const directTokenBalance = Number(selectedToken?.amount || 0);
  const tokenBalanceUsd = Number(selectedToken?.usd_value || 0);
  const bridgeFromTokenAmount = getBridgeFromTokenAmount({
    amountValue,
    tokenPrice: selectedToken?.price,
  });
  const depositMaxUsdValue = getDepositMaxUsdValue({
    isBridgeDeposit,
    directTokenBalance,
    tokenBalanceUsd,
  });
  const balanceText = formatUsdValue(depositMaxUsdValue);
  const balanceDisplayText = formatUsdValue(tokenBalanceUsd);
  const validationMessages = useMemo(
    () => ({
      unavailablePaymentWallet: t(
        'page.gasAccount.depositPopup.unavailablePaymentWallet',
      ),
      invalidAmount: t('page.gasAccount.depositPopup.invalidAmount'),
      zeroInvalidAmount: t('page.gasAccount.depositPopup.zeroInvalidAmount'),
      minAmountRequired: t(
        'page.gasAccount.depositPopup.minAmountRequired',
      ).replace('$1', `$${minDepositUsd}`),
      insufficientTokenBalance: t(
        'page.gasAccount.depositSelectPopup.insufficientTokenBalance',
      ),
      fetchQuoteFailed: t('page.gasAccount.depositPopup.fetchQuoteFailed'),
      insufficientBalanceLabel: t(
        'page.gasAccount.depositPopup.insufficientBalanceLabel',
      ),
    }),
    [t, minDepositUsd],
  );

  useEffect(() => {
    if (visible && !didInitRef.current) {
      didInitRef.current = true;
      setUsdValue(
        new BigNumber(minDepositUsd).toFixed(2, BigNumber.ROUND_CEIL),
      );
    }
  }, [minDepositUsd, setUsdValue, visible]);

  const amountValidation = getDepositAmountValidation({
    hasSelectedToken: !!selectedToken,
    hasSelectedOwnerAccount: !!selectedOwnerAccount,
    usdValue,
    amountValue,
    isBridgeDeposit,
    directTokenBalance,
    tokenBalanceUsd,
    hasTokenPrice: !!selectedToken?.price,
    minDepositUsd,
    messages: validationMessages,
  });

  const tryNextDefaultQuoteToken = useMemoizedFn(
    (currentToken: GasAccountAvailableToken) => {
      if (!isSelectingDefaultQuoteRef.current) {
        return false;
      }

      const nextToken = getNextDepositToken(availableTokenRows, currentToken);
      if (!nextToken) {
        isSelectingDefaultQuoteRef.current = false;
        return false;
      }

      isSelectingDefaultQuoteRef.current =
        nextToken.gasAccountDepositType === 'bridge';
      setSelectedToken(nextToken);
      return true;
    },
  );

  const request = useMemo<DepositRequest | undefined>(
    () =>
      visible &&
      amountValidation.isValid &&
      selectedToken &&
      selectedOwnerAccount
        ? {
            token: selectedToken,
            account: selectedOwnerAccount,
            amount: amountValue,
          }
        : undefined,
    [
      visible,
      amountValidation.isValid,
      selectedToken,
      selectedOwnerAccount,
      amountValue,
    ],
  );
  const currentRequest = useRef(request);
  useLayoutEffect(() => {
    currentRequest.current = request;
    return () => {
      currentRequest.current = undefined;
    };
  }, [request]);

  useEffect(() => {
    if (!request) return;
    let active = true;
    const { token, account, amount } = request;
    const build = async () => {
      if (token.gasAccountDepositType === 'direct') {
        const chain = findChainByServerID(token.chain);
        const to = chain && L2_DEPOSIT_ADDRESS_MAP[chain.enum];
        if (!chain || !to) throw new Error('Unsupported deposit chain');
        const directParams = {
          to,
          chainServerId: chain.serverId,
          tokenId: token.id,
          rawAmount: new BigNumber(amount)
            .times(10 ** token.decimals)
            .toFixed(0),
          amount,
          account,
        };
        const tx = await buildTopUpGasAccount(directParams);
        if (!tx) throw new Error('Missing deposit transaction');
        if (active) setPrepared({ request, txs: [tx], directParams });
        return;
      }

      const fromTokenRawAmount = getGasAccountBridgeRawAmount({
        token,
        usdValue: amount,
      });
      const quoteParams = {
        token,
        account,
        usdValue: amount,
        fromTokenRawAmount,
      };
      const quote = await fetchGasAccountBridgeQuote(quoteParams);
      if (!active) return;

      const receiveUsd = Number(quote.to_token_amount);
      const { isTooHigh } = getGasAccountPriceImpact({
        payUsd: amount,
        receiveUsd,
      });
      const unavailable =
        !quote.tx || !Number.isFinite(receiveUsd) || receiveUsd <= 0;
      if ((unavailable || isTooHigh) && tryNextDefaultQuoteToken(token)) return;
      if (unavailable) throw new Error('Unavailable deposit quote');

      isSelectingDefaultQuoteRef.current = false;
      const txs = await buildGasAccountBridgeTxs({ ...quoteParams, quote });
      if (active) setPrepared({ request, txs, quote });
    };

    const timer = setTimeout(() => {
      build().catch(error => {
        if (!active) return;
        console.error('Prepare GasAccount deposit failed', error);
        if (
          token.gasAccountDepositType === 'bridge' &&
          tryNextDefaultQuoteToken(token)
        ) {
          return;
        }
        setFailedRequest(request);
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [request, buildAttempt, tryNextDefaultQuoteToken]);

  const deposit = prepared?.request === request ? prepared : undefined;
  const buildFailed = !!request && failedRequest === request && !deposit;
  const bridgeQuote = deposit?.quote;
  const {
    instance,
    supported,
    submit,
    retry,
    highFeeConfirmation,
    disabled: signerDisabled,
  } = useDepositSigner({
    account: selectedOwnerAccount,
    txs: deposit?.txs ?? EMPTY_TXS,
    active: !!deposit,
    purpose: 'gasAccountTopUp',
  });
  const ensureGasAccountLogin = useCallback(
    async (account: DepositAccount) => {
      const session = await gasAccountServiceApi.getGasAccountSig();
      if (!session.sig || !session.accountId) {
        if (!(await login(account))) throw MINI_SIGN_ERROR.USER_CANCELLED;
        await storeApiGasAccount.fetchGasAccountInfo();
      }
    },
    [login],
  );

  const sendWithFullApproval = useCallback(
    async (
      txs: Tx[],
      batch: DepositRequest,
      record: (index: number, hash: string) => void,
    ) => {
      let lastHash = '';

      for (const [index, tx] of txs.entries()) {
        if (currentRequest.current !== batch)
          throw MINI_SIGN_ERROR.USER_CANCELLED;
        lastHash = await sendRequest<string>({
          data: {
            method: 'eth_sendTransaction',
            params: [tx],
            $ctx: {
              gasAccountTopUp: true,
            },
          },
          session: INTERNAL_REQUEST_SESSION,
          account: batch.account,
        });
        if (!lastHash) throw new Error('Missing transaction hash');
        record(index, lastHash);
      }

      return lastHash;
    },
    [],
  );

  const handleSubmit = useCallback(async () => {
    if (
      !request ||
      currentRequest.current !== request ||
      !deposit ||
      submitting.current ||
      (supported && signerDisabled)
    ) {
      return;
    }
    submitting.current = true;
    Keyboard.dismiss();
    setLoading(true);
    const progress = trackDepositBroadcasts(
      deposit.txs,
      supported ? instance : undefined,
    );
    let depositTxHash = '';
    try {
      const { account: selectedOwnerAccount, token: selectedToken } = request;
      await ensureGasAccountLogin(selectedOwnerAccount);
      if (currentRequest.current !== request) return;

      if (supported) {
        const hashes = await submit();
        depositTxHash = progress.depositHash || hashes[hashes.length - 1] || '';
      } else {
        depositTxHash = await sendWithFullApproval(
          deposit.txs,
          request,
          progress.record,
        );
      }
      if (!depositTxHash) throw new Error('Missing deposit transaction hash');

      if (deposit.directParams) {
        await afterTopUpGasAccount({
          ...deposit.directParams,
          tx: depositTxHash,
        });
      } else {
        await apisTransactionHistory.updateBridgeGasAccountTx({
          address: selectedOwnerAccount.address,
          chainId: findChain({ serverId: selectedToken.chain })!.id,
          hash: depositTxHash,
        });

        await afterBridgeTopUpGasAccount({
          chainServerId: selectedToken.chain,
          tokenId: selectedToken.id,
          tokenAmount: bridgeFromTokenAmount,
          usdValue: amountValue,
          txId: depositTxHash,
          account: selectedOwnerAccount,
          scene: onWaitDepositResult ? 'in_tx_flow' : 'recharge',
        });
      }

      if (onWaitDepositResult) {
        const { promise: pollPromise, cancel } = pollDepositStatus({
          params: {
            from_chain_id: selectedToken.chain,
            tx_id: depositTxHash,
          },
        });
        pollCancelRef.current = cancel;
        const success = await pollPromise;
        pollCancelRef.current = null;
        if (success !== 'cancel') {
          if (success) {
            storeApiGasAccount.markSnapshotDirty('deposit_confirmed');

            await onWaitDepositResult({
              type: 'token',
              ownerAddress: selectedOwnerAccount.address,
              chainServerId: selectedToken.chain,
            });
            await onDeposit?.();
          } else {
            toast.info(
              t('page.gasAccount.depositFailed', {
                defaultValue: 'Deposit failed',
              }),
              { position: toast.positions.CENTER },
            );
          }
        }

        await storeApiGasAccount.refreshHistory({
          reason: 'deposit_poll_settled',
          revalidateIfInFlight: true,
        });
        onClose?.();
        return;
      }

      storeApiGasAccount.markSnapshotDirty('deposit_submitted');
      await storeApiGasAccount.refreshHistory({
        reason: 'deposit_submitted',
        revalidateIfInFlight: true,
      });
      if (onDeposit) {
        await onDeposit();
      } else {
        toast.success(
          t('page.gasAccount.depositSuccess', {
            defaultValue: 'Deposit successful',
          }),
          { position: toast.positions.CENTER },
        );
        onClose?.();
      }
    } catch (error) {
      console.error('GasAccountDepositTokenForm handleSubmit error', error);
      if (depositTxHash || progress.depositHash) {
        // The wallet already broadcast this deposit. Do not invite another payment
        // if history, polling, or the caller's completion callback fails.
        storeApiGasAccount.markSnapshotDirty('deposit_submitted');
        toast.info(t('page.gasAccount.depositSubmitted'), {
          position: toast.positions.CENTER,
        });
        onClose?.();
        return;
      }
      if (progress.sentCount) {
        // An approval already reached the network. Re-prepare the remaining
        // deposit so the next confirmation cannot broadcast that approval twice.
        const remaining = deposit.txs.slice(progress.sentCount);
        setPrepared(previous =>
          previous === deposit ? { ...deposit, txs: remaining } : previous,
        );
      }
      const message =
        error instanceof Error ? error.message : String(error ?? '').trim();
      toast.error(
        t(
          message.toLowerCase().includes('cancel')
            ? 'page.gasAccount.depositCanceled'
            : 'page.gasAccount.depositFailed',
        ),
        {
          position: toast.positions.CENTER,
        },
      );
    } finally {
      progress.stop();
      submitting.current = false;
      setLoading(false);
    }
  }, [
    request,
    deposit,
    supported,
    signerDisabled,
    instance,
    ensureGasAccountLogin,
    submit,
    sendWithFullApproval,
    bridgeFromTokenAmount,
    amountValue,
    onWaitDepositResult,
    onDeposit,
    onClose,
    t,
  ]);

  const estReceiveUsdNumber = selectedToken
    ? selectedToken.gasAccountDepositType === 'direct'
      ? amountValue
      : Number(bridgeQuote?.to_token_amount || 0)
    : 0;
  const estReceiveUsdValue = formatUsdValue(estReceiveUsdNumber);
  const { lossUsd: priceImpactLossUsd, showWarning: showPriceImpactLoss } =
    getGasAccountPriceImpact({
      payUsd: amountValue,
      receiveUsd: estReceiveUsdNumber,
    });
  const priceImpactLossLabel = t(
    'page.gasAccount.depositPopup.priceImpactLoss',
    {
      usd: `$${new BigNumber(priceImpactLossUsd).toFixed(2)}`,
      defaultValue: "Price Impact: You're losing {{usd}}.",
    },
  );
  const isInteractionLocked = loading || authenticating;
  const waitingForReserve =
    !!nativeMax &&
    nativeMax.token === _selectedToken &&
    nativeMax.value === usdValue;
  const canSubmit =
    !!deposit &&
    !isInteractionLocked &&
    (supported ? !signerDisabled : !waitingForReserve);

  const tokenSymbol = selectedToken ? getTokenSymbol(selectedToken) : '';
  const balanceCopy = getDepositBalanceCopy({
    hasSelectedToken: !!selectedToken,
    tokenBalanceUsd,
    amountValue,
    formattedBalance: selectedToken ? balanceDisplayText : balanceText,
    balanceLabel: t('page.gasAccount.depositPopup.balanceLabel'),
    insufficientBalanceLabel: validationMessages.insufficientBalanceLabel,
  });
  const getNativeReserveUsdForBridge = useCallback(
    async (token: GasAccountAvailableToken) => {
      const chain = findChainByServerID(token.chain);
      if (!chain || !isSameAddress(token.id, chain.nativeTokenAddress || '')) {
        return new BigNumber(0);
      }

      try {
        const gasList = await apiProvider.gasMarketV2(
          {
            chainId: chain.serverId,
          },
          signerAccount,
        );
        const normalGasPrice = gasList?.find(
          item => item.level === 'normal',
        )?.price;

        if (!normalGasPrice) {
          return new BigNumber(0);
        }

        // Align with swap MAX reserve strategy.
        const reserveGasLimit =
          chain.enum === CHAINS_ENUM.ETH ? 1000000 : 2000000;
        const reserveNativeAmount = new BigNumber(reserveGasLimit)
          .times(normalGasPrice)
          .div(new BigNumber(10).pow(chain.nativeTokenDecimals || 18));
        return reserveNativeAmount.times(token.price || 0);
      } catch (error) {
        console.error(
          'GasAccountDepositTokenForm getSwapStyleNativeReserveUsdForBridge error',
          error,
        );
        return new BigNumber(0);
      }
    },
    [signerAccount],
  );

  const handleMax = () => {
    if (!selectedToken || !_selectedToken || isInteractionLocked) return;
    const full = getDepositMaxInput(depositMaxUsdValue);
    const chain = findChainByServerID(selectedToken.chain);
    const nativeBridge =
      isBridgeDeposit &&
      !!chain?.nativeTokenAddress &&
      isSameAddress(selectedToken.id, chain.nativeTokenAddress);
    setNativeMax(
      nativeBridge ? { token: _selectedToken, value: full } : undefined,
    );
    setUsdValue(full);
  };

  useEffect(() => {
    if (
      !nativeMax ||
      !visible ||
      nativeMax.token !== _selectedToken ||
      nativeMax.value !== usdValue ||
      !selectedToken
    )
      return;
    const reserve = (reserveUsd: BigNumber) => {
      setUsdValue(getDepositMaxInput(tokenBalanceUsd, reserveUsd));
      setNativeMax(undefined);
    };
    if (!supported) {
      let active = true;
      void getNativeReserveUsdForBridge(selectedToken).then(usd => {
        if (active) reserve(usd);
      });
      return () => {
        active = false;
      };
    }
    if (!deposit) return;
    return watchDepositNativeMaxFee(
      instance,
      deposit.txs,
      selectedToken.id,
      fee => reserve(fee.times(selectedToken.price)),
    );
  }, [
    nativeMax,
    visible,
    _selectedToken,
    usdValue,
    selectedToken,
    supported,
    deposit,
    instance,
    getNativeReserveUsdForBridge,
    setUsdValue,
    tokenBalanceUsd,
  ]);

  const realGasAccountAddress = accountId || selectedOwnerAccount?.address;

  const { data: gasAccountInfo, runAsync: fetchGasAccountInfo } = useRequest(
    async (address: string) => {
      return openapi.getGasAccountInfoV2({ id: address });
    },
    {
      manual: true,
    },
  );

  useEffect(() => {
    if (minDepositPrice && realGasAccountAddress) {
      fetchGasAccountInfo(realGasAccountAddress);
    }
  }, [minDepositPrice, realGasAccountAddress, fetchGasAccountInfo]);

  const estReceiveLabel = t('page.gasAccount.depositPopup.estReceiveLabel', {
    usd: estReceiveUsdValue,
  });
  const estReceiveLabelPrefix = t(
    'page.gasAccount.depositPopup.estReceiveLabel',
    { usd: '' },
  );

  const estReceiveUsdNumberBN = useMemo(
    () =>
      minDepositPrice
        ? new BigNumber(estReceiveUsdNumber)
            .plus(gasAccountInfo?.account?.balance || 0)
            .minus(minDepositPrice)
        : new BigNumber(estReceiveUsdNumber),
    [estReceiveUsdNumber, gasAccountInfo?.account?.balance, minDepositPrice],
  );

  const displayedEstReceiveLabel = minDepositPrice
    ? t('page.gasAccount.depositPayPopup.topUpPayTips', {
        topUpUsd: formatUsdValue(minDepositPrice),
        balance: formatUsdValue(
          estReceiveUsdNumberBN.lt(0) ? 0 : estReceiveUsdNumberBN.toFixed(),
        ),
      })
    : estReceiveLabel;

  const estReceiveTip = t('page.gasAccount.depositPopup.estReceiveTip', {
    name: bridgeQuote?.bridge_id,
  });

  let bottomContent: React.ReactNode = null;
  if (!isCheckingAvailability && !availableTokenRows.length) {
    bottomContent = (
      <Text style={styles.errorText}>
        {t('page.gasAccount.depositPopup.noAvailableToken')}
      </Text>
    );
  } else if (amountValidation.errorMessage) {
    bottomContent = (
      <Text style={styles.errorText}>{amountValidation.errorMessage}</Text>
    );
  } else if (selectedToken && amountValidation.isValid) {
    if (buildFailed) {
      bottomContent = (
        <CustomTouchableOpacity
          onPress={() => {
            setFailedRequest(undefined);
            setBuildAttempt(n => n + 1);
          }}>
          <Text style={styles.errorText}>
            {isBridgeDeposit
              ? validationMessages.fetchQuoteFailed
              : t('page.gasAccount.depositFailed')}
            {' · '}
            {t('page.signFooterBar.resend')}
          </Text>
        </CustomTouchableOpacity>
      );
    } else if (!deposit) {
      bottomContent = (
        <Skeleton
          LinearGradientComponent={Linear}
          animation="wave"
          width={120}
          height={18}
          style={styles.skeleton}
        />
      );
    } else {
      bottomContent = (
        <>
          <View style={styles.estimateRow}>
            <Text style={styles.estimateText}>
              {minDepositPrice
                ? displayedEstReceiveLabel
                : estReceiveLabelPrefix}
              {!minDepositPrice ? (
                <Text
                  style={
                    showPriceImpactLoss ? styles.errorText : styles.estimateText
                  }>
                  {estReceiveUsdValue}
                </Text>
              ) : null}
            </Text>
            {selectedToken.gasAccountDepositType === 'bridge' ? (
              <Tip
                placement="top"
                isVisible={showEstimateTip}
                onClose={() => setShowEstimateTip(false)}
                content={
                  <View style={styles.tipContent}>
                    <Text style={styles.tipDesc}>{estReceiveLabel}</Text>
                    <Text style={styles.tipDesc}>{estReceiveTip}</Text>
                  </View>
                }
                contentStyle={styles.tipContentStyle}
                tooltipStyle={styles.tipTooltipStyle}>
                <CustomTouchableOpacity
                  onPress={() => setShowEstimateTip(true)}
                  style={styles.tipTrigger}>
                  <RcIconSwapReceiveInfo />
                </CustomTouchableOpacity>
              </Tip>
            ) : null}
          </View>
          {showPriceImpactLoss ? (
            <Text style={styles.errorText}>{priceImpactLossLabel}</Text>
          ) : null}
        </>
      );
    }
  }

  return (
    <>
      <BottomSheetScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>
          {t('page.gasAccount.depositPopup.gasDepositTitle')}
        </Text>
        <View style={styles.formItem}>
          <View style={styles.formItemLabelRow}>
            <Text style={styles.formItemLabel}>
              {t('page.gasAccount.depositPopup.amount')}
            </Text>
            <Text
              style={[
                styles.formItemDesc,
                balanceCopy.isInsufficient ? styles.formItemDescError : null,
              ]}>
              {balanceCopy.copy}
            </Text>
          </View>

          <View style={styles.inputContainer}>
            <BottomSheetTextInput
              keyboardType="numeric"
              style={[
                styles.input,
                !amountValidation.isValid && usdValue !== ''
                  ? styles.inputError
                  : null,
              ]}
              editable={!isInteractionLocked}
              textAlignVertical="center"
              placeholder="$0"
              value={displayedValue}
              onChangeText={value => {
                setNativeMax(undefined);
                setUsdValue(value);
              }}
              numberOfLines={1}
            />
            {!usdValue && (
              <CustomTouchableOpacity
                style={styles.maxButtonWrapper}
                disabled={isInteractionLocked}
                onPress={handleMax}>
                <Text style={styles.maxButtonText}>MAX</Text>
              </CustomTouchableOpacity>
            )}
            <View style={styles.inputDivider} />
            <CustomTouchableOpacity
              style={styles.wrapper}
              disabled={isInteractionLocked}
              onPress={() => {
                if (isInteractionLocked) {
                  return;
                }
                setTokenPickerVisible(true);
              }}>
              <View style={styles.tokenContainer}>
                {selectedToken ? (
                  <>
                    <AssetAvatar
                      size={26}
                      chain={selectedToken.chain}
                      logo={selectedToken.logo_url}
                      chainSize={12}
                    />
                    <Text style={styles.tokenText}>{tokenSymbol}</Text>
                  </>
                ) : (
                  <Text style={styles.tokenPlaceholder}>
                    {t('page.gasAccount.depositPopup.selectToken')}
                  </Text>
                )}
                <RcIconSwapBottomArrow />
              </View>
            </CustomTouchableOpacity>
          </View>

          <View style={styles.bottomContainer}>{bottomContent}</View>
        </View>
        {supported && deposit && (
          <View pointerEvents={isInteractionLocked ? 'none' : 'auto'}>
            <DepositGasRow
              instance={instance}
              onRetry={retry}
              highFeeConfirmation={highFeeConfirmation}
            />
          </View>
        )}
        {isAccountSupportDirectSign(selectedOwnerAccount?.type) ? (
          <AuthButton
            authTitle={t('page.whitelist.confirmPassword')}
            title={t('page.gasAccount.deposit')}
            onFinished={() => {
              setAuthenticating(false);
              void handleSubmit();
            }}
            onCancel={() => setAuthenticating(false)}
            onAuthModalDismiss={() => setAuthenticating(false)}
            disabled={!canSubmit}
            loading={loading}
            syncUnlockTime
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE}
            onBeforeAuth={() => {
              setAuthenticating(true);
              Keyboard.dismiss();
            }}
          />
        ) : (
          <Button
            type="primary"
            loading={loading}
            disabled={!canSubmit}
            onPress={handleSubmit}
            buttonStyle={styles.depositButton}
            titleStyle={styles.depositButtonTitle}
            title={t('page.gasAccount.deposit')}
          />
        )}
      </BottomSheetScrollView>

      {tokenPickerVisible ? (
        <GasAccountDepositTokenPicker
          visible={tokenPickerVisible}
          accounts={myAccounts}
          availableTokenRows={availableTokenRows}
          isCheckingAvailability={isCheckingAvailability}
          onClose={() => setTokenPickerVisible(false)}
          onSelect={token => {
            isSelectingDefaultQuoteRef.current = false;
            setNativeMax(undefined);
            setSelectedToken(token);
            setTokenPickerVisible(false);
          }}
        />
      ) : null}
    </>
  );
};

const getStyles = createGetStyles2024(ctx => ({
  container: {
    backgroundColor: ctx.colors2024['neutral-bg-1'],
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
    display: 'flex',
    flexDirection: 'column',
  },
  formItem: {
    marginBottom: 28,
  },
  formItemLabelRow: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  formItemLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: ctx.colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  formItemDesc: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: ctx.colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  formItemDescError: {
    color: ctx.colors2024['red-default'],
  },
  inputContainer: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: ctx.colors2024['neutral-bg-2'],
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  input: {
    ...(Platform.OS === 'ios' && {
      fontFamily: 'SF Pro Rounded',
    }),
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    flex: 1,
    paddingTop: 0,
    paddingBottom: 0,
    color: ctx.colors2024['neutral-title-1'],
    minHeight: 52,
  },
  inputError: {
    color: ctx.colors2024['red-default'],
  },
  inputDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: ctx.colors2024['neutral-line'],
    opacity: 0.7,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: ctx.colors2024['neutral-title-1'],
    marginBottom: 24,
    textAlign: 'center',
  },
  wrapper: {
    backgroundColor: ctx.colors2024['neutral-line'],
    padding: 4,
    borderRadius: 100,
    borderCurve: 'continuous',
  },
  tokenContainer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 144,
  },
  tokenText: {
    color: ctx.colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
    maxWidth: 74,
  },
  tokenPlaceholder: {
    color: ctx.colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    maxWidth: 84,
  },
  maxButtonWrapper: {
    padding: 4,
    backgroundColor: ctx.colors2024['brand-light-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  maxButtonText: {
    color: ctx.colors2024['brand-default'],
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
  bottomContainer: {
    marginTop: 8,
    minHeight: 18,
    marginLeft: 8,
  },
  estimateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  estimateText: {
    color: ctx.colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  errorText: {
    color: ctx.colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  skeleton: {
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: ctx.colors2024['neutral-bg-5'],
  },
  tipTrigger: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  tipTitle: {
    color: ctx.colors2024['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  tipDesc: {
    color: ctx.colors2024['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  tipContentStyle: {
    backgroundColor: ctx.colors2024['neutral-black'],
    borderRadius: 8,
    borderCurve: 'continuous',
    padding: 0,
  },
  tipTooltipStyle: {
    shadowColor: 'rgba(0, 0, 0, 0.06)',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 20,
  },
  depositButton: {
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  depositButtonTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: BOTTOM_BUTTON_TITLE_STYLE.fontSize,
    lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
    fontWeight: '700',
  },
}));
