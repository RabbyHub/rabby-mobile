import {
  gasLimitFloor,
  canKeepGasLimit,
  prepareTransferGas,
} from '@/utils/transferGas';
import type { Account, ChainGas } from '@/core/startupServices/preference';
import { useTheme2024 } from '@/hooks/theme';
import { useApproval } from '@/hooks/useApproval';
import { useCommonPopupView } from '@/hooks/useCommonPopupView';
import { intToHex } from '@/utils/number';
import {
  calcMaxPriorityFee,
  validateGasPriceRange,
  is7702Tx,
} from '@/utils/transaction';
import { applySelectedGasToTx } from '@/utils/transactionGas';
import type { Chain } from '@/constant/chains';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type {
  ExplainTxResponse,
  GasAccountCheckResult,
  GasLevel,
  TokenItem,
  Tx,
  TxPushType,
} from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import type { ReactNode } from 'react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { WaitingSignComponent } from '../map';
import { isHexString } from 'ethereumjs-util';
import type { ParsedTransactionActionData } from '@rabby-wallet/rabby-action';
import { openapi } from '@/core/request';
import { apiCustomRPC, apiProvider, apiSecurityEngine } from '@/core/apis';
import { customRPCServiceApi } from '@/core/serviceApi/customRPC';
import { GAS_TOP_UP_ADDRESS } from '@/constant/gas';
import { INTERNAL_REQUEST_ORIGIN } from '@/constant';
import {
  useApprovalSecurityEngine,
  SecurityEngineScopeProvider,
} from '../../hooks/useApprovalSecurityEngine';
import {
  useActionSecurity,
  type PreparedSecurityActions,
} from '../../hooks/useActionSecurity';
import { SecurityEngineError } from '../SecurityEngine/SecurityEngineError';
import { SUPPORT_1559_KEYRING_TYPE } from '@/constant/tx';
import { getDappSnapshot } from '@/core/serviceApi/dapp';
import { createSigningOperationId } from '@/core/utils/signingOperation';
import {
  getLastTimeGasSelection,
  updateLastTimeGasSelection,
} from '@/core/serviceApi/preference';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { toast } from '@/components2024/Toast';

import RuleDrawer from '../SecurityEngine/RuleDrawer';
import { FooterBar } from '../FooterBar/FooterBar';
import {
  useExplainGas,
  useCheckGasAndNonce,
  getRecommendNonce,
  getRecommendGas,
  getGasTokenBalance,
  explainGas,
  buildGasLevelValidationTx,
  checkGasAccountLevelInsufficient,
  checkNativeLevelInsufficient,
} from './calc';
// import {
//   buildGasLevelValidationTx,
//   checkGasAccountLevelInsufficient,
//   checkNativeLevelInsufficient,
// } from './validation';
import { TxTypeComponent } from './TxTypeComponent';
import { RefreshProgressLine } from '../TxComponents/RefreshProgressLine';
import { normalizeTxParams } from './util';
import { isQueuedSafeTransaction, matchesSafeCalldata } from './safeProposal';
import { prepareSignTxActions } from './prepareSignTxActions';
import { buildPreExecRetryParams, createPreExecRetry } from './preExecRetry';
import { getStyles } from './style';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import Safe from '@rabby-wallet/gnosis-sdk';
import type { BasicSafeInfo } from '@rabby-wallet/gnosis-sdk';
import { apisSafe } from '@/core/apis/safe';
import { isEqual, maxBy, omit } from 'lodash';
import { GnosisDrawer } from '../TxComponents/GnosisDrawer';
import { SafeNonceSelector } from '../TxComponents/SafeNonceSelector';
import { useMemoizedFn, useRequest } from 'ahooks';
import { useEnterPassphraseModal } from '@/hooks/useEnterPassphraseModal';
import type { GasSelectorResponse } from '../TxComponents/GasSelector/GasSelectorHeader';
import { SignMainnetGasSelectorHeader } from '../TxComponents/GasSelector/SignMainnetGasSelectorHeader';
import { useEffectiveApprovalGasMethod } from '../TxComponents/GasSelector/useEffectiveApprovalGasMethod';
import type { ApprovalGasMethod } from '../TxComponents/GasSelector/approvalGasDisplay';
import {
  SignAdvancedSettings,
  type AdvancedSettingsChange,
} from '../SignAdvancedSettings';
import { BroadcastMode } from '../BroadcastMode';
import { useFindChain } from '@/hooks/useFindChain';
import { SignTestnetTx } from '../SignTestnetTx';
import type { GasLessConfig } from '../FooterBar/GasLessComponents';
import { CustomRPCErrorModal } from './CustomRPCErrorModal';
import { useCustomRPC } from '@/hooks/useCustomRPC';
import { useGasAccountTxsCheck } from '@/screens/GasAccount/hooks/checkTsx';
import { useGasAccountSnapshotActivation } from '@/screens/GasAccount/hooks';
import { EIP7702Warning } from '../EIP7702Warning';
import { BlockedAddressDialog } from '@/components/Dialogs/BlockedAddressDialog';
import {
  getTxAddressesToCheck,
  hasBlockedAddress,
} from '@/core/utils/blockedAddress';
import { GnosisAdminFooterBarPopup } from '../TxComponents/GnosisAdminFooterBarPopup';
import { apisKeyring } from '@/core/apis/keyring';
import { adjustV } from '@/utils/gnosis';
import { apisTransactionHistory } from '@/core/apis/transactionHistory';
import { calcGasLimit, type BlockInfo } from '@/core/apis/transactions';
import { isHyperEvmChain } from '@/utils/hyperEvm';
import { getEIP7702MiniGasLimit } from '@/utils/7702';
import { resolvePreExecScope } from '@/utils/preExecScope';
import { Text } from '@/components/Typography';
import { checkGasAccountLevelValidation } from './useGasAccountLevelValidation';
import type { GasAccountTopUpResult } from '@/screens/GasAccount/components/topUpContinuation';
import { getBumpedNonceAfterTopUp } from '@/screens/GasAccount/components/topUpContinuation';
import type {
  GasTokenInfo,
  TempoFeeTokenOption,
  TxWithTempoExtras,
} from '@/utils/tempo';
import {
  calcTempoMaxGasCostRawAmountIn18,
  buildTempoTransaction,
  findTempoFeeTokenOption,
  isTempoBatchSupportedAccountType,
  isTempoChain,
  listTempoFeeTokenOptionsFromCache,
  loadTempoFeeTokenOptionsState,
  shouldUseTempoTransaction,
} from '@/utils/tempo';
import tokenListStore from '@/store/tokens';

interface SignTxProps<TData extends any[] = any[]> {
  params: {
    session: {
      origin: string;
      icon: string;
      name: string;
    };
    data: TData;
    isGnosis?: boolean;
    account?: Account;
    $ctx?: any;
  };
  origin?: string;
  account: Account;
}

type PreExecTxRequest = Parameters<typeof openapi.preExecTx>[0];

const SignMainnetTx = ({ params, origin, account: $account }: SignTxProps) => {
  const { isGnosis } = params;
  const currentAccount = params.isGnosis ? params.account! : $account;
  const site = getDappSnapshot(origin || '');
  const [isReady, setIsReady] = useState(false);
  const [nonceChanged, setNonceChanged] = useState(false);
  const [canProcess, setCanProcess] = useState(true);
  const [cantProcessReason, setCantProcessReason] =
    useState<ReactNode | null>();
  const [gasPriceMedian, setGasPriceMedian] = useState<null | number>(null);
  const [recommendGasLimit, setRecommendGasLimit] = useState<string>('');
  const [gasUsed, setGasUsed] = useState(0);
  const [recommendGasLimitRatio, setRecommendGasLimitRatio] = useState(1); // 1 / 1.5 / 2
  const [recommendNonce, setRecommendNonce] = useState<string>('');
  const [updateId, setUpdateId] = useState(0);
  const [txDetail, setTxDetail] = useState<ExplainTxResponse | null>({
    pre_exec_version: 'v0',
    balance_change: {
      receive_nft_list: [],
      receive_token_list: [],
      send_nft_list: [],
      send_token_list: [],
      success: true,
      usd_value_change: 0,
    },
    trace_id: '',
    native_token: {
      amount: 0,
      chain: '',
      decimals: 18,
      display_symbol: '',
      id: '1',
      is_core: true,
      is_verified: true,
      is_wallet: true,
      is_infinity: true,
      logo_url: '',
      name: '',
      optimized_symbol: '',
      price: 0,
      symbol: '',
      time_at: 0,
      usd_value: 0,
    },
    gas: {
      gas_used: 0,
      gas_limit: 0,
      estimated_gas_cost_usd_value: 0,
      estimated_gas_cost_value: 0,
      estimated_gas_used: 0,
      estimated_seconds: 0,
      gas_ratio: 0,
    },
    pre_exec: {
      success: true,
      error: null,
      // err_msg: '',
    },
    recommend: {
      gas: '',
      nonce: '',
    },
    support_balance_change: true,
    type_call: {
      action: '',
      contract: '',
      contract_protocol_logo_url: '',
      contract_protocol_name: '',
    },
  });
  const latestSimulation = useRef(txDetail);
  const applySimulation = (result: ExplainTxResponse) => {
    latestSimulation.current = result;
    setTxDetail(result);
  };
  const [preparedActions, setPreparedActions] =
    useState<PreparedSecurityActions<ParsedTransactionActionData> | null>(null);
  const actionData = preparedActions?.actions[0]?.data || {};
  const actionRequireData = preparedActions?.actions[0]?.requireData || null;
  const explainSequence = useRef(0);
  const [preExecRetry] = useState(() =>
    createPreExecRetry((request: PreExecTxRequest) =>
      openapi.preExecTx(request),
    ),
  );
  const [keepGasSelection, setKeepGasSelection] = useState(false);
  const { t } = useTranslation();
  const [chainId, setChainId] = useState<number>(
    params.data[0].chainId && Number(params.data[0].chainId),
  );
  const chain = useFindChain({
    id: chainId,
  });
  const [inited, setInited] = useState(false);
  const [isHardware, setIsHardware] = useState(false);
  const [selectedGas, setSelectedGas] = useState<GasLevel | null>(null);
  const [gasList, setGasList] = useState<GasLevel[]>([
    {
      level: 'slow',
      front_tx_count: 0,
      price: 0,
      estimated_seconds: 0,
      base_fee: 0,
      priority_price: null,
    },
    {
      level: 'normal',
      front_tx_count: 0,
      price: 0,
      estimated_seconds: 0,
      base_fee: 0,
      priority_price: null,
    },
    {
      level: 'fast',
      front_tx_count: 0,
      price: 0,
      estimated_seconds: 0,
      base_fee: 0,
      priority_price: null,
    },
    {
      level: 'custom',
      price: 0,
      front_tx_count: 0,
      estimated_seconds: 0,
      base_fee: 0,
      priority_price: null,
    },
  ]);

  const currentAccountType = currentAccount?.type;

  const [gasLessLoading, setGasLessLoading] = useState(false);
  const [isFirstGasLessLoading, setIsFirstGasLessLoading] = useState(true);
  const [canUseGasLess, setCanUseGasLess] = useState(false);
  const [useGasLess, setUseGasLess] = useState(false);

  const [isGnosisAccount, setIsGnosisAccount] = useState(false);

  const [gasLessFailedReason, setGasLessFailedReason] = useState<
    string | undefined
  >(undefined);
  // const [isGnosisAccount, setIsGnosisAccount] = useState(false);
  // const [isCoboArugsAccount, setIsCoboArugsAccount] = useState(false);
  const isCoboArugsAccount = false;
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [gnosisFooterBarVisible, setGnosisFooterBarVisible] = useState(false);
  const [currentGnosisAdmin, setCurrentGnosisAdmin] = useState<Account | null>(
    null,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  // const scrollRefSize = useSize(scrollRef);
  // const scrollInfo = useScroll(scrollRef);
  if (!chain) {
    throw new Error('No support chain found');
  }
  const [support1559, setSupport1559] = useState(!!chain?.eip?.['1559']);
  const [footerShowShadow, setFooterShowShadow] = useState(false);
  const apiApprovalSecurityEngine = useApprovalSecurityEngine();
  const { currentTx } = apiApprovalSecurityEngine;

  // useTestnetCheck({
  //   chainId,
  //   onOk: () => {
  //     handleCancel();
  //   },
  // });

  const recommendNoncePromiseRef = useRef<Promise<string> | null>(null);

  const {
    data = '0x',
    from,
    gas,
    gasPrice,
    nonce,
    to,
    value,
    maxFeePerGas,
    isSpeedUp,
    isCancel,
    isSend,
    isSwap,
    isBridge,
    swapPreferMEVGuarded,
    isViewGnosisSafe: requestedViewGnosisSafe,
    reqId,
    safeTxGas,
    authorizationList,
    type,
    calls,
    feeToken,
    feePayer,
    feePayerSignature,
    nonceKey,
    keyAuthorization,
    validBefore,
    validAfter,
  } = useMemo(() => {
    const normalizedTx = normalizeTxParams(params.data[0]);
    if (
      !shouldUseTempoTransaction({
        tx: normalizedTx as Record<string, unknown>,
        chainServerId: chain.serverId,
      })
    ) {
      return normalizedTx;
    }
    return buildTempoTransaction(normalizedTx as any, {
      stripTopLevelData: true,
    });
  }, [chain.serverId, params.data]);

  const gnosisOperation = Number(params.data[0]?.operation) === 1 ? 1 : 0;

  const isViewGnosisSafe = isQueuedSafeTransaction(
    origin,
    requestedViewGnosisSafe,
  );

  const is7702 = is7702Tx({ authorizationList } as any);

  const enable7702 = (is7702 && isSpeedUp) || params?.$ctx?.eip7702Revoke;

  const show7702warning = is7702 && !(isSpeedUp || params?.$ctx?.eip7702Revoke);

  console.log('show7702warning', {
    params,
    is7702,
    enable7702,
  });

  const [pushInfo, setPushInfo] = useState<{
    type: TxPushType;
    lowGasDeadline?: number;
  }>({
    type: swapPreferMEVGuarded ? 'mev' : 'default',
  });

  // Built-in flows that send several txs in a row preset each nonce, so the
  // signing page must keep it instead of recomputing one per page. A Safe tx
  // carries its Safe nonce, which keeps its own handling below.
  const hasPresetNonce =
    origin === INTERNAL_REQUEST_ORIGIN &&
    !!nonce &&
    currentAccountType !== KEYRING_TYPE.GnosisKeyring;

  let updateNonce = true;
  if (
    isCancel ||
    isSpeedUp ||
    (nonce && from === to) ||
    nonceChanged ||
    hasPresetNonce
  ) {
    updateNonce = false;
  }

  const getGasPrice = (): string | undefined => {
    let result: string | undefined;
    if (maxFeePerGas) {
      result = isHexString(maxFeePerGas)
        ? maxFeePerGas
        : intToHex(maxFeePerGas);
    }
    if (gasPrice) {
      result = isHexString(gasPrice) ? gasPrice : intToHex(parseInt(gasPrice));
    }
    if (!result || !isHexString(result)) {
      return undefined;
    }
    return result;
  };
  const [tx, setTx] = useState<
    TxWithTempoExtras<Tx> & { authorizationList?: any }
  >({
    chainId,
    data: data || '0x', // can not execute with empty string, use 0x instead
    from,
    gas: enable7702
      ? getEIP7702MiniGasLimit(gas || params.data[0].gasLimit)
      : gas || params.data[0].gasLimit,
    gasPrice: getGasPrice(),
    nonce,
    to,
    value,
    type,
    calls,
    feeToken,
    feePayer,
    feePayerSignature,
    nonceKey,
    keyAuthorization,
    validBefore,
    validAfter,
    authorizationList:
      params?.$ctx?.eip7702RevokeAuthorization || authorizationList,
  });
  // Preserve the gas bound supplied with the original signing request.
  const dappGasLimitRef = useRef(tx.gas);
  const [realNonce, setRealNonce] = useState<string>(
    hasPresetNonce ? String(nonce) : '',
  );
  const [estimatedGasLimit, setEstimatedGasLimit] = useState<string>();
  const [manualGasLimit, setManualGasLimit] = useState<string>();
  const gasLimit = manualGasLimit ?? estimatedGasLimit;
  const [safeInfo, setSafeInfo] = useState<BasicSafeInfo | null>(null);
  const [maxPriorityFee, setMaxPriorityFee] = useState(0);
  const [nativeTokenBalance, setNativeTokenBalance] = useState('0x0');
  const [gasToken, setGasToken] = useState<GasTokenInfo | undefined>(undefined);
  const [tempoGasTokenList, setTempoGasTokenList] = useState<
    TempoFeeTokenOption[]
  >([]);
  const [tempoGasTokenLoading, setTempoGasTokenLoading] = useState(false);
  const [tempoCurrentFeeTokenId, setTempoCurrentFeeTokenId] = useState('');
  // Kept with tempoCurrentFeeTokenId: a stored pathUSD preference looks the same
  // as the no-preference default, and only the latter falls back to OUSD.
  const tempoHasUserFeeTokenPreferenceRef = useRef<boolean | undefined>(
    undefined,
  );
  const [tempoPreferredFeeTokenId, setTempoPreferredFeeTokenId] = useState('');
  const manuallySelectedTempoFeeToken = useRef<string | undefined>(undefined);
  const security = useActionSecurity(
    preparedActions,
    apiApprovalSecurityEngine,
    'transaction',
  );
  const { blocked: securityBlocked } = security;
  // Keep the last ready security evaluation on screen while the same approval
  // re-explains, so the action body does not collapse into skeleton cards.
  const securitySnapshotRef = useRef<{
    engineResults: typeof security.engineResults;
    resultList: typeof security.resultList;
    securityScopes: typeof security.securityScopes;
    securityLevel: typeof security.securityLevel;
    hasUnProcessSecurityResult: boolean;
  } | null>(null);
  if (security.ready) {
    securitySnapshotRef.current = {
      engineResults: security.engineResults,
      resultList: security.resultList,
      securityScopes: security.securityScopes,
      securityLevel: security.securityLevel,
      hasUnProcessSecurityResult: security.hasUnProcessSecurityResult,
    };
  }
  const displayedSecurity = securitySnapshotRef.current;
  const displayEngineResults = displayedSecurity?.engineResults ?? [];
  const displaySecurityResultList = displayedSecurity?.resultList ?? [];
  const displaySecurityScopes = displayedSecurity?.securityScopes ?? [];
  const displaySecurityLevel = displayedSecurity?.securityLevel;
  const displayHasUnProcessSecurityResult =
    displayedSecurity?.hasUnProcessSecurityResult ?? false;
  const hasPreparedContent = !!preparedActions;
  const isRefreshing = hasPreparedContent && !(isReady && security.ready);
  const isMultiActions = preparedActions?.type === 'multi';
  const multiActionList = useMemo(
    () => preparedActions?.actions.map(action => action.data) || [],
    [preparedActions],
  );
  const multiActionRequireDataList = useMemo(
    () => preparedActions?.actions.map(action => action.requireData) || [],
    [preparedActions],
  );
  const multiActionEngineResultList = displaySecurityResultList;
  const executeSecurityEngine = security.retry;
  // A confirmation opened for the failed simulation may still be awaiting biometrics.
  const canSubmit = () =>
    txDetail === latestSimulation.current && security.canSubmit();
  const [getApproval, resolveApproval, rejectApproval] = useApproval({
    canResolve: () => isReady && canSubmit(),
  });
  const invalidateSecurity = () => {
    explainSequence.current += 1;
    security.invalidate();
    setIsReady(false);
  };
  const [isShowBlockedTransactionDialog, setIsShowBlockedTransactionDialog] =
    useState(false);

  const isGasTopUp = tx.to?.toLowerCase() === GAS_TOP_UP_ADDRESS.toLowerCase();
  const isGasAccountTopUpFlow = !!params?.$ctx?.gasAccountTopUp || isGasTopUp;

  const checkTxValueInBalance = useMemo(
    () => !isTempoChain(chain?.serverId),
    [chain?.serverId],
  );

  const gasCalcMethod = useCallback(
    (price: number) => {
      return explainGas({
        gasUsed,
        gasPrice: price,
        chainId,
        nativeTokenPrice: txDetail?.native_token.price || 0,
        tx,
        gasLimit,
        account: currentAccount,
        gasTokenDecimals: gasToken?.decimals || 18,
      });
    },
    [
      chainId,
      currentAccount,
      gasLimit,
      gasUsed,
      gasToken?.decimals,
      tx,
      txDetail?.native_token.price,
    ],
  );

  const gasExplainResponse = useExplainGas({
    gasUsed,
    gasPrice: selectedGas?.price || 0,
    chainId,
    nativeTokenPrice: txDetail?.native_token.price || 0,
    tx,
    gasLimit,
    isReady,
    account: currentAccount,
    gasTokenDecimals: gasToken?.decimals || 18,
  });

  const checkErrors = useCheckGasAndNonce({
    recommendGasLimit,
    recommendNonce,
    gasLimit: Number(gasLimit),
    nonce: Number(realNonce || tx.nonce),
    gasExplainResponse,
    isSpeedUp,
    isCancel,
    tx,
    isGnosisAccount: isGnosisAccount,
    nativeTokenBalance,
    recommendGasLimitRatio,
    gasTokenDecimals: gasToken?.decimals || 18,
    gasTokenId: gasToken?.tokenId,
    tempoPreferredFeeTokenId,
    checkTxValueInBalance,
  });

  const isGasNotEnough = useMemo(() => {
    return checkErrors.some(e => e.code === 3001);
  }, [checkErrors]);

  const isSupportedAddr = useMemo(() => {
    const isNotWalletConnect =
      currentAccountType !== KEYRING_TYPE.WalletConnectKeyring;
    const isNotWatchAddress =
      currentAccountType !== KEYRING_TYPE.WatchAddressKeyring;

    if (!isNotWalletConnect) {
      setGasLessFailedReason(
        t('page.signFooterBar.gasless.walletConnectUnavailableTip'),
      );
    }

    if (!isNotWatchAddress) {
      setGasLessFailedReason(
        t('page.signFooterBar.gasless.watchUnavailableTip'),
      );
    }

    return isNotWatchAddress && isNotWalletConnect;
  }, [currentAccountType, t]);

  const [noCustomRPC, setNoCustomRPC] = useState(true);
  const [manualGasMethod, setManualGasMethod] = useState<
    ApprovalGasMethod | undefined
  >(undefined);

  const txs = useMemo(() => {
    return [
      {
        ...tx,
        nonce: realNonce,
        gasPrice: tx.gasPrice || tx.maxFeePerGas,
        gas: gasLimit,
      },
    ] as Tx[];
  }, [tx, realNonce, gasLimit]);
  const gasMethodScopeKey = useMemo(
    () =>
      [
        chainId,
        currentAccount.address,
        currentAccount.type,
        isCancel ? 'cancel' : '',
        isSpeedUp ? 'speedup' : '',
        tx.data || '',
        tx.from || '',
        tx.to || '',
        tx.value || '',
      ].join('|'),
    [
      chainId,
      currentAccount.address,
      currentAccount.type,
      isCancel,
      isSpeedUp,
      tx.data,
      tx.from,
      tx.to,
      tx.value,
    ],
  );

  useEffect(() => {
    setManualGasMethod(undefined);
  }, [gasMethodScopeKey]);

  const {
    gasAccountCost,
    gasMethod,
    setGasMethod,
    gasAccountCanPay,
    canUseGasAccount,
    canGotoUseGasAccount,
    canDepositUseGasAccount,
    gasAccountCostFn,
    gasAccountAddress,
    sig,
    isFirstGasCostLoading,
  } = useGasAccountTxsCheck({
    isReady,
    txs,
    noCustomRPC,
    isSupportedAddr,
    currentAccount,
  });
  const effectiveGasMethod = manualGasMethod ?? gasMethod;
  const effectiveGasAccountCanPay =
    effectiveGasMethod === 'gasAccount' && gasAccountCanPay;
  const gasAccountChainSupported = !!canUseGasAccount;
  const handleAutoChangeGasMethod = useMemoizedFn(
    (method: ApprovalGasMethod) => {
      setGasMethod(method);
      if (method === 'gasAccount') {
        setUseGasLess(false);
      }
    },
  );
  const handleManualChangeGasMethod = useMemoizedFn(
    (method: ApprovalGasMethod) => {
      setManualGasMethod(method);
      setGasMethod(method);
      setUseGasLess(false);
    },
  );
  const showTempoGasTokenSelector = useMemo(
    () =>
      isTempoChain(chain?.serverId) &&
      effectiveGasMethod !== 'gasAccount' &&
      isTempoBatchSupportedAccountType(currentAccount?.type),
    [chain?.serverId, currentAccount?.type, effectiveGasMethod],
  );

  const getCachedTokenItems = useMemoizedFn(() => {
    const tokenList =
      tokenListStore.getState().tokenListMap[
        currentAccount.address.toLowerCase()
      ] || [];

    return tokenList as unknown as TokenItem[];
  });

  const syncTempoGasTokenState = useMemoizedFn((token: TempoFeeTokenOption) => {
    setGasToken({
      tokenId: token.id,
      symbol: token.display_symbol || token.optimized_symbol || token.symbol,
      decimals: token.decimals || 18,
      logoUrl: token.logo_url,
    });
    setNativeTokenBalance(
      new BigNumber(token.raw_amount_hex_str || 0, 16).toFixed(0),
    );
  });

  const handleSelectTempoGasToken = useMemoizedFn(
    (token: TempoFeeTokenOption) => {
      if (token.isDisabledByTempoGasBalance) {
        return;
      }

      const tokenId = token.id;
      manuallySelectedTempoFeeToken.current = tokenId;
      syncTempoGasTokenState(token);
      setTempoPreferredFeeTokenId(tokenId);
      setTx(prev => ({
        ...prev,
        feeToken: tokenId,
      }));
    },
  );

  const checkGasLevelIsNotEnough = useMemoizedFn(
    async (
      gas: GasSelectorResponse,
      type: 'gasAccount' | 'native' = 'native',
    ): Promise<[boolean, number, GasAccountCheckResult?]> => {
      if (!isReady) {
        return [true, 0];
      }

      const {
        tx: nextTx,
        nonceHex,
        gasLimitHex,
        validationGasPrice,
      } = buildGasLevelValidationTx({
        tx,
        gas,
        support1559,
        enable7702,
      });

      if (type === 'gasAccount') {
        return checkGasAccountLevelInsufficient({
          tx: nextTx,
          gasLimitHex,
          validationGasPrice,
          validateGasAccountLevel: async txs =>
            checkGasAccountLevelValidation({
              isReady,
              noCustomRPC,
              isSupportedAddr,
              sig,
              gasAccountAddress,
              txs,
            }),
        });
      }

      return checkNativeLevelInsufficient({
        tx: nextTx,
        gasPrice: gas.price,
        gasUsed,
        chainId,
        nativeTokenPrice: txDetail?.native_token.price || 0,
        gasLimitHex,
        recommendGasLimitRatio,
        recommendGasLimit,
        recommendNonce,
        nonceHex,
        isCancel,
        isSpeedUp,
        isGnosisAccount,
        nativeTokenBalance,
        explainGasFn: async params =>
          explainGas({
            ...params,
            account: currentAccount,
            gasTokenDecimals: gasToken?.decimals || 18,
          }),
        gasTokenId: gasToken?.tokenId,
        tempoPreferredFeeTokenId,
      });
    },
  );

  useEffectiveApprovalGasMethod({
    isReady,
    isFirstGasLessLoading,
    isGasNotEnough: !!isGasNotEnough,
    gasAccountChainSupported,
    noCustomRPC,
    canUseGasLess: !!canUseGasLess,
    manualGasMethod:
      manualGasMethod ?? (keepGasSelection ? gasMethod : undefined),
    gasMethod,
    setGasMethod: handleAutoChangeGasMethod,
    autoSwitchKey: gasMethodScopeKey,
  });

  useEffect(() => {
    const hasCustomRPC = async () => {
      if (chain?.enum) {
        const b = await apiCustomRPC.hasCustomRPC(chain?.enum);
        if (b) {
          setGasLessFailedReason(
            t('page.signFooterBar.gasless.customRpcUnavailableTip'),
          );
        }
        setNoCustomRPC(!b);
      }
    };
    hasCustomRPC();
  }, [chain?.enum, t]);

  const [gasLessConfig, setGasLessConfig] = useState<GasLessConfig | undefined>(
    undefined,
  );

  const [isShowCustomRPCErrorModal, setIsShowCustomRPCErrorModal] =
    useState(false);

  const getRetryParams = useMemoizedFn((original: Tx) =>
    buildPreExecRetryParams({
      tx,
      originalNonce: original.nonce,
      realNonce,
      isGnosisAccount,
      manualGasLimit,
      dappGasLimit: dappGasLimitRef.current,
      support1559,
      maxPriorityFee,
      updateNonce,
    }),
  );

  const estimatePreExecGas = useMemoizedFn(
    async (
      simulation: ExplainTxResponse,
      simulationTx: Tx,
      transferGas: Promise<number>,
      preparedBlock?: Promise<BlockInfo | null>,
    ) => {
      // A limit derived from a failed simulation must not become the dapp's floor.
      const gasTx = { ...simulationTx, gas: dappGasLimitRef.current };
      const { gas, needRatio, gasUsed } = await getRecommendGas({
        transferGas: await transferGas,
        gasUsed: simulation.gas.gas_used,
        gas: simulation.gas.success
          ? simulation.gas.gas_limit || simulation.gas.gas_used
          : 0,
        tx: gasTx,
        chainId,
      });
      const estimate =
        gasTx.gas &&
        origin === INTERNAL_REQUEST_ORIGIN &&
        canKeepGasLimit(gasTx, gasTx.gas, gas)
          ? { gasLimit: intToHex(Number(gasTx.gas)), recommendGasLimitRatio: 1 }
          : await calcGasLimit({
              chain,
              tx: gasTx,
              gas,
              selectedGas,
              nativeTokenBalance,
              explainTx: simulation,
              needRatio,
              account: currentAccount,
              preparedBlock,
              gasTokenDecimals: gasToken?.decimals || 18,
              checkTxValueInBalance,
            });
      return {
        ...estimate,
        gasUsed,
        recommendGasLimit: `0x${gas.toString(16)}`,
      };
    },
  );

  const applyEstimate = (
    estimate: Awaited<ReturnType<typeof estimatePreExecGas>>,
  ) => {
    setGasUsed(estimate.gasUsed);
    setRecommendGasLimit(estimate.recommendGasLimit);
    setRecommendGasLimitRatio(estimate.recommendGasLimitRatio);
    setEstimatedGasLimit(estimate.gasLimit);
  };

  const explainTx = async (address: string, sequence: number) => {
    const isCurrent = () => sequence === explainSequence.current;
    // The nonce follows the feature's own local txs; a dapp tx has none and
    // only follows completed and recent pending ones.
    const nonceScope =
      origin === INTERNAL_REQUEST_ORIGIN
        ? resolvePreExecScope(params?.$ctx?.ga)
        : null;
    let recommendNonce = updateNonce ? '0x0' : tx.nonce || '0x0';
    if (!isGnosisAccount) {
      try {
        if (updateNonce) {
          if (recommendNoncePromiseRef.current) {
            recommendNonce = (await recommendNoncePromiseRef.current) || '0x0';
            recommendNoncePromiseRef.current = null;
          } else {
            recommendNonce = await getRecommendNonce({
              tx,
              chainId,
              account: currentAccount,
              scope: nonceScope,
            });
          }
        }
        // A preset nonce is signed as is; still compare it with the chain so
        // a stale one shows the nonce-too-low warning.
        const validateNonce = hasPresetNonce
          ? await getRecommendNonce({
              tx,
              chainId,
              account: currentAccount,
              scope: nonceScope,
            })
          : recommendNonce;
        if (sequence !== explainSequence.current) return;
        setRecommendNonce(validateNonce);
      } catch (e) {
        if (await apiCustomRPC.hasCustomRPC(chain.enum)) {
          setIsShowCustomRPCErrorModal(true);
        }
        throw e;
      }
    }
    if (updateNonce && !isGnosisAccount) {
      setRealNonce(recommendNonce);
    } // do not overwrite nonce if from === to(cancel transaction)

    const explainNonce = (updateNonce ? recommendNonce : tx.nonce) || '0x1';
    const delegateCall = isGnosisAccount && gnosisOperation === 1;
    const parseTxPromise = openapi.parseTx({
      chainId: chain.serverId,
      tx: omit(
        {
          ...tx,
          gas: '0x0',
          nonce: (updateNonce ? recommendNonce : tx.nonce) || '0x1',
          value: tx.value || '0x0',
          // todo
          to: tx.to || '',
          type:
            tx.type || (is7702Tx(tx as any) ? 4 : support1559 ? 2 : undefined),
          authorizationList:
            params?.$ctx?.eip7702RevokeAuthorization ||
            authorizationList?.map(e => [
              new BigNumber(e.chainId).toNumber(),
              e.address,
              new BigNumber(e.nonce).toNumber(),
            ]),
        },
        !enable7702 ? ['authorizationList'] : [],
      ),
      origin: origin || '',
      addr: address,
    });

    // Dapps usually wait for the previous tx to land, so replaying local
    // pending txs only skews their simulation.
    const pendingTxScope =
      origin !== INTERNAL_REQUEST_ORIGIN
        ? null
        : isSpeedUp || isCancel
        ? 'all'
        : nonceScope;
    const pendingTxListPromise = apisTransactionHistory.getPendingTxs({
      recommendNonce,
      address,
      chainId: tx.chainId,
      scope: pendingTxScope,
    });

    const blockPromise: Promise<BlockInfo | null> =
      isHyperEvmChain(chain.id) &&
      currentAccount.type !== KEYRING_TYPE.GnosisKeyring
        ? Promise.resolve(null)
        : apiProvider
            .requestETHRpc<BlockInfo>(
              {
                method: 'eth_getBlockByNumber',
                params: ['latest', false],
              },
              chain.serverId,
              currentAccount,
            )
            .catch(() => null);

    const loadTransferGas = (transfer: Tx) =>
      prepareTransferGas(transfer, data =>
        apiProvider.requestETHRpc<string>(data, chain.serverId, currentAccount),
      );
    const transferGas = loadTransferGas(tx);
    const simulate = async () => {
      const request: PreExecTxRequest = {
        tx: {
          ...tx,
          nonce: explainNonce, // set a mock nonce for explain if dapp not set it
          data: tx.data,
          value: tx.value || '0x0',
          gas: manualGasLimit ?? tx.gas ?? '',
        },
        origin: origin || '',
        address,
        updateNonce,
        pending_tx_list: await pendingTxListPromise,
        delegate_call: delegateCall,
      };
      return { request, result: await openapi.preExecTx(request) };
    };
    const [parsedTx, { request: preExecRequest, result: simulation }] =
      await Promise.all([parseTxPromise, simulate()]);
    if (!isCurrent()) return;

    const prepareActions = (
      result: ExplainTxResponse,
      request: PreExecTxRequest,
      previous?: PreparedSecurityActions<ParsedTransactionActionData>,
    ) =>
      prepareSignTxActions({
        parsedTx,
        simulation: result,
        tx: { ...request.tx, gas: '0x0' },
        address,
        chainServerId: chain.serverId,
        previous,
      });
    const [estimate, prepared] = await Promise.all([
      estimatePreExecGas(
        simulation,
        preExecRequest.tx,
        transferGas,
        blockPromise,
      ),
      prepareActions(simulation, preExecRequest),
    ]);
    if (!isCurrent()) return;
    applyEstimate(estimate);
    applySimulation(simulation);
    setPreparedActions(prepared);

    const approval = await getApproval();
    if (!isCurrent()) return;
    if (approval?.signingTxId) {
      const first = prepared.actions[0];
      await transactionHistoryServiceApi.updateSigningTx(approval.signingTxId, {
        rawTx: { nonce: updateNonce ? recommendNonce : tx.nonce },
        explain: {
          ...simulation,
          approvalId: approval.id,
          calcSuccess: !checkErrors.length,
        },
        action: { actionData: first.data, requiredData: first.requireData },
      });
    }
    if (!isCurrent()) return;
    setIsReady(true);
    if (simulation.pre_exec.success) return;

    const matchesCurrentTx = (request: PreExecTxRequest) => {
      const latest = getRetryParams(preExecRequest.tx);
      return (
        request.updateNonce === latest.updateNonce &&
        isEqual(request.tx, latest.tx)
      );
    };

    preExecRetry.schedule({
      isCurrent,
      getRequest: async () => {
        const retryParams = getRetryParams(preExecRequest.tx);
        const nonce = retryParams.tx.nonce;
        return {
          ...preExecRequest,
          ...retryParams,
          pending_tx_list:
            nonce === preExecRequest.tx.nonce
              ? preExecRequest.pending_tx_list
              : await apisTransactionHistory.getPendingTxs({
                  recommendNonce: nonce,
                  address,
                  chainId: retryParams.tx.chainId,
                  // Replay the same pending txs as the first pre-exec.
                  scope: pendingTxScope,
                }),
        };
      },
      onSuccess: async (result, request, isActive) => {
        if (!matchesCurrentTx(request)) return false;
        const [nextEstimate, nextPrepared] = await Promise.all([
          // A failed retry should not start another RPC on every timer tick.
          estimatePreExecGas(result, request.tx, loadTransferGas(request.tx)),
          prepareActions(
            result,
            request,
            request.tx.nonce === preExecRequest.tx.nonce ? prepared : undefined,
          ),
        ]);
        if (!isActive() || !matchesCurrentTx(request)) return false;

        // Keep acknowledgements when the simulation leaves the action unchanged.
        if (nextPrepared !== prepared) {
          security.invalidate();
          setPreparedActions(nextPrepared);
        }
        setKeepGasSelection(true);
        applyEstimate(nextEstimate);
        applySimulation(result);
        return true;
      },
    });
  };

  const explain = async () => {
    preExecRetry.cancel();
    invalidateSecurity();
    setKeepGasSelection(false);
    try {
      await explainTx(currentAccount.address, explainSequence.current);
    } catch (e: any) {
      console.error(e);
      toast.show(e.message || JSON.stringify(e));
    }
  };

  const handleGnosisConfirm = async (account: Account) => {
    if (!safeInfo) {
      return;
    }
    setGnosisFooterBarVisible(true);
    setCurrentGnosisAdmin(account);
  };

  const handleGnosisSign = async () => {
    if (!isReady || !canSubmit()) return;
    const account = currentGnosisAdmin;
    if (!safeInfo || !account) {
      return;
    }
    if (activeApprovalPopup()) {
      return;
    }

    if (account?.type === KEYRING_TYPE.HdKeyring) {
      await invokeEnterPassphrase(account.address);
    }

    if (!isViewGnosisSafe) {
      const params: any = {
        from: tx.from,
        to: tx.to,
        data: tx.data,
        value: tx.value,
        operation: gnosisOperation,
        safeTxGas: safeTxGas,
      };
      params.nonce = realNonce;
      await apisSafe.buildGnosisTransaction(
        tx.from,
        account,
        params,
        safeInfo.version,
        chain.network,
      );
    }
    const typedData = await apisSafe.gnosisGenerateTypedData();
    // Queued proposals sign the stored transaction, independently of the preview.
    if (
      !typedData ||
      (isViewGnosisSafe &&
        !matchesSafeCalldata(tx.data, typedData.message?.data))
    ) {
      toast.show(t('page.signTx.errorRetry.InvalidTx'));
      return;
    }

    if (!canSubmit()) return;
    if (!(await getApproval()) || !canSubmit()) return;
    if (WaitingSignComponent[account.type]) {
      const signingOperationId = createSigningOperationId();
      apisKeyring.signTypedDataWithUI(
        account.type,
        account.address,
        typedData as any,
        {
          brandName: account.brandName,
          version: 'V4',
          signingOperationId,
        },
      );

      resolveApproval({
        uiRequestComponent: WaitingSignComponent[account.type],
        signingOperationId,
        type: account.type,
        address: account.address,
        data: [account.address, JSON.stringify(typedData)],
        isGnosis: true,
        account: account,
        $account: account,
        extra: {
          popupProps: {
            maskStyle: {
              backgroundColor: 'transparent',
            },
          },
        },
      });
    } else {
      // it should never go to here
      try {
        let result = await apisKeyring.signTypedData(
          account.type,
          account.address,
          typedData as any,
          {
            version: 'V4',
          },
        );
        result = adjustV('eth_signTypedData', result);

        const sigs = await apisSafe.getGnosisTransactionSignatures();
        if (sigs.length > 0) {
          await apisSafe.gnosisAddConfirmation(account.address, result);
        } else {
          await apisSafe.gnosisAddSignature(account.address, result);
          await apisSafe.postGnosisTransaction();
        }
        resolveApproval();
      } catch (e) {
        toast.show((e as any).message);
      }
    }
    return;
  };

  const { loading: isSubmittingGnosis, runAsync: runHandleGnosisSign } =
    useRequest(handleGnosisSign, {
      manual: true,
    });

  const { activeApprovalPopup } = useCommonPopupView();
  const invokeEnterPassphrase = useEnterPassphraseModal('address');

  const handleAllow = async () => {
    if (!selectedGas || !isReady || !canSubmit()) {
      return;
    }

    if (activeApprovalPopup()) {
      return;
    }

    if (currentAccount?.type === KEYRING_TYPE.HdKeyring) {
      await invokeEnterPassphrase(currentAccount.address);
    }

    try {
      validateGasPriceRange(tx);
    } catch (e: any) {
      toast.show(e.message || JSON.stringify(e));
      return;
    }

    const selected: ChainGas = {
      lastTimeSelect: selectedGas.level === 'custom' ? 'gasPrice' : 'gasLevel',
    };
    if (selectedGas.level === 'custom') {
      if (support1559) {
        selected.gasPrice = parseInt(tx.maxFeePerGas!);
      } else {
        selected.gasPrice = parseInt(tx.gasPrice!);
      }
    } else {
      selected.gasLevel = selectedGas.level;
    }
    if (!isSpeedUp && !isCancel && !isSwap) {
      await updateLastTimeGasSelection(chainId, selected);
    }
    const transaction: TxWithTempoExtras<Tx> = {
      from: tx.from,
      to: tx.to,
      data: tx.data,
      nonce: tx.nonce,
      value: tx.value,
      chainId: tx.chainId,
      gas: '',
      type: tx.type,
      calls: tx.calls,
      feeToken: tx.feeToken,
      feePayer: tx.feePayer,
      feePayerSignature: tx.feePayerSignature,
      nonceKey: tx.nonceKey,
      keyAuthorization: tx.keyAuthorization,
      validBefore: tx.validBefore,
      validAfter: tx.validAfter,
    };
    if (support1559) {
      transaction.maxFeePerGas = tx.maxFeePerGas;
      transaction.maxPriorityFeePerGas =
        maxPriorityFee < 0
          ? tx.maxFeePerGas
          : intToHex(Math.round(maxPriorityFee));
    } else {
      (transaction as Tx).gasPrice = tx.gasPrice;
    }

    const approval = await getApproval();
    if (!approval || !canSubmit()) return;

    approval.signingTxId &&
      (await transactionHistoryServiceApi.updateSigningTx(
        approval.signingTxId,
        {
          rawTx: {
            nonce: realNonce || tx.nonce,
          },
          explain: {
            ...txDetail!,
            approvalId: approval.id,
            calcSuccess: !(checkErrors.length > 0),
          },
          action: {
            actionData,
            requiredData: actionRequireData,
          },
        },
      ));

    if (!canSubmit()) return;
    if (currentAccount?.type && WaitingSignComponent[currentAccount.type]) {
      resolveApproval({
        ...transaction,
        isSend,
        nonce: realNonce || tx.nonce,
        gas: gasLimit,
        uiRequestComponent: WaitingSignComponent[currentAccount.type],
        type: currentAccount.type,
        address: currentAccount.address,
        traceId: txDetail?.trace_id,
        extra: {
          brandName: currentAccount.brandName,
        },
        $account: currentAccount,
        $ctx: params.$ctx,
        signingTxId: approval.signingTxId,
        pushType: pushInfo.type,
        lowGasDeadline: pushInfo.lowGasDeadline,
        reqId,
        isGasLess: effectiveGasMethod === 'native' ? useGasLess : false,
        isGasAccount: effectiveGasAccountCanPay,
        sig,
      });

      return;
    }

    if (isGnosisAccount || isCoboArugsAccount) {
      setDrawerVisible(true);
      return;
    }

    resolveApproval({
      ...transaction,
      nonce: realNonce || tx.nonce,
      gas: gasLimit,
      isSend,
      traceId: txDetail?.trace_id,
      signingTxId: approval.signingTxId,
      pushType: pushInfo.type,
      lowGasDeadline: pushInfo.lowGasDeadline,
      reqId,
    });
  };

  const handleGasChange = (gas: GasSelectorResponse) => {
    setSelectedGas({
      level: gas.level,
      front_tx_count: gas.front_tx_count,
      estimated_seconds: gas.estimated_seconds,
      base_fee: gas.base_fee,
      price: Math.round(gas.price),
      priority_price: gas.priority_price,
    });
    if (gas.level === 'custom') {
      setGasList(
        (gasList || []).map(item => {
          if (item.level === 'custom') {
            return gas;
          }
          return item;
        }),
      );
    }
    const price = intToHex(Math.round(gas.price));
    setTx(prev => ({
      ...prev,
      ...(support1559 ? { maxFeePerGas: price } : { gasPrice: price }),
    }));
    if (support1559) setMaxPriorityFee(Math.round(gas.maxPriorityFee));
  };

  const handleAdvancedSettingsChange = (gas: AdvancedSettingsChange) => {
    if (gas.gasLimitEdited) {
      const limit = intToHex(gas.gasLimit);
      setManualGasLimit(enable7702 ? getEIP7702MiniGasLimit(limit) : limit);
    }
    if (!gas.nonceEdited) return;
    const afterNonce = intToHex(gas.nonce);
    setTx(prev => ({ ...prev, nonce: afterNonce }));
    if (!isGnosisAccount) {
      setRealNonce(afterNonce);
    } else {
      if (safeInfo && safeInfo.nonce <= gas.nonce) {
        setRealNonce(afterNonce);
      } else {
        safeInfo && setRealNonce(`0x${safeInfo.nonce.toString(16)}`);
      }
    }
    setNonceChanged(true);
  };

  const handleCancel = () => {
    invalidateSecurity();
    setGnosisFooterBarVisible(false);
    rejectApproval('User rejected the request.');
  };

  const handleDrawerCancel = () => {
    setDrawerVisible(false);
  };

  const handleTxChange = (obj: Record<string, any>) => {
    invalidateSecurity();
    setTx({
      ...tx,
      ...obj,
    });
    // trigger explain
    setUpdateId(id => id + 1);
  };

  const loadGasMarket = async (
    chain: Chain,
    custom?: number,
  ): Promise<GasLevel[]> => {
    const list = await apiProvider.gasMarketV2(
      {
        chain,
        customGas: custom && custom > 0 ? custom : undefined,
        tx,
      },
      currentAccount,
    );
    setGasList(list);
    return list;
  };

  const loadGasMedian = async (chain: Chain) => {
    const { median } = await openapi.gasPriceStats(chain.serverId);
    setGasPriceMedian(median);
    return median;
  };

  const checkCanProcess = async () => {
    const session = params.session;

    if (currentAccount.type === KEYRING_TYPE.WatchAddressKeyring) {
      setCanProcess(false);
      setCantProcessReason(t('page.signTx.canOnlyUseImportedAddress'));
    }
  };

  const checkGasLessStatus = async () => {
    const sendUsdValue =
      txDetail?.balance_change.send_token_list?.reduce((sum, item) => {
        return new BigNumber(item.raw_amount || 0)
          .div(10 ** item.decimals)
          .times(item.price || 0)
          .plus(sum);
      }, new BigNumber(0)) || new BigNumber(0);
    const receiveUsdValue =
      txDetail?.balance_change?.receive_token_list.reduce((sum, item) => {
        return new BigNumber(item.raw_amount || 0)
          .div(10 ** item.decimals)
          .times(item.price || 0)
          .plus(sum);
      }, new BigNumber(0)) || new BigNumber(0);
    try {
      setGasLessLoading(true);
      const res = await openapi.gasLessTxCheck({
        tx: {
          ...tx,
          nonce: realNonce || tx.nonce,
          gasPrice: tx.gasPrice || tx.maxFeePerGas,
          gas: gasLimit,
        },
        usdValue: Math.max(sendUsdValue.toNumber(), receiveUsdValue.toNumber()),
        preExecSuccess: txDetail?.pre_exec?.success || false,
        gasUsed: txDetail?.gas?.gas_used || 0,
      });

      setCanUseGasLess(res.is_gasless);
      setGasLessFailedReason(res.desc);
      setGasLessLoading(false);
      setGasLessConfig(
        res.is_gasless && res?.promotion?.config
          ? res.promotion.id === '0ca5aaa5f0c9217e6f45fe1d109c24fb'
            ? {
                ...res.promotion.config,
                dark_color: '',
                theme_color: '',
              }
            : res?.promotion?.config
          : undefined,
      );
    } catch (error) {
      setCanUseGasLess(false);
      setGasLessConfig(undefined);
      setGasLessLoading(false);
    }
  };

  const getSafeInfo = async () => {
    const networkId = '' + chainId;
    let safeInfo: BasicSafeInfo | null = null;
    try {
      safeInfo = await apisSafe.getBasicSafeInfo({
        address: currentAccount.address,
        networkId,
      });
    } catch (e) {
      let networkIds: string[] = [];
      try {
        networkIds = await apisSafe.getGnosisNetworkIds(currentAccount.address);
      } catch (e) {
        console.error(e);
      }
      if (!networkIds.includes(networkId)) {
        const msg = t('page.signTx.safeAddressNotSupportChain', {
          0: chain.name,
        });
        setTimeout(() => {
          rejectApproval(msg);
        }, 2000);
        throw new Error(msg);
      } else {
        throw e;
      }
    }
    const pendingTxs = await Safe.getPendingTransactions(
      currentAccount.address,
      networkId,
      safeInfo.nonce,
    );
    const maxNonceTx = maxBy(pendingTxs.results, item => +item.nonce);
    let recommendSafeNonce = maxNonceTx
      ? +maxNonceTx.nonce + 1
      : +safeInfo.nonce;

    setSafeInfo(safeInfo);
    setRecommendNonce(`0x${recommendSafeNonce.toString(16)}`);

    if (
      tx.nonce !== undefined &&
      tx.nonce !== null &&
      Number(tx.nonce || '0') >= safeInfo.nonce &&
      origin === INTERNAL_REQUEST_ORIGIN
    ) {
      recommendSafeNonce = Number(tx.nonce || '0');
      setRecommendNonce(tx.nonce || '0x0');
    }
    if (Number(tx.nonce || 0) < safeInfo.nonce) {
      setTx({
        ...tx,
        nonce: `0x${recommendSafeNonce.toString(16)}`,
      });
      setRealNonce(`0x${recommendSafeNonce.toString(16)}`);
    } else {
      setRealNonce(`0x${Number(tx.nonce).toString(16)}`);
    }
    if (tx.nonce === undefined || tx.nonce === null) {
      setTx({
        ...tx,
        nonce: `0x${recommendSafeNonce.toString(16)}`,
      });
      setRealNonce(`0x${recommendSafeNonce.toString(16)}`);
    }
  };

  const handleIgnoreAllRules = () => {
    if (!security.ready) return;
    apiApprovalSecurityEngine.processAllRules([
      ...currentTx.processedRules,
      ...security.pendingRuleKeys,
    ]);
  };

  const handleIgnoreRule = (id: string) => {
    apiApprovalSecurityEngine.processRule(
      id,
      currentTx.ruleDrawer.selectRule?.scope,
    );
    apiApprovalSecurityEngine.closeRuleDrawer();
  };

  const handleUndoIgnore = (id: string) => {
    apiApprovalSecurityEngine.unProcessRule(
      id,
      currentTx.ruleDrawer.selectRule?.scope,
    );
    apiApprovalSecurityEngine.closeRuleDrawer();
  };

  const handleRuleEnableStatusChange = async (id: string, value: boolean) => {
    security.invalidate();
    apiApprovalSecurityEngine.unProcessRule(
      id,
      currentTx.ruleDrawer.selectRule?.scope,
    );
    try {
      await apiSecurityEngine.ruleEnableStatusChange(id, value);
      await apiApprovalSecurityEngine.init();
    } finally {
      security.retry();
    }
  };

  const handleRuleDrawerClose = (update: boolean) => {
    if (update) {
      executeSecurityEngine();
    }
    apiApprovalSecurityEngine.closeRuleDrawer();
  };

  const checkIsBlockedTransaction = async () => {
    // A failed lookup only lets its own address through, so it can't hide a
    // blocked sender behind a receiver lookup error.
    if (await hasBlockedAddress(getTxAddressesToCheck(tx))) {
      setIsShowBlockedTransactionDialog(true);
    }
  };

  const init = async () => {
    try {
      await customRPCServiceApi.syncDefaultRPC();
    } catch (e) {
      console.error('signTx sync default rpc error', e);
    }
    apiApprovalSecurityEngine.resetCurrentTx();
    checkIsBlockedTransaction();
    try {
      const is1559 =
        support1559 &&
        SUPPORT_1559_KEYRING_TYPE.includes(currentAccount.type as any);
      setIsHardware(
        // !!Object.values(HARDWARE_KEYRING_TYPES).find(
        //   item => item.type === currentAccount.type,
        // ),
        false,
      );
      try {
        const balanceInfo = await getGasTokenBalance({
          chainId,
          address: currentAccount.address,
          account: currentAccount,
        });

        setNativeTokenBalance(balanceInfo.rawBalance);
        setGasToken(balanceInfo.token);
        if (isTempoChain(chain.serverId)) {
          setTempoGasTokenLoading(true);
          const {
            options,
            currentFeeTokenId,
            hasUserFeeTokenPreference,
            preferredTokenId,
            selectedOption,
          } = await loadTempoFeeTokenOptionsState({
            account: currentAccount,
            userAddress: currentAccount.address,
            chainServerId: chain.serverId,
            tokenList: getCachedTokenItems(),
            txFeeToken: tx.feeToken as string | undefined,
            maxGasCostRawAmount: gasExplainResponse.maxGasCostRawAmount,
            maxGasCostRawAmountDecimals: balanceInfo.token.decimals || 18,
            maxGasCostRawAmountIn18: calcTempoMaxGasCostRawAmountIn18([tx]),
          });

          tempoHasUserFeeTokenPreferenceRef.current = hasUserFeeTokenPreference;
          setTempoCurrentFeeTokenId(currentFeeTokenId);
          setTempoPreferredFeeTokenId(preferredTokenId);
          setTempoGasTokenList(options);
          if (selectedOption) {
            syncTempoGasTokenState(selectedOption);
          }
        }
      } catch (e) {
        if (await apiCustomRPC.hasCustomRPC(chain.enum)) {
          setIsShowCustomRPCErrorModal(true);
        }
        throw e;
      } finally {
        setTempoGasTokenLoading(false);
      }

      if (currentAccount.type === KEYRING_TYPE.GnosisKeyring) {
        setIsGnosisAccount(true);
        await getSafeInfo();
      }
      checkCanProcess();
      const lastTimeGas: ChainGas | null = await getLastTimeGasSelection(
        chainId,
      );
      let customGasPrice = 0;
      if (lastTimeGas?.lastTimeSelect === 'gasPrice' && lastTimeGas.gasPrice) {
        // use cached gasPrice if exist
        customGasPrice = lastTimeGas.gasPrice;
      }
      if (
        isSpeedUp ||
        isCancel ||
        ((isSend || isSwap || isBridge) && tx.gasPrice)
      ) {
        // use gasPrice set by dapp when it's a speedup or cancel tx
        customGasPrice = parseInt(tx.gasPrice!);
      }
      const gasList = await loadGasMarket(chain, customGasPrice);
      loadGasMedian(chain);
      let gas: GasLevel | null = null;

      if (
        ((isSend || isSwap || isBridge) && customGasPrice) ||
        isSpeedUp ||
        isCancel ||
        lastTimeGas?.lastTimeSelect === 'gasPrice'
      ) {
        gas = gasList.find(item => item.level === 'custom')!;
      } else if (
        lastTimeGas?.lastTimeSelect &&
        lastTimeGas?.lastTimeSelect === 'gasLevel'
      ) {
        const target = gasList.find(
          item => item.level === lastTimeGas?.gasLevel,
        )!;
        if (target) {
          gas = target;
        } else {
          gas = gasList.find(item => item.level === 'normal')!;
        }
      } else {
        // no cache, use the fast level in gasMarket
        gas = gasList.find(item => item.level === 'normal')!;
      }

      const fee = calcMaxPriorityFee(
        gasList,
        gas,
        chainId,
        isCancel || isSpeedUp,
      );
      setMaxPriorityFee(fee);

      setSelectedGas(gas);
      setSupport1559(is1559);
      setTx(prev =>
        applySelectedGasToTx({
          tx: prev,
          gasPrice: intToHex(gas.price),
          support1559: is1559,
          enable7702: is7702Tx(prev as any),
          isTempoTransaction: shouldUseTempoTransaction({
            tx: prev as unknown as Record<string, unknown>,
            chainServerId: chain.serverId,
            accountType: currentAccount.type,
          }),
        }),
      );
      setInited(true);
    } catch (e: any) {
      console.error(e);
      toast.show(e.message || JSON.stringify(e));
    }
  };

  const handleIsGnosisAccountChange = useMemoizedFn(async () => {
    if (!isViewGnosisSafe) {
      await apisSafe.clearGnosisTransaction();
    }
    // if (SELF_HOST_SAFE_NETWORKS.includes(chainId.toString())) {
    //   const hasConfirmed = preferenceService.hasConfirmSafeSelfHost(
    //     chainId.toString(),
    //   );
    //   const sigs = await apisSafe.getGnosisTransactionSignatures();
    //   const isNewTx = sigs.length <= 0;
    //   if (isNewTx && !hasConfirmed) {
    //     setIsShowSafeSelfHostModal(true);
    //   }
    // }
  });

  useEffect(() => {
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isTempoChain(chain.serverId) || !currentAccount?.address) {
      setTempoGasTokenList([]);
      setTempoGasTokenLoading(false);
      return;
    }

    let mounted = true;
    const cachedTokenItems = getCachedTokenItems();
    const maxGasCostRawAmountIn18 = calcTempoMaxGasCostRawAmountIn18(txs);
    const cachedOptions = listTempoFeeTokenOptionsFromCache({
      tokenList: cachedTokenItems,
      chainServerId: chain.serverId,
      maxGasCostRawAmount: gasExplainResponse.maxGasCostRawAmount,
      maxGasCostRawAmountDecimals: gasToken?.decimals || 18,
      maxGasCostRawAmountIn18,
    });

    if (cachedOptions.length) {
      setTempoGasTokenList(cachedOptions);
    }

    setTempoGasTokenLoading(true);
    loadTempoFeeTokenOptionsState({
      account: currentAccount,
      userAddress: currentAccount.address,
      chainServerId: chain.serverId,
      tokenList: cachedTokenItems,
      txFeeToken: tx.feeToken as string | undefined,
      currentFeeTokenId: tempoCurrentFeeTokenId,
      hasUserFeeTokenPreference: tempoCurrentFeeTokenId
        ? tempoHasUserFeeTokenPreferenceRef.current
        : undefined,
      maxGasCostRawAmount: gasExplainResponse.maxGasCostRawAmount,
      maxGasCostRawAmountDecimals: gasToken?.decimals || 18,
      maxGasCostRawAmountIn18,
    })
      .then(
        ({
          options,
          currentFeeTokenId,
          hasUserFeeTokenPreference,
          preferredTokenId,
          selectedOption,
        }) => {
          const manualTokenId = manuallySelectedTempoFeeToken.current;
          if (
            !mounted ||
            (manualTokenId &&
              (typeof tx.feeToken !== 'string' ||
                !isSameAddress(tx.feeToken, manualTokenId)))
          ) {
            return;
          }
          tempoHasUserFeeTokenPreferenceRef.current = hasUserFeeTokenPreference;
          setTempoCurrentFeeTokenId(currentFeeTokenId);
          setTempoGasTokenList(options);
          const retainedTokenId =
            manualTokenId || (keepGasSelection && gasToken?.tokenId);
          if (retainedTokenId) {
            // A fee refresh can make the selected token unaffordable. Keep it
            // selected and let the balance check show the shortfall.
            const manualToken = findTempoFeeTokenOption(
              options,
              retainedTokenId,
            );
            if (manualToken) {
              syncTempoGasTokenState(manualToken);
            }
            return;
          }
          setTempoPreferredFeeTokenId(preferredTokenId);
          if (
            selectedOption &&
            !isSameAddress(gasToken?.tokenId || '', selectedOption.id)
          ) {
            syncTempoGasTokenState(selectedOption);
          }
          if (
            selectedOption &&
            typeof tx.feeToken === 'string' &&
            !isSameAddress(tx.feeToken, selectedOption.id)
          ) {
            setTempoPreferredFeeTokenId(selectedOption.id);
            setTx(prev => ({
              ...prev,
              feeToken: selectedOption.id,
            }));
          }
        },
      )
      .catch(() => {})
      .finally(() => {
        if (mounted) {
          setTempoGasTokenLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [
    chain.serverId,
    currentAccount,
    currentAccount?.address,
    gasExplainResponse.maxGasCostRawAmount,
    gasToken?.decimals,
    gasToken?.tokenId,
    getCachedTokenItems,
    syncTempoGasTokenState,
    tempoCurrentFeeTokenId,
    tx,
    txs,
    keepGasSelection,
  ]);

  // useEffect(() => {
  //   if (isReady) {
  //     if (scrollRef.current && scrollRef.current.scrollTop > 0) {
  //       scrollRef.current && (scrollRef.current.scrollTop = 0);
  //     }
  //   }
  // }, [isReady]);

  useEffect(() => {
    if (
      isReady &&
      !gasExplainResponse.isExplainingGas &&
      !isGnosisAccount &&
      !isCoboArugsAccount
    ) {
      if (isSupportedAddr && noCustomRPC) {
        checkGasLessStatus().finally(() => {
          setIsFirstGasLessLoading(false);
        });
      } else {
        setGasLessLoading(false);
        setIsFirstGasLessLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady,
    nativeTokenBalance,
    gasLimit,
    tx,
    realNonce,
    txDetail,
    isSupportedAddr,
    noCustomRPC,
    gasExplainResponse,
    isGnosisAccount,
    isCoboArugsAccount,
  ]);

  useEffect(() => {
    if (isGnosisAccount) {
      handleIsGnosisAccountChange();
    }
  }, [handleIsGnosisAccountChange, isGnosisAccount]);

  useEffect(() => {
    if (!inited) {
      return;
    }
    explain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inited, updateId]);

  const handleTopUpWaitResult = useMemoizedFn(
    async (result: GasAccountTopUpResult) => {
      const nextNonce = await getBumpedNonceAfterTopUp({
        currentNonce: realNonce || tx.nonce,
        tx,
        originalAccount: currentAccount,
        originalChainServerId: chain.serverId,
        topUpResult: result,
      });

      if (nextNonce && nextNonce !== (realNonce || tx.nonce)) {
        setRealNonce(nextNonce);
      }

      await gasAccountCostFn();
      handleManualChangeGasMethod('gasAccount');
    },
  );

  useEffect(
    () => () => {
      explainSequence.current += 1;
    },
    [],
  );

  useEffect(() => () => preExecRetry.cancel(), [preExecRetry]);

  useGasAccountSnapshotActivation();

  // TODO
  // useEffect(() => {
  //   if (scrollRef.current && scrollInfo && scrollRefSize) {
  //     const avaliableHeight =
  //       scrollRef.current.scrollHeight - scrollRefSize.height;
  //     if (avaliableHeight <= 0) {
  //       setFooterShowShadow(false);
  //     } else {
  //       setFooterShowShadow(avaliableHeight - 20 > scrollInfo.y);
  //     }
  //   }
  // }, [scrollInfo, scrollRefSize]);

  const { colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors2024), [colors2024]);
  const { setRPCEnable } = useCustomRPC();

  // is eip7702
  if (show7702warning) {
    return <EIP7702Warning />;
  }

  console.log('SignMainnetHeaderContent signTx render', {
    gasMethod: effectiveGasMethod,
    isGasLess: effectiveGasMethod === 'native' ? useGasLess : false,
    isGasAccount: effectiveGasAccountCanPay,
  });

  return (
    <SecurityEngineScopeProvider scope={displaySecurityScopes[0]}>
      <View style={styles.wrapper}>
        <View style={styles.refreshProgress} pointerEvents="none">
          <RefreshProgressLine visible={isRefreshing} />
        </View>
        <BottomSheetScrollView style={styles.approvalTx}>
          {txDetail && (
            <View
              style={StyleSheet.flatten({
                rowGap: 12,
              })}>
              {security.error ? (
                <SecurityEngineError onRetry={security.retry} />
              ) : (
                <TxTypeComponent
                  account={currentAccount}
                  isReady={isReady && security.ready}
                  actionData={actionData}
                  actionRequireData={actionRequireData}
                  chain={chain}
                  txDetail={txDetail}
                  raw={
                    {
                      ...tx,
                      nonce: realNonce || tx.nonce,
                      gas: gasLimit!,
                    } as any
                  }
                  onChange={isViewGnosisSafe ? undefined : handleTxChange}
                  isSpeedUp={isSpeedUp}
                  engineResults={displayEngineResults}
                  origin={origin}
                  originLogo={site?.icon}
                  multiAction={
                    isMultiActions
                      ? {
                          actionList: multiActionList,
                          requireDataList: multiActionRequireDataList,
                          engineResultList: multiActionEngineResultList,
                          securityScopes: displaySecurityScopes,
                        }
                      : undefined
                  }
                />
              )}

              {isGnosisAccount && (
                <SafeNonceSelector
                  account={currentAccount}
                  disabled={isViewGnosisSafe}
                  isReady={isReady}
                  chainId={chainId}
                  value={realNonce}
                  safeInfo={safeInfo}
                  onChange={v => {
                    setRealNonce(v);
                    setNonceChanged(true);
                  }}
                />
              )}

              {!isGnosisAccount &&
              !isCoboArugsAccount &&
              swapPreferMEVGuarded &&
              (isReady || hasPreparedContent) ? (
                <BroadcastMode
                  account={currentAccount}
                  chain={chain.enum}
                  value={pushInfo}
                  isCancel={isCancel}
                  isSpeedUp={isSpeedUp}
                  isGasTopUp={isGasTopUp}
                  onChange={value => {
                    setPushInfo(value);
                  }}
                />
              ) : null}

              {!isGnosisAccount &&
              !isCoboArugsAccount &&
              txDetail &&
              (isReady || hasPreparedContent) ? (
                <SignAdvancedSettings
                  minimumGasLimit={gasLimitFloor(tx, recommendGasLimit)}
                  disabled={isGnosisAccount || isCoboArugsAccount}
                  isReady={isReady}
                  gasLimit={gasLimit}
                  recommendGasLimit={recommendGasLimit}
                  recommendNonce={recommendNonce}
                  onChange={handleAdvancedSettingsChange}
                  nonce={realNonce || tx.nonce}
                  disableNonce={isSpeedUp || isCancel}
                  manuallyChangeGasLimit={manualGasLimit !== undefined}
                />
              ) : null}
            </View>
          )}

          {isGnosisAccount && safeInfo ? (
            <GnosisDrawer
              visible={drawerVisible}
              safeInfo={safeInfo}
              onCancel={handleDrawerCancel}
              onConfirm={handleGnosisConfirm}
            />
          ) : null}

          {isGnosisAccount && safeInfo && currentGnosisAdmin && (
            <GnosisAdminFooterBarPopup
              visible={gnosisFooterBarVisible}
              origin={params.session.origin}
              originLogo={site?.icon}
              chain={chain}
              gnosisAccount={currentGnosisAdmin}
              account={currentGnosisAdmin}
              onCancel={handleCancel}
              securityLevel={displaySecurityLevel}
              hasUnProcessSecurityResult={displayHasUnProcessSecurityResult}
              securityBlocked={!isReady || securityBlocked}
              onSubmit={runHandleGnosisSign}
              enableTooltip={
                currentGnosisAdmin?.type === KEYRING_TYPE.WatchAddressKeyring
              }
              tooltipContent={
                currentGnosisAdmin?.type ===
                KEYRING_TYPE.WatchAddressKeyring ? (
                  <Text>{t('page.signTx.canOnlyUseImportedAddress')}</Text>
                ) : null
              }
              disabledProcess={
                currentGnosisAdmin?.type === KEYRING_TYPE.WatchAddressKeyring
              }
              // isSubmitting={isSubmittingGnosis}
              isTestnet={chain?.isTestnet}
              onIgnoreAllRules={handleIgnoreAllRules}
            />
          )}
          <RuleDrawer
            selectRule={currentTx.ruleDrawer.selectRule}
            visible={currentTx.ruleDrawer.visible}
            onIgnore={handleIgnoreRule}
            onUndo={handleUndoIgnore}
            onRuleEnableStatusChange={handleRuleEnableStatusChange}
            onClose={handleRuleDrawerClose}
          />
          <View style={styles.placeholder} />
        </BottomSheetScrollView>
        {txDetail && (
          <FooterBar
            isSwap={isSwap}
            Header={
              isGnosisAccount ? null : (
                <View style={{ paddingBottom: 12 }}>
                  <SignMainnetGasSelectorHeader
                    tx={tx}
                    gasAccountCost={gasAccountCost}
                    noCustomRPC={noCustomRPC}
                    gasMethod={effectiveGasMethod}
                    onChangeGasMethod={handleManualChangeGasMethod}
                    onAutoChangeGasMethod={handleAutoChangeGasMethod}
                    disableAutoGasLevelSwitch={
                      !!manualGasMethod || keepGasSelection
                    }
                    pushType={pushInfo.type}
                    disabled={isGnosisAccount || isCoboArugsAccount}
                    isReady={isReady}
                    gasLimit={gasLimit}
                    noUpdate={isCancel || isSpeedUp}
                    gasList={gasList}
                    selectedGas={selectedGas}
                    version={txDetail.pre_exec_version}
                    gas={{
                      error: txDetail.gas.error,
                      success: txDetail.gas.success,
                      gasCostUsd: gasExplainResponse.gasCostUsd,
                      gasCostAmount: gasExplainResponse.gasCostAmount,
                    }}
                    gasCalcMethod={gasCalcMethod}
                    recommendGasLimit={recommendGasLimit}
                    recommendNonce={recommendNonce}
                    chainId={chainId}
                    onChange={handleGasChange}
                    nonce={realNonce || tx.nonce}
                    disableNonce={isSpeedUp || isCancel}
                    isSpeedUp={isSpeedUp}
                    isCancel={isCancel}
                    is1559={support1559}
                    isHardware={isHardware}
                    manuallyChangeGasLimit={manualGasLimit !== undefined}
                    errors={checkErrors}
                    engineResults={displayEngineResults}
                    nativeTokenBalance={nativeTokenBalance}
                    nativeTokenInsufficient={isGasNotEnough}
                    gasToken={gasToken}
                    showTempoGasTokenSelector={showTempoGasTokenSelector}
                    tempoGasTokenList={tempoGasTokenList}
                    tempoPreferredFeeTokenId={tempoPreferredFeeTokenId}
                    onSelectTempoGasToken={handleSelectTempoGasToken}
                    tempoGasTokenLoading={tempoGasTokenLoading}
                    gasPriceMedian={gasPriceMedian}
                    account={currentAccount}
                    freeGasAvailable={canUseGasLess}
                    directSubmit
                    checkGasLevelIsNotEnough={checkGasLevelIsNotEnough}
                  />
                </View>
              )
            }
            noCustomRPC={noCustomRPC}
            gasMethod={effectiveGasMethod}
            gasAccountCost={gasAccountCost}
            isFirstGasCostLoading={isFirstGasCostLoading}
            isFirstGasLessLoading={isFirstGasLessLoading}
            gasAccountCanPay={effectiveGasAccountCanPay}
            canGotoUseGasAccount={canGotoUseGasAccount}
            canDepositUseGasAccount={canDepositUseGasAccount}
            disableGasAccountDeposit={isGasAccountTopUpFlow}
            rejectApproval={rejectApproval}
            onDeposit={() => {
              toast.success(t('page.gasAccount.depositSuccess'), {
                position: toast.positions.CENTER,
              });
            }}
            onWaitDepositResult={handleTopUpWaitResult}
            gasAccountAddress={gasAccountAddress}
            isWalletConnect={
              currentAccountType === KEYRING_TYPE.WalletConnectKeyring
            }
            onChangeGasAccount={() => {
              handleManualChangeGasMethod('gasAccount');
            }}
            isWatchAddr={
              currentAccountType === KEYRING_TYPE.WatchAddressKeyring
            }
            gasLessConfig={gasLessConfig}
            gasLessFailedReason={gasLessFailedReason}
            canUseGasLess={canUseGasLess}
            showGasLess={
              !gasLessLoading && isReady && (isGasNotEnough || !!gasLessConfig)
            }
            useGasLess={
              (isGasNotEnough || !!gasLessConfig) && canUseGasLess && useGasLess
            }
            isGasNotEnough={isGasNotEnough}
            enableGasLess={() => setUseGasLess(true)}
            hasShadow={footerShowShadow}
            origin={origin}
            originLogo={site?.icon}
            hasUnProcessSecurityResult={displayHasUnProcessSecurityResult}
            securityLevel={displaySecurityLevel}
            securityBlocked={!isReady || securityBlocked}
            gnosisAccount={isGnosis ? params.account : undefined}
            account={currentAccount}
            chain={chain}
            isTestnet={chain.isTestnet}
            onCancel={handleCancel}
            onSubmit={() => handleAllow()}
            onIgnoreAllRules={handleIgnoreAllRules}
            enableTooltip={
              currentAccountType === KEYRING_TYPE.WatchAddressKeyring
                ? true
                : // 3001 use gasless tip
                checkErrors && checkErrors?.[0]?.code === 3001
                ? false
                : !canProcess ||
                  !!checkErrors.find(item => item.level === 'forbidden')
            }
            tooltipContent={
              currentAccountType === KEYRING_TYPE.WatchAddressKeyring
                ? t('page.signTx.canOnlyUseImportedAddress')
                : checkErrors && checkErrors?.[0]?.code === 3001
                ? undefined
                : checkErrors.find(item => item.level === 'forbidden')
                ? checkErrors.find(item => item.level === 'forbidden')!.msg
                : cantProcessReason
            }
            disabledProcess={
              !isReady ||
              (selectedGas ? selectedGas.price < 0 : true) ||
              !canProcess ||
              !!checkErrors.find(item => item.level === 'forbidden') ||
              securityBlocked
            }
          />
        )}
      </View>
      <CustomRPCErrorModal
        visible={isShowCustomRPCErrorModal}
        onCancel={() => {
          setIsShowCustomRPCErrorModal(false);
          rejectApproval();
        }}
        onConfirm={() => {
          setRPCEnable({ chain: chain.enum, enable: false });
          setIsShowCustomRPCErrorModal(false);
          init();
        }}
      />
      <BlockedAddressDialog
        visible={isShowBlockedTransactionDialog}
        onConfirm={() => {
          setIsShowBlockedTransactionDialog(false);
          rejectApproval();
        }}
      />
    </SecurityEngineScopeProvider>
  );
};

export const SignTx = (props: SignTxProps) => {
  const { params } = props;
  const chainId = params?.data?.[0]?.chainId;
  const chain = useFindChain({
    id: chainId,
  });

  return chain?.isTestnet ? (
    <SignTestnetTx {...props} />
  ) : (
    <SignMainnetTx {...props} />
  );
};
