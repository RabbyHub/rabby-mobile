import { sendTxsWithPresetNonce } from '@/utils/txNonceSequencer';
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
  topUpGasAccount,
} from '@/core/apis/gasAccount';
import { sendRequest } from '@/core/apis/sendRequest';
import type { Account } from '@/core/startupServices/preference';
import { useUsdInput } from '@/hooks/useUsdInput';
import { useAccounts } from '@/hooks/account';
import { useMiniSigner } from '@/hooks/useSigner';
import type { SimpleSignConfig } from '@/hooks/useSigner';
import { useThemeTurbo } from '@/hooks/theme';
import { Skeleton } from '@rneui/themed';
import BigNumber from 'bignumber.js';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { InteractionManager, Keyboard, Platform, View } from 'react-native';
import useDebounce from 'react-use/lib/useDebounce';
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
  useGasAccountSign,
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
import { createGetStylesTurbo } from '@/utils/styles';
import {
  filterMyAccounts,
  isAccountSupportDirectSign,
  isAccountSupportMiniApproval,
  isHardWareAccountAccountSupportMiniApproval,
  isWatchOrSafeAccount,
} from '@/utils/account';
import { findChain, findChainByServerID } from '@/utils/chain';
import { formatUsdValue } from '@/utils/number';
import { getTokenSymbol, tokenItemToITokenItem } from '@/utils/token';
import { BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type {
  GasAccountBridgeQuote,
  Tx,
} from '@rabby-wallet/rabby-api/dist/types';
import { CHAINS_ENUM } from '@/types/chain';
import { GasAccountDepositTokenPicker } from './GasAccountDepositTokenPicker';
import {
  getBridgeFromTokenAmount,
  getDepositAmountValidation,
  getDepositBalanceCopy,
  getDepositMaxUsdValue,
  getGasAccountPriceImpact,
  getMinDepositUsdValue,
  getNextDefaultQuoteToken,
} from './GasAccountDepositTokenForm.utils';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useRequest } from 'ahooks';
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
import { getGasAccountLastDepositAccount } from '@/core/serviceApi/gasAccount';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';

const GAS_ACCOUNT_TOP_UP_GA = { preExecScope: PRE_EXEC_SCOPE.GasAccount };

type DepositAccount = Account;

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
  fallbackDirectSignToOpenUI?: boolean;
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
  fallbackDirectSignToOpenUI?: boolean;
  myAccounts: DepositAccount[];
  availableTokenRows: GasAccountAvailableTokenRow[];
  isCheckingAvailability: boolean;
}> = ({
  visible,
  onClose,
  onDeposit,
  onWaitDepositResult,
  minDepositPrice,
  fallbackDirectSignToOpenUI,
  myAccounts,
  availableTokenRows,
  isCheckingAvailability,
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({
    getStyle: getStyles,
  });
  const quoteReqIdRef = useRef(0);
  const { sig, accountId } = useGasAccountSign();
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
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [bridgeQuote, setBridgeQuote] = useState<GasAccountBridgeQuote | null>(
    null,
  );
  const [quoteAmountValue, setQuoteAmountValue] = useState<number | null>(null);
  const [quoteRawAmount, setQuoteRawAmount] = useState<string | null>(null);
  const [bridgeQuoteError, setBridgeQuoteError] = useState('');
  const [loading, setLoading] = useState(false);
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
      _selectedToken?.chain === _tokenInfo?.chain &&
      _selectedToken?.id?.toLowerCase() === _tokenInfo?.id?.toLowerCase()
    ) {
      return { ..._selectedToken, ..._tokenInfo };
    }
    return _selectedToken;
  }, [_selectedToken, _tokenInfo]);

  const resetBridgeQuoteState = useCallback(() => {
    setBridgeQuote(null);
    setQuoteAmountValue(null);
    setQuoteRawAmount(null);
    setBridgeQuoteError('');
    setQuoteLoading(false);
  }, []);

  useEffect(() => {
    if (!visible) {
      setTokenPickerVisible(false);
      resetBridgeQuoteState();
    }
  }, [resetBridgeQuoteState, visible]);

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

  const {
    openUI,
    openDirect,
    resetGasStore,
    close: closeMiniSign,
  } = useMiniSigner({
    account: signerAccount,
  });

  const openDirectOrFallbackToUI = useCallback(
    async (config: SimpleSignConfig) => {
      resetGasStore();
      closeMiniSign();
      const configWithGasCheck: SimpleSignConfig = {
        ...config,
        checkGasFeeTooHigh: true,
      };
      if (
        isHardWareAccountAccountSupportMiniApproval(selectedOwnerAccount?.type)
      ) {
        return await openUI(config);
      }
      try {
        return await openDirect(configWithGasCheck);
      } catch (error) {
        if (error === MINI_SIGN_ERROR.USER_CANCELLED) {
          throw error;
        }
        if (fallbackDirectSignToOpenUI) {
          return await openUI(configWithGasCheck);
        }
        throw error;
      }
    },
    [
      closeMiniSign,
      openDirect,
      openUI,
      fallbackDirectSignToOpenUI,
      resetGasStore,
      selectedOwnerAccount?.type,
    ],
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

  const tryNextDefaultQuoteToken = useCallback(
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
    [availableTokenRows],
  );

  useDebounce(
    () => {
      if (
        !visible ||
        !isBridgeDeposit ||
        !selectedToken ||
        !selectedOwnerAccount ||
        !amountValidation.isValid
      ) {
        return;
      }

      const requestId = ++quoteReqIdRef.current;
      resetBridgeQuoteState();
      setQuoteLoading(true);

      Promise.resolve()
        .then(() => {
          const rawAmount = getGasAccountBridgeRawAmount({
            token: selectedToken,
            usdValue: amountValue,
          });
          return fetchGasAccountBridgeQuote({
            token: selectedToken,
            account: selectedOwnerAccount,
            usdValue: amountValue,
            fromTokenRawAmount: rawAmount,
          }).then(quote => ({ quote, rawAmount }));
        })
        .then(({ quote, rawAmount }) => {
          if (quoteReqIdRef.current !== requestId) {
            return;
          }

          const receiveUsd = Number(quote.to_token_amount);
          const { isTooHigh } = getGasAccountPriceImpact({
            payUsd: amountValue,
            receiveUsd,
          });
          const isQuoteUnavailable =
            !quote.tx || !Number.isFinite(receiveUsd) || receiveUsd <= 0;
          if (isQuoteUnavailable || isTooHigh) {
            if (tryNextDefaultQuoteToken(selectedToken)) {
              return;
            }
            if (isQuoteUnavailable) {
              resetBridgeQuoteState();
              setBridgeQuoteError(validationMessages.fetchQuoteFailed);
              return;
            }
          }

          isSelectingDefaultQuoteRef.current = false;
          setBridgeQuote(quote);
          setQuoteAmountValue(amountValue);
          setQuoteRawAmount(rawAmount);
        })
        .catch(error => {
          if (quoteReqIdRef.current !== requestId) {
            return;
          }
          console.error('getGasAccountBridgeQuote error', error);
          if (tryNextDefaultQuoteToken(selectedToken)) {
            return;
          }
          resetBridgeQuoteState();
          setBridgeQuoteError(validationMessages.fetchQuoteFailed);
        })
        .finally(() => {
          if (quoteReqIdRef.current === requestId) {
            setQuoteLoading(false);
          }
        });
    },
    300,
    [
      amountValidation.isValid,
      amountValue,
      isBridgeDeposit,
      resetBridgeQuoteState,
      selectedOwnerAccount,
      selectedToken,
      tryNextDefaultQuoteToken,
      validationMessages.fetchQuoteFailed,
      visible,
    ],
  );

  useEffect(() => {
    if (
      !isBridgeDeposit ||
      !selectedToken ||
      !selectedOwnerAccount ||
      !amountValidation.isValid
    ) {
      quoteReqIdRef.current += 1;
      resetBridgeQuoteState();
    }
  }, [
    amountValidation.isValid,
    isBridgeDeposit,
    resetBridgeQuoteState,
    selectedOwnerAccount,
    selectedToken,
  ]);

  const ensureGasAccountLogin = useCallback(
    async (account: DepositAccount) => {
      if (!sig || !accountId) {
        await login(account);
        await storeApiGasAccount.fetchGasAccountInfo();
      }
    },
    [accountId, login, sig],
  );

  const sendBridgeTxsDirectly = useCallback(
    async (txs: Tx[], account: DepositAccount) => {
      // Each tx opens its own signing page before the previous one is
      // mined, so their nonces are preset in order.
      const hashes = await sendTxsWithPresetNonce({
        txs,
        account,
        scope: PRE_EXEC_SCOPE.GasAccount,
        send: tx =>
          sendRequest<string>({
            data: {
              method: 'eth_sendTransaction',
              params: [tx],
              $ctx: {
                gasAccountTopUp: true,
                ga: GAS_ACCOUNT_TOP_UP_GA,
              },
            },
            session: INTERNAL_REQUEST_SESSION,
            account,
          }),
      });

      return hashes[hashes.length - 1] || '';
    },
    [],
  );

  const handleSubmit = useCallback(async () => {
    if (!selectedToken || !selectedOwnerAccount || !amountValidation.isValid) {
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    try {
      await ensureGasAccountLogin(selectedOwnerAccount);

      let depositTxHash = '';

      if (selectedToken.gasAccountDepositType === 'direct') {
        const chainEnum = findChainByServerID(selectedToken.chain);
        const depositAddress = chainEnum
          ? L2_DEPOSIT_ADDRESS_MAP[chainEnum.enum]
          : undefined;
        if (!chainEnum || !depositAddress) {
          return;
        }

        const params = {
          to: depositAddress,
          chainServerId: chainEnum.serverId,
          tokenId: selectedToken.id,
          amount: amountValue,
          rawAmount: new BigNumber(amountValue)
            .times(10 ** selectedToken.decimals)
            .toFixed(0),
          account: selectedOwnerAccount,
        };

        if (isAccountSupportMiniApproval(selectedOwnerAccount.type)) {
          const tx = await buildTopUpGasAccount(params);

          if (tx) {
            let directDepositTxHash: string | undefined;
            try {
              const res = await openDirectOrFallbackToUI({
                txs: [tx],
                autoUseGasFree: true,
                purpose: 'gasAccountTopUp',
                ga: GAS_ACCOUNT_TOP_UP_GA,
              });
              directDepositTxHash = res?.[0] || '';
            } catch (error) {
              if (
                error === MINI_SIGN_ERROR.USER_CANCELLED ||
                fallbackDirectSignToOpenUI
              ) {
                throw error;
              }
              depositTxHash = (await topUpGasAccount(params)) || '';
            }
            if (directDepositTxHash !== undefined) {
              await afterTopUpGasAccount({
                ...params,
                tx: directDepositTxHash,
              });
              depositTxHash = directDepositTxHash;
            }
          }
        } else {
          depositTxHash = (await topUpGasAccount(params)) || '';
        }
      } else {
        if (!bridgeQuote?.tx || quoteAmountValue !== amountValue) {
          return;
        }

        const bridgeTxs = await buildGasAccountBridgeTxs({
          token: selectedToken,
          account: selectedOwnerAccount,
          quote: bridgeQuote,
          usdValue: amountValue,
          fromTokenRawAmount: quoteRawAmount || undefined,
        });

        let lastHash = '';
        if (isAccountSupportMiniApproval(selectedOwnerAccount.type)) {
          try {
            const hashes = await openDirectOrFallbackToUI({
              txs: bridgeTxs,
              autoUseGasFree: true,
              purpose: 'gasAccountTopUp',
              ga: GAS_ACCOUNT_TOP_UP_GA,
            });
            lastHash = hashes?.[hashes.length - 1] || '';
          } catch (error) {
            if (
              error === MINI_SIGN_ERROR.USER_CANCELLED ||
              fallbackDirectSignToOpenUI
            ) {
              throw error;
            }
            lastHash = await sendBridgeTxsDirectly(
              bridgeTxs,
              selectedOwnerAccount,
            );
          }
        } else {
          lastHash = await sendBridgeTxsDirectly(
            bridgeTxs,
            selectedOwnerAccount,
          );
        }

        if (!lastHash) {
          return;
        }

        await apisTransactionHistory.updateBridgeGasAccountTx({
          address: selectedOwnerAccount.address,
          chainId: findChain({ serverId: selectedToken.chain })!.id,
          hash: lastHash,
        });

        await afterBridgeTopUpGasAccount({
          chainServerId: selectedToken.chain,
          tokenId: selectedToken.id,
          tokenAmount: bridgeFromTokenAmount,
          usdValue: amountValue,
          txId: lastHash,
          account: selectedOwnerAccount,
          scene: onWaitDepositResult ? 'in_tx_flow' : 'recharge',
        });
        depositTxHash = lastHash;
      }

      if (onWaitDepositResult && depositTxHash) {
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
              txHash: depositTxHash,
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
      setLoading(false);
    }
  }, [
    amountValidation.isValid,
    amountValue,
    bridgeFromTokenAmount,
    bridgeQuote,
    ensureGasAccountLogin,
    fallbackDirectSignToOpenUI,
    onClose,
    onDeposit,
    onWaitDepositResult,
    openDirectOrFallbackToUI,
    quoteAmountValue,
    quoteRawAmount,
    selectedOwnerAccount,
    selectedToken,
    sendBridgeTxsDirectly,
    t,
  ]);

  const quoteError =
    !isBridgeDeposit || !amountValidation.isValid || quoteLoading
      ? ''
      : bridgeQuoteError;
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
  const canSubmit =
    !!selectedToken &&
    !!selectedOwnerAccount &&
    amountValidation.isValid &&
    !loading &&
    (selectedToken.gasAccountDepositType !== 'bridge' ||
      (!quoteLoading &&
        quoteAmountValue === amountValue &&
        !!bridgeQuote?.tx &&
        !quoteError));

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

  const handleMax = useCallback(async () => {
    if (!selectedToken) {
      return;
    }

    const rawMaxValue = new BigNumber(
      isBridgeDeposit ? tokenBalanceUsd : directTokenBalance,
    );
    let maxValue = rawMaxValue;

    if (isBridgeDeposit) {
      const reserveUsd = await getNativeReserveUsdForBridge(selectedToken);
      if (reserveUsd.gt(0)) {
        const deducted = rawMaxValue.minus(reserveUsd);
        maxValue = deducted.lt(0) ? rawMaxValue : deducted;
      }
    }

    setUsdValue(maxValue.decimalPlaces(2, BigNumber.ROUND_DOWN).toFixed());
  }, [
    directTokenBalance,
    getNativeReserveUsdForBridge,
    isBridgeDeposit,
    selectedToken,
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
  // No usable token: report it in the balance slot instead of under the input.
  const showNoAvailableToken =
    !isCheckingAvailability && !availableTokenRows.length;

  const isInteractionLocked = loading || showNoAvailableToken;

  let bottomContent: React.ReactNode = null;
  if (amountValidation.errorMessage) {
    bottomContent = (
      <Text style={styles.errorText}>{amountValidation.errorMessage}</Text>
    );
  } else if (selectedToken && amountValidation.isValid) {
    if (selectedToken.gasAccountDepositType === 'bridge' && quoteError) {
      bottomContent = <Text style={styles.errorText}>{quoteError}</Text>;
    } else if (
      selectedToken.gasAccountDepositType === 'bridge' &&
      (quoteLoading || quoteAmountValue !== amountValue)
    ) {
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
      <BottomSheetView style={styles.container}>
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
                showNoAvailableToken || balanceCopy.isInsufficient
                  ? styles.formItemDescError
                  : null,
              ]}>
              {showNoAvailableToken
                ? t('page.gasAccount.depositPopup.noAvailableToken')
                : balanceCopy.copy}
            </Text>
          </View>

          <View style={styles.inputContainer}>
            <BottomSheetTextInput
              keyboardType="numeric"
              style={[
                styles.input,
                availableTokenRows.length > 0 &&
                !amountValidation.isValid &&
                usdValue !== ''
                  ? styles.inputError
                  : null,
              ]}
              editable={!isInteractionLocked}
              textAlignVertical="center"
              placeholder="$0"
              value={displayedValue}
              onChangeText={setUsdValue}
              numberOfLines={1}
            />
            {!usdValue && (
              <CustomTouchableOpacity
                style={styles.maxButtonWrapper}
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
              <View
                style={[
                  styles.tokenContainer,
                  showNoAvailableToken ? styles.disabledTokenSelect : null,
                ]}>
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
                    {t('global.Select')}
                  </Text>
                )}
                <RcIconSwapBottomArrow />
              </View>
            </CustomTouchableOpacity>
          </View>

          <View style={styles.bottomContainer}>{bottomContent}</View>
        </View>
        {isAccountSupportDirectSign(selectedOwnerAccount?.type) ? (
          <AuthButton
            authTitle={t('page.whitelist.confirmPassword')}
            title={t('page.gasAccount.deposit')}
            onFinished={handleSubmit}
            disabled={!canSubmit}
            loading={loading}
            syncUnlockTime
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE}
            onBeforeAuth={() => {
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
      </BottomSheetView>

      {tokenPickerVisible ? (
        <GasAccountDepositTokenPicker
          visible={tokenPickerVisible}
          accounts={myAccounts}
          availableTokenRows={availableTokenRows}
          isCheckingAvailability={isCheckingAvailability}
          onClose={() => setTokenPickerVisible(false)}
          onSelect={token => {
            isSelectingDefaultQuoteRef.current = false;
            setSelectedToken(token);
            setTokenPickerVisible(false);
          }}
        />
      ) : null}
    </>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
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
    fontWeight: '400',
    color: ctx.colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  formItemDesc: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: ctx.colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  formItemDescError: {
    color: ctx.colorsTurbo['red-default'],
  },
  inputContainer: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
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
    color: ctx.colorsTurbo['neutral-title-1'],
    minHeight: 52,
  },
  inputError: {
    color: ctx.colorsTurbo['red-default'],
  },
  inputDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: ctx.colorsTurbo['neutral-line'],
    opacity: 0.7,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: ctx.colorsTurbo['neutral-title-1'],
    marginBottom: 24,
    textAlign: 'center',
  },
  wrapper: {
    backgroundColor: ctx.colorsTurbo['neutral-line'],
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
  disabledTokenSelect: {
    opacity: 0.3,
  },
  tokenText: {
    color: ctx.colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    maxWidth: 74,
  },
  tokenPlaceholder: {
    color: ctx.colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    maxWidth: 84,
    paddingLeft: 6,
    paddingVertical: 3,
  },
  maxButtonWrapper: {
    padding: 4,
    backgroundColor: ctx.colorsTurbo['brand-light-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  maxButtonText: {
    color: ctx.colorsTurbo['brand-default'],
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
    color: ctx.colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  errorText: {
    color: ctx.colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  skeleton: {
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: ctx.colorsTurbo['neutral-bg-5'],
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
    color: ctx.colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  tipDesc: {
    color: ctx.colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
  tipContentStyle: {
    backgroundColor: ctx.colorsTurbo['neutral-black'],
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
