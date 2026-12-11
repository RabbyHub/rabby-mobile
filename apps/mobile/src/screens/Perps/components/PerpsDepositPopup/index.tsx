/* eslint-disable react-native/no-inline-styles */
import { RcIconSwapBottomArrow } from '@/assets/icons/swap';
import { AssetAvatar } from '@/components';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { RcIconInfoFill1CC, RcIconInfoFillCC } from '@/assets/icons/common';
import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_ITEM,
  ARB_USDC_TOKEN_SERVER_CHAIN,
  PERPS_SEND_ARB_USDC_ADDRESS,
  HYPE_USDC_TOKEN_ID,
  HYPE_USDC_TOKEN_ITEM,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
  HYPE_CORE_DEPOSIT_WALLET,
  HYPE_CORE_DEPOSIT_PERPS_DEX,
} from '@/constant/perps';
import useAsync from 'react-use/lib/useAsync';
import { Skeleton } from '@rneui/themed';
import { openapi } from '@/core/request';
import { validatePerpsDepositBridgeQuote } from '@/core/depositBridgeValidation';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import { formatPerpsUsdValue, formatUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { getTokenSymbol, tokenItemToITokenItem } from '@/utils/token';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useLatest, useMemoizedFn, useRequest, useUnmountedRef } from 'ahooks';
import BigNumber from 'bignumber.js';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  Platform,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type TextInputProps,
} from 'react-native';
import { useUsdInput } from '@/hooks/useUsdInput';
import { watchDepositNativeMaxFee } from '@/hooks/depositNativeMax';
import AuthButton from '@/components2024/AuthButton';
import { zCreate, zMutative } from '@/core/utils/reexports';
import {
  isAccountSupportDirectSign,
  isAccountSupportMiniApproval,
} from '@/utils/account';
import { CHAINS_ENUM } from '@/types/chain';
import type {
  GasLevel,
  PerpBridgeQuote,
  Tx,
} from '@rabby-wallet/rabby-api/dist/types';
import { findChain, findChainByServerID } from '@/utils/chain';
import { abiCoder } from '@/core/apis/sendRequest';
import { getERC20Allowance } from '@/core/apis/provider';
import { approveToken } from '@/core/apis/approvals';
import { Linear } from '@/screens/Transaction/components/SkeletonCard';
import { Tip } from '@/components/Tip';
import { ETH_USDT_CONTRACT } from '@/constant/swap';
import { apisPerps } from '@/core/apis';
import { IS_ANDROID } from '@/core/native/utils';
import { tokenAmountBn } from '@/screens/Swap/utils';
import { useTwoStepSwap } from '@/screens/Swap/hooks/twoStepSwap';
import { AccountSummary } from '@/hooks/perps/usePerpsStore';
import type { PerpBridgeHistory } from '@/hooks/perps/funding/types';

import type { PerpsDepositTokenRow } from './PerpsSelectTokenPopup';
import {
  getPerpsDepositTokenFromRow,
  PerpsSelectTokenPopup,
} from './PerpsSelectTokenPopup';
import { DepositGasRow } from '@/components2024/MiniSignV2/components/DepositGasRow';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import { usePerpsDeposit } from '../../hooks/usePerpsDeposit';
import { toast } from '@/components2024/Toast';
import { PerpsDepositTokenModal } from './PerpsDepositTokenModal';
import type { ITokenItem, TokenEntityId } from '@/store/tokens';
import useTokenList, {
  buildTokenEntityId,
  EMPTY_TOKEN_ENTITY_IDS,
  tokenEntityResourceStore,
  useTokenIndexStore,
} from '@/store/tokens';
import { Text } from '@/components/Typography';
import { toChecksumAddress } from '@ethereumjs/util';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { useShallow } from 'zustand/shallow';
import { PerpsProInputAccessory } from '@/screens/PerpsPro/components/common/PerpsProInputAccessory';
import { usePerpsProKeyboardInput } from '@/screens/PerpsPro/components/common/usePerpsProKeyboardInput';

export type { PerpBridgeHistory } from '@/hooks/perps/funding/types';

const EMPTY_TXS: Tx[] = [];
type DepositBuild = {
  txs: Tx[];
  quote?: PerpBridgeQuote;
  history?: PerpBridgeHistory;
};

const EMPTY_PERPS_DEPOSIT_TOKEN_ROWS: PerpsDepositTokenRow[] = [];

const isPerpsDepositTokenRowSame = (
  previousRow: PerpsDepositTokenRow | undefined,
  nextRow: PerpsDepositTokenRow,
) => previousRow?.tokenId === nextRow.tokenId;

const buildStablePerpsDepositTokenRows = (
  rows: PerpsDepositTokenRow[],
  previousRows?: PerpsDepositTokenRow[],
) => {
  if (!rows.length) {
    return previousRows?.length
      ? EMPTY_PERPS_DEPOSIT_TOKEN_ROWS
      : previousRows || EMPTY_PERPS_DEPOSIT_TOKEN_ROWS;
  }

  const canReusePrevious = previousRows?.length === rows.length;
  let nextRows: PerpsDepositTokenRow[] | undefined = canReusePrevious
    ? undefined
    : [];

  rows.forEach((row, index) => {
    if (canReusePrevious && !nextRows) {
      if (isPerpsDepositTokenRowSame(previousRows![index], row)) {
        return;
      }
      nextRows = previousRows!.slice(0, index);
    }
    nextRows!.push(row);
  });

  return nextRows || previousRows!;
};

const getPerpsDepositTokenUsdValue = (token: ITokenItem) =>
  token.amount * token.price;

const isPerpsDirectDepositToken = (item: ITokenItem) =>
  (item.chain === ARB_USDC_TOKEN_SERVER_CHAIN &&
    isSameAddress(item.id, ARB_USDC_TOKEN_ID)) ||
  (item.chain === HYPE_USDC_TOKEN_SERVER_CHAIN &&
    isSameAddress(item.id, HYPE_USDC_TOKEN_ID));

const buildPerpsDepositTokenRows = (
  tokenIds: TokenEntityId[],
  directUsdcTokens?: {
    arbUsdc: ITokenItem;
    hypeUsdc: ITokenItem;
  } | null,
  previousRows?: PerpsDepositTokenRow[],
) => {
  const directArbUsdc =
    directUsdcTokens?.arbUsdc || (ARB_USDC_TOKEN_ITEM as ITokenItem);
  const directHypeUsdc =
    directUsdcTokens?.hypeUsdc || (HYPE_USDC_TOKEN_ITEM as ITokenItem);
  tokenEntityResourceStore.upsertTokens([directArbUsdc, directHypeUsdc]);

  const filtered = tokenIds
    .map(tokenId => tokenEntityResourceStore.getValue(tokenId))
    .filter((token): token is ITokenItem => !!token?.is_core)
    .filter(token => getPerpsDepositTokenUsdValue(token) > 0);

  const hasArbUsdc = filtered.some(
    item =>
      item.chain === ARB_USDC_TOKEN_SERVER_CHAIN &&
      isSameAddress(item.id, ARB_USDC_TOKEN_ID),
  );
  const hasHypeUsdc = filtered.some(
    item =>
      item.chain === HYPE_USDC_TOKEN_SERVER_CHAIN &&
      isSameAddress(item.id, HYPE_USDC_TOKEN_ID),
  );

  if (!hasArbUsdc) {
    filtered.push(directArbUsdc);
  }
  if (!hasHypeUsdc) {
    filtered.push(directHypeUsdc);
  }

  const rows = filtered
    .sort(
      (a, b) =>
        getPerpsDepositTokenUsdValue(b) - getPerpsDepositTokenUsdValue(a),
    )
    .map(token => ({ tokenId: buildTokenEntityId(token) }));

  return buildStablePerpsDepositTokenRows(rows, previousRows);
};

type PerpsDepositTokenIndexState = {
  depositTokenRowsByAddress: Record<string, PerpsDepositTokenRow[]>;
  syncDepositTokenRows(params: {
    address: string;
    tokenIds: TokenEntityId[];
    directUsdcTokens?: {
      arbUsdc: ITokenItem;
      hypeUsdc: ITokenItem;
    } | null;
  }): void;
};

const usePerpsDepositTokenIndexStore = zCreate(
  zMutative<PerpsDepositTokenIndexState>((set, get) => ({
    depositTokenRowsByAddress: {},
    syncDepositTokenRows({ address, tokenIds, directUsdcTokens }) {
      const normalizedAddress = address.toLowerCase();
      const previousRows = get().depositTokenRowsByAddress[normalizedAddress];
      const nextRows = buildPerpsDepositTokenRows(
        tokenIds,
        directUsdcTokens,
        previousRows,
      );

      if (previousRows === nextRows) {
        return;
      }

      set(draft => {
        draft.depositTokenRowsByAddress[normalizedAddress] = nextRows;
      });
    },
  })),
);

const DEPOSIT_BRIDGE_NAME_MAP: Record<string, string> = {
  relay: 'Relay',
  across: 'Across',
};

const formatDepositBridgeName = (quote?: PerpBridgeQuote | null) => {
  const bridgeId = quote?.bridge_id?.trim().toLowerCase();
  if (bridgeId && DEPOSIT_BRIDGE_NAME_MAP[bridgeId]) {
    return DEPOSIT_BRIDGE_NAME_MAP[bridgeId];
  }
  const rawName = quote?.bridge?.name || quote?.bridge_id || '';
  if (!rawName) {
    return '';
  }
  return rawName.charAt(0).toUpperCase() + rawName.slice(1);
};

export const PerpsDepositPopup: React.FC<{
  account?: Account | null;
  visible?: boolean;
  inputTextStyle?: StyleProp<TextStyle>;
  inputColorProps?: Pick<TextInputProps, 'cursorColor' | 'selectionColor'>;
  tooltipTextStyle?: StyleProp<TextStyle>;
  onClose(): void;
}> = ({
  visible,
  onClose,
  account,
  inputTextStyle,
  inputColorProps,
  tooltipTextStyle,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const inputRef = useRef<React.ElementRef<typeof BottomSheetTextInput>>(null);
  const keyboard = usePerpsProKeyboardInput(inputRef, { enabled: !!visible });

  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle: getStyle,
  });
  // const [amount, setAmount] = React.useState<string>('');
  const {
    value: usdValue,
    onChangeText: setUsdValue,
    displayedValue: displayedAmount,
  } = useUsdInput();

  const [isShowTokenPopup, setIsShowTokenPopup] = useState(false);
  const [isShowModal, setIsShowModal] = useState(false);
  const [selectedToken, setSelectedToken] = useState<ITokenItem | null>(null);
  const [nativeMax, setNativeMax] = useState<{
    token: ITokenItem;
    value: string;
  }>();
  const [resolvingMaxSeq, setResolvingMaxSeq] = useState<number | null>(null);
  const maxRequestSeqRef = useRef(0);
  const tokenSelectSeqRef = useRef(0);
  const gasMarketReqRef = useRef<{
    chainId: string;
    promise: Promise<GasLevel[]>;
  } | null>(null);
  const fetchChainGasMarket = useMemoizedFn((chainId: string) => {
    if (gasMarketReqRef.current?.chainId === chainId) {
      return gasMarketReqRef.current.promise;
    }
    const promise = openapi.gasMarketV2({ chainId }).catch(error => {
      if (gasMarketReqRef.current?.promise === promise) {
        gasMarketReqRef.current = null;
      }
      throw error;
    });
    gasMarketReqRef.current = { chainId, promise };
    return promise;
  });
  const changeInputAmount = useCallback(
    (value: string) => {
      maxRequestSeqRef.current += 1;
      setResolvingMaxSeq(null);
      setNativeMax(undefined);
      setUsdValue(value);
    },
    [setUsdValue],
  );
  const [built, setBuilt] = useState<(DepositBuild & { key: string }) | null>(
    null,
  );
  const { t } = useTranslation();

  const [tipVisible, setTipVisible] = useState(false);
  const hideTip = useCallback(() => setTipVisible(false), []);

  useEffect(() => {
    const sub = Keyboard.addListener(
      IS_ANDROID ? 'keyboardDidHide' : 'keyboardWillHide',
      hideTip,
    );
    return () => sub.remove();
  }, [hideTip]);

  const { data: directUsdcTokens } = useRequest(
    async () => {
      if (!account?.address) {
        return null;
      }
      const [arbRes, hypeRes] = await Promise.all([
        openapi.getToken(
          account.address,
          ARB_USDC_TOKEN_SERVER_CHAIN,
          ARB_USDC_TOKEN_ID,
        ),
        openapi.getToken(
          account.address,
          HYPE_USDC_TOKEN_SERVER_CHAIN,
          HYPE_USDC_TOKEN_ID,
        ),
      ]);
      return {
        arbUsdc: tokenItemToITokenItem(arbRes, ''),
        hypeUsdc: tokenItemToITokenItem(hypeRes, ''),
      };
    },
    { refreshDeps: [visible, account?.address], ready: !!visible },
  );

  useEffect(() => {
    if (!account?.address) {
      return;
    }
    useTokenIndexStore
      .getState()
      .syncFromTokenListMap(useTokenList.getState().tokenListMap, [
        account.address,
      ]);
  }, [account?.address]);

  const tokenIds = useTokenIndexStore(
    useShallow(state => {
      if (!account?.address) {
        return EMPTY_TOKEN_ENTITY_IDS;
      }
      return (
        state.addressTokenIds[account.address.toLowerCase()] ||
        EMPTY_TOKEN_ENTITY_IDS
      );
    }),
  );
  const tokenVersions = tokenEntityResourceStore.useStore(
    useShallow(state =>
      tokenIds.map(tokenId => state.metaMap[tokenId]?.version || 0),
    ),
  );

  useEffect(() => {
    if (!account?.address) {
      return;
    }
    usePerpsDepositTokenIndexStore.getState().syncDepositTokenRows({
      address: account.address,
      tokenIds,
      directUsdcTokens,
    });
  }, [account?.address, directUsdcTokens, tokenIds, tokenVersions]);

  const depositTokenRows = usePerpsDepositTokenIndexStore(
    useShallow(state => {
      if (!account?.address) {
        return EMPTY_PERPS_DEPOSIT_TOKEN_ROWS;
      }
      return (
        state.depositTokenRowsByAddress[account.address.toLowerCase()] ||
        EMPTY_PERPS_DEPOSIT_TOKEN_ROWS
      );
    }),
  );

  // Trigger token list loading and auto-select first token
  useEffect(() => {
    if (visible && account?.address) {
      useTokenList.getState().getTokenList(account.address, true);
    }
  }, [visible, account?.address]);

  // Reset selected token when account changes or popup closes
  const prevAddressRef = useRef(account?.address);
  useEffect(() => {
    if (prevAddressRef.current !== account?.address) {
      prevAddressRef.current = account?.address;
      tokenSelectSeqRef.current += 1;
      maxRequestSeqRef.current += 1;
      gasMarketReqRef.current = null;
      setResolvingMaxSeq(null);
      setIsShowModal(false);
      setSelectedToken(null);
    }
  }, [account?.address]);

  // Wait for real token list to load before auto-selecting
  const isTokenListReady = useMemo(
    () => tokenIds.length > 0,
    [tokenIds.length],
  );

  useEffect(() => {
    if (
      visible &&
      isTokenListReady &&
      depositTokenRows.length > 0 &&
      !selectedToken
    ) {
      setSelectedToken(
        getPerpsDepositTokenFromRow(depositTokenRows[0]) ?? null,
      );
    }
    if (!visible && selectedToken) {
      setSelectedToken(null);
    }
  }, [
    visible,
    isTokenListReady,
    selectedToken,
    depositTokenRows,
    setSelectedToken,
  ]);

  const { data: fetchedToken } = useRequest(
    async () => {
      if (!account || !selectedToken) {
        return null;
      }
      const res = await openapi.getToken(
        account.address,
        selectedToken?.chain,
        selectedToken?.id,
      );
      return { owner: account.address, token: tokenItemToITokenItem(res, '') };
    },
    {
      refreshDeps: [account?.address, selectedToken],
    },
  );

  const tokenInfo = useMemo(() => {
    if (
      fetchedToken &&
      selectedToken &&
      isSameAddress(fetchedToken.owner, account?.address || '') &&
      fetchedToken.token.chain === selectedToken.chain &&
      isSameAddress(fetchedToken.token.id, selectedToken.id)
    ) {
      return fetchedToken.token;
    }
    return selectedToken || ARB_USDC_TOKEN_ITEM;
  }, [fetchedToken, account?.address, selectedToken]);

  useEffect(() => {
    changeInputAmount('');
  }, [selectedToken, changeInputAmount]);

  const { value: gasMarket } = useAsync(async () => {
    const chainId = tokenInfo?.chain;
    if (!visible || !chainId) {
      return null;
    }

    const list = await fetchChainGasMarket(chainId);
    return { chainId, list };
  }, [visible, tokenInfo?.chain, fetchChainGasMarket]);

  const gasList = useMemo(
    () =>
      gasMarket && gasMarket.chainId === tokenInfo?.chain
        ? gasMarket.list
        : undefined,
    [gasMarket, tokenInfo?.chain],
  );

  const chainInfo = useMemo(() => {
    return (
      findChainByServerID(tokenInfo?.chain || ARB_USDC_TOKEN_SERVER_CHAIN) ||
      null
    );
  }, [tokenInfo?.chain]);

  const tokenIsNativeToken = useMemo(() => {
    if (tokenInfo && tokenInfo.chain) {
      return isSameAddress(tokenInfo.id, chainInfo?.nativeTokenAddress || '');
    }
    return false;
  }, [tokenInfo, chainInfo?.nativeTokenAddress]);

  const nativeTokenDecimals = useMemo(
    () => chainInfo?.nativeTokenDecimals || 18,
    [chainInfo?.nativeTokenDecimals],
  );

  const gasLimit = useMemo(
    () => (chainInfo?.enum === CHAINS_ENUM.ETH ? 1000000 : 2000000),
    [chainInfo?.enum],
  );

  const buildSendTx = useMemoizedFn((amount: number | string) => {
    const token = ARB_USDC_TOKEN_ITEM;
    const to = PERPS_SEND_ARB_USDC_ADDRESS;

    const chain = findChain({
      serverId: token.chain,
    })!;
    const sendValue = new BigNumber(amount || 0)
      .multipliedBy(10 ** token.decimals)
      .decimalPlaces(0, BigNumber.ROUND_DOWN);
    const dataInput = [
      {
        name: 'transfer',
        type: 'function',
        inputs: [
          {
            type: 'address',
            name: 'to',
          },
          {
            type: 'uint256',
            name: 'value',
          },
        ] as any[],
      } as const,
      [toChecksumAddress(to), sendValue.toFixed(0)] as any[],
    ] as const;
    const params: Record<string, any> = {
      chainId: chain.id,
      from: account!.address,
      to: token.id,
      value: '0x0',
      data: abiCoder.encodeFunctionCall(dataInput[0], dataInput[1]),
      isSend: true,
    };

    return params as Tx;
  });

  const buildHypeDepositTxs = useMemoizedFn(
    async (amount: number | string, token: ITokenItem) => {
      if (!account) {
        return [];
      }
      const chain = findChain({ serverId: HYPE_USDC_TOKEN_SERVER_CHAIN })!;
      const rawAmount = new BigNumber(amount || 0)
        .multipliedBy(10 ** token.decimals)
        .decimalPlaces(0, BigNumber.ROUND_DOWN)
        .toFixed(0);

      const targetTxs: Tx[] = [];

      const allowance = await getERC20Allowance(
        HYPE_USDC_TOKEN_SERVER_CHAIN,
        HYPE_USDC_TOKEN_ID,
        HYPE_CORE_DEPOSIT_WALLET,
        account.address,
        account,
      );

      const tokenApproved = new BigNumber(allowance).gte(
        new BigNumber(rawAmount),
      );

      if (!tokenApproved) {
        const resp = await approveToken({
          chainServerId: HYPE_USDC_TOKEN_SERVER_CHAIN,
          id: HYPE_USDC_TOKEN_ID,
          spender: HYPE_CORE_DEPOSIT_WALLET,
          amount: rawAmount,
          account: account,
          isBuild: true,
        });
        targetTxs.push(resp.params[0]);
      }

      const depositData = abiCoder.encodeFunctionCall(
        {
          name: 'deposit',
          type: 'function',
          inputs: [
            { type: 'uint256', name: 'amount' },
            { type: 'uint32', name: 'destinationDex' },
          ] as any[],
        },
        [rawAmount, String(HYPE_CORE_DEPOSIT_PERPS_DEX)] as any[],
      );

      targetTxs.push({
        chainId: chain.id,
        from: account.address,
        to: HYPE_CORE_DEPOSIT_WALLET,
        value: '0x0',
        data: depositData,
      } as Tx);

      return targetTxs;
    },
  );

  const isHypeDeposit = useMemo(() => {
    return (
      selectedToken?.id === HYPE_USDC_TOKEN_ID &&
      selectedToken?.chain === HYPE_USDC_TOKEN_SERVER_CHAIN
    );
  }, [selectedToken]);

  const isDirectDeposit = useMemo(() => {
    return (
      (selectedToken?.id === ARB_USDC_TOKEN_ID &&
        selectedToken?.chain === ARB_USDC_TOKEN_SERVER_CHAIN) ||
      isHypeDeposit
    );
  }, [selectedToken, isHypeDeposit]);

  const depositMaxUsdValue = useMemo(() => {
    return isDirectDeposit
      ? tokenAmountBn(tokenInfo).toNumber()
      : Number((tokenInfo?.amount || 0) * (tokenInfo?.price || 0));
  }, [tokenInfo, isDirectDeposit]);

  const amountValidation = React.useMemo(() => {
    const amountValue = Number(usdValue);
    if (amountValue === 0) {
      return { isValid: false, error: null };
    }

    if (Number.isNaN(+usdValue)) {
      return {
        isValid: false,
        error: 'invalid_number',
        errorMessage: t('page.perps.PerpsDepositPopup.invalidNumber'),
      };
    }

    if (amountValue < 5) {
      return {
        isValid: false,
        error: 'minimum_limit',
        errorMessage: t('page.perps.PerpsDepositPopup.minimumDepositSize'),
      };
    }

    if (amountValue > depositMaxUsdValue) {
      return {
        isValid: false,
        error: 'insufficient_balance',
        errorMessage: t('page.perps.PerpsDepositPopup.insufficientBalance'),
      };
    }
    return { isValid: true, error: null };
  }, [usdValue, t, depositMaxUsdValue]);

  const isValidAmount = useMemo(
    () => amountValidation.isValid,
    [amountValidation.isValid],
  );

  const buildTransactions = useMemoizedFn(
    async (signal: AbortSignal): Promise<DepositBuild> => {
      if (!account) {
        return { txs: [] };
      }
      const value = Number(usdValue);
      const token = tokenInfo;
      if (isHypeDeposit) {
        return { txs: await buildHypeDepositTxs(value, token) };
      }
      if (isDirectDeposit) {
        return { txs: [buildSendTx(value)] };
      }

      const targetTxs: Tx[] = [];
      const amount = value / token.price;

      const fromTokenRawAmount = new BigNumber(amount)
        .times(10 ** token.decimals)
        .toFixed(0, 1)
        .toString();
      const res = await openapi.getPerpBridgeQuote({
        user_addr: account.address,
        from_chain_id: token.chain,
        from_token_id: token.id,
        from_token_raw_amount: fromTokenRawAmount,
      });
      if (signal.aborted) {
        return { txs: [] };
      }
      validatePerpsDepositBridgeQuote(res, {
        userAddress: account.address,
        fromChainId: token.chain,
        fromTokenId: token.id,
        fromTokenRawAmount,
      });
      let tokenApproved = false;
      let allowance = '0';
      const fromChain = findChain({ serverId: token.chain });
      if (isSameAddress(token.id, fromChain?.nativeTokenAddress || '')) {
        tokenApproved = true;
      } else {
        allowance = await getERC20Allowance(
          token.chain,
          token.id,
          res.approve_contract_id,
          account.address,
          account,
        );
        tokenApproved = new BigNumber(allowance).gte(
          new BigNumber(amount).times(10 ** token.decimals),
        );
      }

      let shouldTwoStepApprove = false;
      if (
        fromChain?.enum === CHAINS_ENUM.ETH &&
        isSameAddress(token.id, ETH_USDT_CONTRACT) &&
        Number(allowance) !== 0 &&
        !tokenApproved
      ) {
        shouldTwoStepApprove = true;
      }
      if (signal.aborted) {
        return { txs: [] };
      }
      if (res.tx) {
        if (!tokenApproved) {
          if (shouldTwoStepApprove) {
            const resp = await approveToken({
              chainServerId: token.chain,
              id: token.id,
              spender: res.approve_contract_id,
              amount: 0,
              account: account,
              isBuild: true,
            });
            targetTxs.push(resp.params[0]);
          }

          const resp = await approveToken({
            chainServerId: token.chain,
            id: token.id,
            spender: res.approve_contract_id,
            amount: fromTokenRawAmount,
            account: account,
            isBuild: true,
          });
          targetTxs.push(resp.params[0]);
        }
        const bridgeTx = {
          from: res.tx.from,
          to: res.tx.to,
          value: res.tx.value,
          data: res.tx.data,
          chainId: res.tx.chainId,
        } as Tx;
        targetTxs.push(bridgeTx);
        const historyTx = { ...res.tx };
        delete (historyTx as { order_data?: unknown }).order_data;
        return {
          txs: targetTxs,
          quote: res,
          history: {
            from_chain_id: token.chain,
            from_token_id: token.id,
            from_token_amount: amount,
            to_token_amount: res.to_token_amount,
            tx: historyTx,
          },
        };
      }
      return { txs: [] };
    },
  );

  // The form invalidates the prepared batch as soon as an input changes,
  // including the debounce interval before the next quote is requested.
  const buildKey =
    visible && account && selectedToken && isValidAmount
      ? JSON.stringify([
          account.address,
          account.type,
          account.brandName,
          tokenInfo.chain,
          tokenInfo.id,
          tokenInfo.decimals,
          isDirectDeposit ? null : tokenInfo.price,
          usdValue,
        ])
      : '';
  useEffect(() => {
    setBuilt(null);
    if (!buildKey) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await buildTransactions(controller.signal);
        if (!controller.signal.aborted) {
          setBuilt({ key: buildKey, ...result });
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        console.error('[perpsDeposit] build transactions failed', error);
        setBuilt({ key: buildKey, txs: [] });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [buildKey, buildTransactions]);
  const isResolvingMax = resolvingMaxSeq !== null;
  const currentBuild = buildKey && built?.key === buildKey ? built : null;
  const txs = currentBuild?.txs ?? EMPTY_TXS;
  const quoteLoading = isResolvingMax || (!!buildKey && !currentBuild);
  const bridgeQuote = currentBuild?.quote;
  const cacheBridgeHistory = currentBuild?.history;

  const latestTokenInfo = useLatest(tokenInfo);
  const latestVisible = useLatest(visible);

  const handleMax = useMemoizedFn(async () => {
    if (!tokenInfo) {
      return;
    }
    const targetToken = tokenInfo;
    const canCheckNativeMax =
      tokenIsNativeToken && isAccountSupportMiniApproval(account?.type);
    if (tokenIsNativeToken && !canCheckNativeMax) {
      const reqSeq = ++maxRequestSeqRef.current;
      let currentChainGasList = gasList;
      if (!currentChainGasList && targetToken.chain) {
        setResolvingMaxSeq(reqSeq);
        try {
          currentChainGasList = await fetchChainGasMarket(targetToken.chain);
        } catch (error) {
          console.error(
            '[perpsDeposit] fetch gasMarketV2 for max failed',
            error,
          );
        } finally {
          setResolvingMaxSeq(prev => (prev === reqSeq ? null : prev));
        }
        if (
          maxRequestSeqRef.current !== reqSeq ||
          !latestVisible.current ||
          latestTokenInfo.current?.chain !== targetToken.chain ||
          !isSameAddress(latestTokenInfo.current?.id || '', targetToken.id)
        ) {
          return;
        }
      }
      const latestTargetToken = latestTokenInfo.current || targetToken;
      const normalPrice =
        currentChainGasList?.find(e => e.level === 'normal')?.price || 0;
      const isNormalEnough =
        normalPrice > 0 &&
        new BigNumber(latestTargetToken.raw_amount_hex_str || 0, 16).gte(
          new BigNumber(gasLimit).times(normalPrice),
        );
      if (isNormalEnough) {
        const val = tokenAmountBn(latestTargetToken).minus(
          new BigNumber(gasLimit)
            .times(normalPrice)
            .div(10 ** nativeTokenDecimals),
        );
        const valString = val
          .times(latestTargetToken.price || 0)
          .decimalPlaces(2, BigNumber.ROUND_DOWN)
          .toFixed();
        setNativeMax(undefined);
        setUsdValue(valString);
        return;
      }
    }
    maxRequestSeqRef.current += 1;
    setResolvingMaxSeq(null);
    if (isDirectDeposit) {
      // usdc can be view 1:1 in hyper account
      setNativeMax(undefined);
      setUsdValue(tokenAmountBn(tokenInfo).toString());
    } else {
      const full = tokenAmountBn(tokenInfo)
        .times(tokenInfo.price || 0)
        .decimalPlaces(2, BigNumber.ROUND_DOWN)
        .toFixed();
      setUsdValue(full);
      if (canCheckNativeMax && selectedToken) {
        setNativeMax({ token: selectedToken, value: full });
      } else {
        setNativeMax(undefined);
      }
    }
  });

  const isMissingRole = false;
  // const { value: isMissingRole } = useAsync(async () => {
  //   if (!account?.address || !visible) {
  //     return false;
  //   }
  //   if (Number(accountSummary?.accountValue)) {
  //     // has account value no need fetch api to check
  //     return false;
  //   }
  //   const sdk = apisPerps.getPerpsSDK();
  //   const { role } = await sdk.info.getUserRole(account.address);
  //   return role === 'missing' && !isDirectDeposit;
  // }, [account?.address, visible, isDirectDeposit]);

  const estReceiveUsdValue = useMemo(() => {
    const value =
      (bridgeQuote?.to_token_amount || 0) * ARB_USDC_TOKEN_ITEM.price;
    return isMissingRole ? value - 1 : value;
  }, [bridgeQuote, isMissingRole]);

  const canShowDirectSubmit = isAccountSupportDirectSign(account?.type);

  const {
    shouldTwoStep,
    currentTxs: twoStepCurrentTxs,
    next: twoStepNext,
    isApprove: twoStepIsApprove,
    approvePending: twoStepApprovePending,
  } = useTwoStepSwap({
    chain: (chainInfo?.enum || '') as CHAINS_ENUM,
    txs: txs.length > 0 ? txs : undefined,
    enable: isHypeDeposit && isAccountSupportMiniApproval(account?.type),
    type: 'approveDeposit',
  });

  const txsToSign = (shouldTwoStep ? twoStepCurrentTxs : txs) ?? EMPTY_TXS;
  const hasBatch =
    !!visible &&
    !isResolvingMax &&
    !!txsToSign.length &&
    !twoStepApprovePending;
  const { handleDeposit: submitDeposit, signer } = usePerpsDeposit({
    currentPerpsAccount: account,
    txs: txsToSign,
    active: hasBatch,
    chainServerId: visible ? tokenInfo?.chain : undefined,
    onHardwareSignFailure: onClose,
  });
  useEffect(() => {
    if (
      !nativeMax ||
      !hasBatch ||
      !signer.supported ||
      nativeMax.token !== selectedToken ||
      nativeMax.value !== usdValue
    ) {
      return;
    }
    return watchDepositNativeMaxFee(
      signer.instance,
      txsToSign,
      tokenInfo.id,
      nativeFee => {
        const available = BigNumber.max(
          0,
          tokenAmountBn(tokenInfo).minus(nativeFee),
        );
        changeInputAmount(
          available
            .times(tokenInfo.price)
            .decimalPlaces(2, BigNumber.ROUND_DOWN)
            .toFixed(),
        );
      },
    );
  }, [
    nativeMax,
    hasBatch,
    signer.supported,
    signer.instance,
    selectedToken,
    usdValue,
    txsToSign,
    tokenInfo,
    changeInputAmount,
  ]);
  const submitDisabled = !hasBatch || (signer.supported && signer.disabled);
  const latestBatch = useLatest(txsToSign);
  const unmounted = useUnmountedRef();
  const authenticatingBatch = useRef<Tx[] | undefined>(undefined);
  const submitting = useRef(false);
  const [loading, setLoading] = useState(false);
  const handleDeposit = useMemoizedFn(async () => {
    if (submitting.current || submitDisabled) {
      return;
    }
    if (canShowDirectSubmit && authenticatingBatch.current !== txsToSign) {
      return;
    }
    authenticatingBatch.current = undefined;
    submitting.current = true;
    setLoading(true);
    Keyboard.dismiss();
    try {
      const value = isDirectDeposit ? usdValue : estReceiveUsdValue.toString();
      const bridgeHistory = isDirectDeposit
        ? undefined
        : cacheBridgeHistory || undefined;

      const isApproveStep = shouldTwoStep && twoStepIsApprove;

      const hash = await submitDeposit(value, bridgeHistory, {
        history: {
          amount: isDirectDeposit
            ? usdValue
            : String(bridgeHistory?.from_token_amount ?? ''),
          asset: getTokenSymbol(tokenInfo),
          settlementAmount: value,
          sourceChainId: tokenInfo.chain,
          sourceTokenId: tokenInfo.id,
        },
        skipHistory: isApproveStep,
        isHypeDeposit: isHypeDeposit,
      });

      if (!hash || unmounted.current || latestBatch.current !== txsToSign) {
        return;
      }
      if (isApproveStep) {
        twoStepNext(hash);
      } else {
        setBuilt(null);
        onClose();
      }
    } catch (error) {
      if (
        !unmounted.current &&
        error !== MINI_SIGN_ERROR.USER_CANCELLED &&
        (error as { code?: number } | null)?.code !== 4001 &&
        latestBatch.current === txsToSign
      ) {
        toast.error(
          error instanceof Error
            ? error.message
            : typeof error === 'string'
            ? error
            : t('page.convertDust.failReason.transactionFailed'),
        );
      }
    } finally {
      submitting.current = false;
      if (!unmounted.current) {
        setLoading(false);
      }
    }
  });
  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  useEffect(() => {
    tokenSelectSeqRef.current += 1;
    gasMarketReqRef.current = null;
    if (visible) {
      changeInputAmount('');
    } else {
      maxRequestSeqRef.current += 1;
      setResolvingMaxSeq(null);
      setIsShowModal(false);
      setIsShowTokenPopup(false);
    }
  }, [changeInputAmount, visible]);

  const quoteError = useMemo(() => {
    return currentBuild && !txs.length
      ? t('page.perps.PerpsDepositPopup.fetchQuoteFailed')
      : '';
  }, [currentBuild, txs.length, t]);

  const BottomComponent = useMemo(() => {
    if (amountValidation.errorMessage) {
      return (
        <Text style={styles.errorMessage}>{amountValidation.errorMessage}</Text>
      );
    }

    if (quoteError) {
      return <Text style={styles.errorMessage}>{quoteError}</Text>;
    }

    if (!isDirectDeposit && isValidAmount) {
      if (quoteLoading) {
        return (
          <Skeleton
            LinearGradientComponent={Linear}
            animation="wave"
            width={120}
            height={18}
            style={[styles.skeleton]}
          />
        );
      }
      if (bridgeQuote?.tx) {
        return (
          <View style={{ alignSelf: 'flex-start' }}>
            <TouchableOpacity
              onPress={() => {
                Keyboard.dismiss();
                setTipVisible(true);
              }}
              style={styles.estReceiveContainer}>
              <Text style={styles.estReceiveText}>
                {t('page.perps.PerpsDepositPopup.estReceive', {
                  balance: formatUsdValue(estReceiveUsdValue),
                })}
              </Text>
              <Tip
                isVisible={tipVisible}
                onClose={hideTip}
                content={
                  <View style={{ width: 280, padding: 8 }}>
                    <Text
                      style={[
                        { fontSize: 12, color: '#fff' },
                        tooltipTextStyle,
                      ]}>
                      {t('page.perps.PerpsDepositPopup.estReceiveTooltipV2', {
                        name: formatDepositBridgeName(bridgeQuote),
                        number: bridgeQuote?.duration || 0,
                      })}
                    </Text>
                  </View>
                }
                placement="top">
                <RcIconInfoFill1CC
                  color={colorsTurbo['neutral-info']}
                  width={18}
                  height={18}
                />
              </Tip>
            </TouchableOpacity>
          </View>
        );
      }
    }

    return null;
  }, [
    isValidAmount,
    bridgeQuote,
    amountValidation.errorMessage,
    styles,
    t,
    isDirectDeposit,
    quoteLoading,
    quoteError,
    colorsTurbo,
    estReceiveUsdValue,
    tipVisible,
    hideTip,
    tooltipTextStyle,
  ]);

  if (!account) {
    return null;
  }

  return (
    <>
      <AppBottomSheetModal
        ref={modalRef}
        {...makeBottomSheetProps({
          colors: colorsTurbo,
          linearGradientType: 'bg1',
        })}
        onDismiss={onClose}
        enableDynamicSizing
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore">
        <View style={styles.container}>
          <BottomSheetScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled">
            <View>
              <Text style={styles.title}>
                {t('page.perps.PerpsDepositPopup.title')}
              </Text>
            </View>
            <View>
              <View style={styles.formItemLabelRow}>
                <Text style={styles.formItemLabel}>
                  {t('page.perps.PerpsDepositPopup.amount')}
                </Text>
                <Text style={styles.formItemDesc}>
                  {t('page.perps.PerpsDepositPopup.balance')}:{' '}
                  {tokenInfo
                    ? `${formatPerpsUsdValue(
                        depositMaxUsdValue,
                        BigNumber.ROUND_DOWN,
                      )}`
                    : '$0'}
                </Text>
              </View>
              <View style={styles.inputContainer}>
                <View style={styles.inputWrapper}>
                  <BottomSheetTextInput
                    {...keyboard}
                    ref={inputRef}
                    cursorColor={inputColorProps?.cursorColor}
                    selectionColor={inputColorProps?.selectionColor}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      inputTextStyle,
                      !amountValidation.isValid && usdValue !== ''
                        ? styles.inputError
                        : null,
                    ]}
                    textAlignVertical="center"
                    placeholder="$0"
                    placeholderTextColor={colorsTurbo['neutral-info']}
                    value={displayedAmount}
                    onChangeText={changeInputAmount}
                    numberOfLines={1}
                  />
                  <PerpsProInputAccessory
                    nativeID={keyboard.inputAccessoryViewID}
                  />
                  {usdValue ? (
                    <Text style={styles.tokenAmountHint}>
                      {isDirectDeposit
                        ? usdValue
                        : new BigNumber(usdValue)
                            .div(Number(tokenInfo?.price) || 1)
                            .decimalPlaces(4, BigNumber.ROUND_DOWN)
                            .toFixed()}{' '}
                      {getTokenSymbol(tokenInfo)}
                    </Text>
                  ) : (
                    <Text style={styles.tokenAmountHint}>
                      0 {getTokenSymbol(tokenInfo)}
                    </Text>
                  )}
                </View>
                <View style={styles.divider} />
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setIsShowTokenPopup(true);
                  }}>
                  <View style={styles.tokenContainer}>
                    <AssetAvatar
                      size={26}
                      chain={tokenInfo?.chain}
                      logo={tokenInfo?.logo_url}
                      chainSize={12}
                    />
                    <Text style={styles.tokenText}>
                      {getTokenSymbol(tokenInfo)}
                    </Text>

                    <RcIconSwapBottomArrow />
                  </View>
                </TouchableOpacity>
              </View>
              <View style={styles.quickAmountRow}>
                {[
                  { label: '25%', value: 0.25 },
                  { label: '50%', value: 0.5 },
                  { label: '75%', value: 0.75 },
                ].map(item => (
                  <TouchableOpacity
                    key={item.label}
                    style={styles.quickAmountBtn}
                    onPress={() => {
                      const val = new BigNumber(depositMaxUsdValue)
                        .times(item.value)
                        .decimalPlaces(2, BigNumber.ROUND_DOWN)
                        .toFixed();
                      changeInputAmount(val);
                    }}>
                    <Text style={styles.quickAmountText}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.quickAmountBtn]}
                  onPress={handleMax}>
                  <Text style={[styles.quickAmountText]}>Max</Text>
                </TouchableOpacity>
              </View>
              {BottomComponent && (
                <View style={styles.bottomContainer}>{BottomComponent}</View>
              )}
            </View>
            {visible && (
              <View style={styles.gasRow}>
                <DepositGasRow
                  loading={
                    signer.supported &&
                    (quoteLoading || (hasBatch && !signer.hasCurrentGasResult))
                  }
                  instance={signer.instance}
                  hasCurrentGasResult={signer.hasCurrentGasResult}
                  onRetry={signer.retry}
                />
              </View>
            )}
          </BottomSheetScrollView>
          <View style={styles.footer}>
            {canShowDirectSubmit ? (
              <AuthButton
                authTitle={t('page.whitelist.confirmPassword')}
                title={
                  shouldTwoStep && twoStepIsApprove
                    ? t('page.swap.approve')
                    : t('page.perps.PerpsDepositPopup.depositBtn')
                }
                onFinished={handleDeposit}
                disabled={submitDisabled || loading}
                loading={loading || twoStepApprovePending}
                type={'hyperliquid'}
                iconColor={'#040601'}
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={[
                  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
                  { color: '#040601' },
                ]}
                syncUnlockTime
                onBeforeAuth={() => {
                  authenticatingBatch.current = txsToSign;
                  Keyboard.dismiss();
                }}
              />
            ) : (
              <Button
                type="hyperliquid"
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                title={
                  shouldTwoStep && twoStepIsApprove
                    ? t('page.swap.approve')
                    : t('page.perps.PerpsDepositPopup.depositBtn')
                }
                onPress={handleDeposit}
                disabled={submitDisabled || loading}
                loading={loading || twoStepApprovePending}
              />
            )}
          </View>
        </View>
      </AppBottomSheetModal>
      <PerpsSelectTokenPopup
        visible={isShowTokenPopup}
        tokenRows={depositTokenRows}
        onClose={() => setIsShowTokenPopup(false)}
        onSelect={async token => {
          const selectSeq = ++tokenSelectSeqRef.current;
          setIsShowModal(false);
          setSelectedToken(token);
          setIsShowTokenPopup(false);
          if (!isPerpsDirectDepositToken(token)) {
            const res = await openapi.getPerpsBridgeIsSupportToken({
              token_id: token.id,
              chain_id: token.chain,
            });
            if (
              tokenSelectSeqRef.current === selectSeq &&
              latestVisible.current &&
              !res?.success
            ) {
              setIsShowModal(true);
            }
          }
        }}
      />
      <PerpsDepositTokenModal
        visible={isShowModal}
        token={selectedToken}
        onCancel={() => setIsShowModal(false)}
        onNavigate={() => {
          setIsShowModal(false);
          onClose();
        }}
      />
    </>
  );
};

const getStyle = createGetStylesTurbo(ctx => {
  const buttonBottom = getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom);
  return {
    container: {
      flex: 1,
      backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
    },
    scrollContent: {
      paddingHorizontal: 20,
      // The sheet measures scroll content. Include the pinned button exactly once.
      paddingBottom:
        BOTTOM_BUTTON_TOP_OFFSET + BOTTOM_BUTTON_SINGLE_HEIGHT + buttonBottom,
    },
    gasRow: {
      marginTop: 16,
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
    inputContainer: {
      height: 98,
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
        fontFamily: 'SF Pro Rounded', // avoid some android phone show number not in center
      }),
      paddingLeft: 0,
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
    skeleton: {
      borderRadius: 100,
      borderCurve: 'continuous',
      backgroundColor: ctx.colorsTurbo['neutral-bg-5'],
    },
    bottomContainer: {
      marginTop: 8,
      minHeight: 18,
      marginLeft: 8,
    },
    footer: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
      paddingHorizontal: 20,
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingBottom: buttonBottom,
    },
    maxButtonWrapper: {
      padding: 4,
      backgroundColor: 'rgba(80, 210, 193, 0.12)',
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    maxButtonText: {
      color: '#50D2C1',
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 18,
      fontFamily: 'SF Pro Rounded',
    },
    errorMessage: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: ctx.colorsTurbo['red-default'],
      flexShrink: 0,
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
    divider: {
      width: 1,
      height: 28,
      backgroundColor: ctx.colorsTurbo['neutral-line'],
    },
    tokenContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      padding: 4,
      backgroundColor: ctx.colorsTurbo['neutral-line'],
      borderRadius: 100,
      borderCurve: 'continuous',
    },
    tokenText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: ctx.colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    estReceiveText: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: ctx.colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    estReceiveContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    inputWrapper: {
      flex: 1,
    },
    tokenAmountHint: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '400',
      color: ctx.colorsTurbo['neutral-secondary'],
      marginTop: -4,
    },
    quickAmountRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 8,
    },
    quickAmountBtn: {
      flex: 1,
      height: 40,
      borderRadius: 8,
      borderCurve: 'continuous',
      backgroundColor: ctx.colorsTurbo['neutral-bg-5'],
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickAmountText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-body'],
    },
  };
});
