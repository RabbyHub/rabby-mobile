import {
  isEthereumNetwork,
  estimateMaxTransfer,
  transferKey,
} from '@/utils/transferGas';
import React, {
  useMemo,
  useCallback,
  useRef,
  useEffect,
  useState,
} from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Alert, InteractionManager, Keyboard } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Sentry from '@sentry/react-native';
import * as Yup from 'yup';
import {
  intToHex,
  isValidAddress,
  toChecksumAddress,
  zeroAddress,
} from '@ethereumjs/util';
import { EventEmitter } from 'events';

import { customTestnetServiceApi } from '@/core/serviceApi/customTestnet';
import { setLastTimeSendToken } from '@/core/serviceApi/preference';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { findChain, findChainByEnum, findChainByServerID } from '@/utils/chain';
import type { Chain } from '@/constant/chains';
import { CHAINS_ENUM } from '@/constant/chains';
import type {
  AddrDescResponse,
  GasLevel,
  TokenItem,
  TokenItemWithEntity,
  Tx,
} from '@rabby-wallet/rabby-api/dist/types';
import { atom, useAtomValue } from 'jotai';
import { openapi } from '@/core/request';
import type { TFunction } from 'i18next';
import i18next from 'i18next';
import BigNumber from 'bignumber.js';
import { addressUtils } from '@rabby-wallet/base-utils';
import type { UIContactBookItem } from '@/core/apis/contact';
import type { Account } from '@/core/startupServices/preference';
import { apiContact, apiCustomTestnet, apiProvider } from '@/core/apis';
import { formatSpeicalAmount } from '@/utils/number';
import { useCheckAddressType } from '@/hooks/useParseAddress';
import { formatTxInputDataOnERC20 } from '@/utils/transaction';
import {
  CAN_ESTIMATE_L1_FEE_CHAINS,
  CAN_NOT_SPECIFY_INTRINSIC_GAS_CHAINS,
  MINIMUM_GAS_LIMIT,
} from '@/constant/gas';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { abiCoder } from '@/core/apis/sendRequest';
import { customTestnetTokenToTokenItem } from '@/utils/token';
import { getChainListFromAtom, useFindChain } from '@/hooks/useFindChain';
import { useSwitchSceneAccountOnSelectedTokenWithOwner } from '@/databases/hooks/token';
import { naviReplace } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { useIsFocused, useRoute } from '@react-navigation/native';
import type { ITokenCheck } from '@/components/Token/TokenSelectorSheetModal';
import {
  isAccountSupportMiniApproval,
  makeAccountObject,
} from '@/utils/account';
import {
  createSendRiskStore,
  getApprovedSend,
  sendRiskKey,
  type SendRiskDecision,
} from './useSendTokenRisks';
import { usePollSendPendingCount } from './useSendPendingCount';
import { useMemoizedFn } from 'ahooks';
import { isEqual, last } from 'lodash';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { useMiniSigner } from '@/hooks/useSigner';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import { useSwapBridgeSlider } from '@/screens/Swap/hooks/slider';
import { storeApiExpSettingData } from '@/hooks/appSettings';
import { tokenAmountBn } from '@/screens/Swap/utils';
import { coerceNumber } from '@/utils/coerce';
import {
  runOnJS,
  useAnimatedReaction,
  type SharedValue,
  useSharedValue,
} from 'react-native-reanimated';
import type { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/shallow';
import { createStore } from 'zustand/vanilla';
import { makeSWRKeyAsyncFunc } from '@/core/utils/concurrency';
import { jotaiStore, zMutative } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import type { TextInput } from '@/components/Typography';
import { isGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import type { DirectSignBtnMethods } from '@/components2024/DirectSignBtn';
import { createAmountComparer, FormValuesOnSubmit } from '@/utils/form';
import type { BridgeFormSnapshot } from '@/screens/Bridge/components/BridgeContent';
import { toast } from '@/components2024/Toast';
import { getChainDefaultToken } from '@/constant/swap';
import { eventBus, EVENTS } from '@/utils/events';
import type { SendTxHistoryItem } from '@/core/services/transactionHistory';
import {
  useSendRecipientState,
  type SendRecipientDerivedState,
} from './useSendRecipientState';
import {
  DEFAULT_NATIVE_TRANSFER_GAS_LIMIT,
  estimateCodeRecipientTransferGas,
  estimateNativeTransferGas,
  needsNativeTransferGasEstimate,
  resolveNativeTransferGasLimit,
} from '../nativeTransferGas';
import {
  isPositiveSendAmount,
  isSendAmountSettledForPrefetch,
} from '../directSubmitPrefetch';

function makeDefaultToken(): TokenItemWithEntity & {
  tokenId?: string;
} {
  return {
    id: 'eth',
    chain: 'eth',
    name: 'ETH',
    symbol: 'ETH',
    display_symbol: null,
    optimized_symbol: 'ETH',
    cex_ids: [],
    decimals: 18,
    logo_url:
      'https://static.debank.com/image/token/logo_url/eth/935ae4e4d1d12d59a99717a24f2540b5.png',
    price: 0,
    is_verified: true,
    is_core: true,
    is_wallet: true,
    time_at: 0,
    amount: 0,
  };
}

export const enum SendTokenEvents {
  'ON_PRESS_DISMISS' = 'ON_PRESS_DISMISS',
  'ON_SEND' = 'ON_SEND',
  'ON_SIGNED_SUCCESS' = 'ON_SIGNED_SUCCESS',
}

function getDefaultChainToken() {
  const chainEnum: CHAINS_ENUM = CHAINS_ENUM.ETH;
  return {
    chainEnum,
    currentToken: makeDefaultToken(),
  };
}
type SendChainTokenState = ReturnType<typeof getDefaultChainToken>;

export function getSendChainToken() {
  const { chainEnum, currentToken } = getSendTokenScreenState();
  const chainLists = getChainListFromAtom();
  const chainItem =
    findChain({ enum: chainEnum }, [
      ...chainLists.mainnetList,
      ...chainLists.testnetList,
    ]) || null;

  return {
    chainEnum,
    currentToken,
    chainItem,
  };
}

const putChainToken = (valOrFunc: UpdaterOrPartials<SendChainTokenState>) => {
  const screenState = getSendTokenScreenState();
  const prev: SendChainTokenState = {
    chainEnum: screenState.chainEnum,
    currentToken: screenState.currentToken,
  };
  const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
    strict: false,
  });

  const nextVal = {
    ...prev,
    ...newVal,
  };
  if (isEqual(prev, nextVal)) return prev;

  if (prev.currentToken.chain !== nextVal.currentToken.chain) {
    // Gas levels belong to the previous chain and must not price this one.
    putScreenState({
      ...nextVal,
      gasList: [],
      selectedGasLevel: null,
      showGasReserved: false,
    });
  } else {
    putScreenState(nextVal);
  }
  return nextVal;
};

const setChainEnum = (chain: CHAINS_ENUM) =>
  putChainToken({ chainEnum: chain });

const setCurrentToken = (token: TokenItem) =>
  putChainToken({ currentToken: token /* chainEnum: token.chain */ });

export const apiSendToken = {
  putChainToken,
  setChainEnum,
  setCurrentToken,

  putScreenState,
  markBalanceLoading,
  resetScreenState,
};

export function useSendTokenScreenChainToken() {
  const { chainEnum, currentToken } = useSendTokenScreenStateShallowSelector(
    state => ({
      chainEnum: state.chainEnum,
      currentToken: state.currentToken,
    }),
  );

  const chainItem =
    useFindChain({
      enum: chainEnum,
    }) || null;

  const { isNativeToken } = useMemo(() => {
    const isNativeToken =
      !!chainItem && currentToken?.id === chainItem.nativeTokenAddress;

    return {
      chainItem,
      isNativeToken,
    };
  }, [chainItem, currentToken?.id]);

  return {
    chainItem,
    isNativeToken,

    chainEnum,
    currentToken,
  };
}
export type SendScreenState = {
  chainEnum: SendChainTokenState['chainEnum'];
  currentToken: SendChainTokenState['currentToken'];

  inited: boolean;
  initialTokenIdentityReady: boolean;
  initialTokenReady: boolean;

  showContactInfo: boolean;
  contactInfo: null | UIContactBookItem;

  /** @deprecated pointless now, see addressToEditAlias */
  showEditContactModal: boolean;
  showListContactModal: boolean;

  editBtnDisabled: boolean;
  cacheAmount: string;
  tokenAmountForGas: string;
  showWhitelistAlert: boolean;

  gasList: GasLevel[];
  showGasReserved: boolean;
  /** Gas limit MAX reserved for a recipient with code; submit must reuse it. */
  reservedGas: { to: string; gasLimit: number } | null;
  isEstimatingGas: boolean;

  clickedMax: boolean;
  balanceError: string | null;
  balanceWarn: string | null;
  showBalanceLoading: boolean;
  balanceLoadedKey: string | null;
  isLoading: boolean;
  isSubmitLoading: boolean;
  estimatedGas: number;
  reserveGasOpen: boolean;
  temporaryGrant: boolean;
  /** @deprecated */
  gasPriceMap: Record<string, { list: GasLevel[]; expireAt: number }>;
  gasSelectorVisible: boolean;
  selectedGasLevel: GasLevel | null;
  isGnosisSafe: boolean;

  safeInfo: {
    chainId: number;
    nonce: number;
  } | null;

  addressToAddAsContacts: string | null;
  addressToEditAlias: string | null;

  buildTxsCount?: number;

  toAddrDescFor: string;
  toAddrDesc: null | AddrDescResponse['desc'];
};
const DFLT_SEND_STATE: SendScreenState = {
  ...getDefaultChainToken(),

  inited: false,
  initialTokenIdentityReady: false,
  initialTokenReady: false,

  showContactInfo: false,
  contactInfo: null,

  showEditContactModal: false,
  showListContactModal: false,

  editBtnDisabled: false,
  cacheAmount: '0',
  tokenAmountForGas: '0',
  showWhitelistAlert: false,

  gasList: [],
  showGasReserved: false,
  reservedGas: null,
  clickedMax: false,

  balanceError: null,
  balanceWarn: null,
  showBalanceLoading: false,
  balanceLoadedKey: null,
  isLoading: false,
  isSubmitLoading: false,

  estimatedGas: 0,
  isEstimatingGas: false,

  reserveGasOpen: false,
  temporaryGrant: false,
  gasPriceMap: {},
  gasSelectorVisible: false,
  selectedGasLevel: null,
  isGnosisSafe: false,

  safeInfo: null,

  addressToAddAsContacts: null,
  addressToEditAlias: null,

  toAddrDescFor: '',
  toAddrDesc: null,
};

const DFLT_SEND_SUCCESS_RESET_STATE: Partial<SendScreenState> = {
  cacheAmount: DFLT_SEND_STATE.cacheAmount,
  tokenAmountForGas: DFLT_SEND_STATE.tokenAmountForGas,
  showGasReserved: DFLT_SEND_STATE.showGasReserved,
  reservedGas: DFLT_SEND_STATE.reservedGas,
  clickedMax: DFLT_SEND_STATE.clickedMax,
  balanceError: DFLT_SEND_STATE.balanceError,
  balanceWarn: DFLT_SEND_STATE.balanceWarn,
  showBalanceLoading: DFLT_SEND_STATE.showBalanceLoading,
  balanceLoadedKey: DFLT_SEND_STATE.balanceLoadedKey,
  isLoading: DFLT_SEND_STATE.isLoading,
  isSubmitLoading: DFLT_SEND_STATE.isSubmitLoading,
  estimatedGas: DFLT_SEND_STATE.estimatedGas,
  isEstimatingGas: DFLT_SEND_STATE.isEstimatingGas,
  reserveGasOpen: DFLT_SEND_STATE.reserveGasOpen,
  temporaryGrant: DFLT_SEND_STATE.temporaryGrant,
  gasSelectorVisible: DFLT_SEND_STATE.gasSelectorVisible,
  selectedGasLevel: DFLT_SEND_STATE.selectedGasLevel,
  safeInfo: DFLT_SEND_STATE.safeInfo,
  addressToAddAsContacts: DFLT_SEND_STATE.addressToAddAsContacts,
  addressToEditAlias: DFLT_SEND_STATE.addressToEditAlias,
  buildTxsCount: DFLT_SEND_STATE.buildTxsCount,
};
const createSendTokenScreenStateStore = (initialState: SendScreenState) =>
  createStore<SendScreenState>()(
    zMutative<SendScreenState>(() => initialState),
  );
type SendTokenScreenStateStore = ReturnType<
  typeof createSendTokenScreenStateStore
>;
const sendTokenScreenStateStore = createSendTokenScreenStateStore({
  ...DFLT_SEND_STATE,
});
function setSendScreenState(valOrFunc: UpdaterOrPartials<SendScreenState>) {
  const prev = sendTokenScreenStateStore.getState();
  const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
    strict: false,
  });

  sendTokenScreenStateStore.setState(newVal, true);
  return newVal;
}

function putScreenState(
  patchOrUpdateFunc:
    | Partial<SendScreenState>
    | ((prev: SendScreenState) => Partial<SendScreenState>),
) {
  setSendScreenState(prev => {
    const patch =
      typeof patchOrUpdateFunc === 'function'
        ? patchOrUpdateFunc(prev)
        : patchOrUpdateFunc;

    const nextState = {
      ...prev,
      ...patch,
    };
    return isEqual(prev, nextState) ? prev : nextState;
  });
}

function makeBalanceLoadKey(
  chainId: string,
  currentAddress: string,
  tokenId: string,
) {
  return [
    currentAddress.toLowerCase(),
    chainId.toLowerCase(),
    tokenId.toLowerCase(),
  ].join('__');
}

function markBalanceLoading(input: {
  chainId: string;
  currentAddress: string;
  tokenId: string;
}) {
  const nextKey = makeBalanceLoadKey(
    input.chainId,
    input.currentAddress,
    input.tokenId,
  );

  putScreenState(prev => ({
    isLoading: true,
    showBalanceLoading: prev.balanceLoadedKey !== nextKey,
  }));

  return nextKey;
}

function resetScreenState() {
  putScreenState({ ...DFLT_SEND_STATE });
  jotaiStore.set(sendTokenFormValuesAtom, { ...DF_SEND_TOKEN_FORM });
  jotaiStore.set(sendTokenExternalPatchAtom, prev => ({
    nonce: prev.nonce,
    patch: null,
  }));
}

export function useSendTokenScreenStateSelector<T>(
  selector: (state: SendScreenState) => T,
) {
  return useStore(sendTokenScreenStateStore, selector);
}

export function useSendTokenScreenStateShallowSelector<T>(
  selector: (state: SendScreenState) => T,
) {
  const shallowSelector = useShallow(selector);
  return useStore(sendTokenScreenStateStore, shallowSelector);
}

export function getSendTokenScreenState() {
  return sendTokenScreenStateStore.getState();
}

export function makeSendTokenValidationSchema(options: {
  t: TFunction<'translation', undefined>;
}) {
  const { t } = options;
  const SendTokenSchema = Yup.object<FormSendToken>().shape({
    to: Yup.string()
      .required(t('page.sendToken.sectionTo.addrValidator__empty'))
      .test(
        'is-web3-address',
        t('page.sendToken.sectionTo.addrValidator__invalid'),
        value => {
          // allow empty for this test
          if (!value) {
            return true;
          }

          if (value && isValidAddress(value)) {
            return true;
          }

          return false;
        },
      ),
  });

  return SendTokenSchema;
}

function findInstanceLevel(gasList: GasLevel[]) {
  if (gasList.length === 0) {
    return null;
  }
  return gasList.reduce((prev, current) =>
    prev.price >= current.price ? prev : current,
  );
}
const fetchGasList = async (
  chainItem: Chain | null,
  params: Tx,
  account: Account | null,
) => {
  const list: GasLevel[] = chainItem?.isTestnet
    ? await customTestnetServiceApi.getGasMarket({ chainId: chainItem.id })
    : await apiProvider.gasMarketV2(
        {
          chain: chainItem!,
          tx: params,
        },
        account,
      );

  return list;
};

export type FormSendToken = {
  to: string;
  amount: string;
  messageDataForSendToEoa: string;
  messageDataForContractCall: string;
};
const DF_SEND_TOKEN_FORM: FormSendToken = {
  to: '',
  amount: '',
  messageDataForSendToEoa: '',
  messageDataForContractCall: '',
};
const createSendTokenFormValuesStore = (initialState: FormSendToken) =>
  createStore<FormSendToken>()(zMutative<FormSendToken>(() => initialState));
type SendTokenFormValuesStore = ReturnType<
  typeof createSendTokenFormValuesStore
>;
const defaultSendTokenFormValuesStore = createSendTokenFormValuesStore({
  ...DF_SEND_TOKEN_FORM,
});
function shouldSyncSendTokenReactiveFormValues(
  prev: FormSendToken,
  next: FormSendToken,
) {
  return (
    prev.to !== next.to ||
    prev.messageDataForSendToEoa !== next.messageDataForSendToEoa ||
    prev.messageDataForContractCall !== next.messageDataForContractCall
  );
}
const sendTokenFormValuesAtom = atom<FormSendToken>({ ...DF_SEND_TOKEN_FORM });
const sendTokenExternalPatchAtom = atom<{
  nonce: number;
  patch: Partial<FormSendToken> | null;
}>({
  nonce: 0,
  patch: null,
});

export function getSendTokenFormValues() {
  return jotaiStore.get(sendTokenFormValuesAtom);
}

export function requestSendTokenFormPatch(patch: Partial<FormSendToken>) {
  jotaiStore.set(sendTokenExternalPatchAtom, prev => ({
    nonce: prev.nonce + 1,
    patch: { ...patch },
  }));
}

const getTokenRealtime = makeSWRKeyAsyncFunc(
  async (chainId: string, currentAddress: string, tokenId: string) => {
    const chain = findChain({
      serverId: chainId,
    });
    let result: TokenItem | null = null;
    if (chain?.isTestnet) {
      const res = await apiCustomTestnet.getCustomTestnetToken({
        address: currentAddress,
        chainId: chain.id,
        tokenId: tokenId,
      });
      if (res) {
        result = customTestnetTokenToTokenItem(res);
      }
    } else {
      result = await openapi.getToken(currentAddress, chainId, tokenId);
    }

    return result;
  },
  ctx => {
    const [chainId, currentAddress, tokenId] = ctx.args[0] || [];
    return `getTokenRealtime-${chainId}-${currentAddress}-${tokenId}`;
  },
);

const fallbackAccount = makeAccountObject({ address: '0x' });
/**
 * @description only called once at top level
 */
export function useSendTokenForm({
  toAddress,
  isForMultipleAddress = false,
  disableItemCheck,
  currentAccount,
  runFetchLocalPendingTx,
}: {
  toAddress?: string;
  isForMultipleAddress: boolean;
  disableItemCheck?: ITokenCheck;
  currentAccount: Account | null;
  runFetchLocalPendingTx: () => void;
}) {
  const { t } = useTranslation();
  const sendTokenEventsRef = useRef(new EventEmitter());
  const { switchAccountOnSelectedToken } =
    useSwitchSceneAccountOnSelectedTokenWithOwner('MakeTransactionAbout');

  const { chainEnum, isNativeToken, currentToken, chainItem } =
    useSendTokenScreenChainToken();
  const isFocused = useIsFocused();

  const screenState = useSendTokenScreenStateShallowSelector(state => ({
    balanceError: state.balanceError,
    estimatedGas: state.estimatedGas,
    isLoading: state.isLoading,
    initialTokenIdentityReady: state.initialTokenIdentityReady,
  }));
  const cacheAmountRef = useRef(DFLT_SEND_STATE.cacheAmount);

  const route =
    useRoute<
      GetNestedScreenRouteProp<'TransactionNavigatorParamList', 'MultiSend'>
    >();
  const multiNavParams = route.params;
  const [formValues, setFormValues] = React.useState<FormSendToken>({
    ...DF_SEND_TOKEN_FORM,
    to: toAddress || '',
  });
  const formValuesStoreRef = useRef<SendTokenFormValuesStore | null>(null);
  if (!formValuesStoreRef.current) {
    formValuesStoreRef.current = createSendTokenFormValuesStore(formValues);
  }
  const formValuesLatestRef = useRef<FormSendToken>(formValues);
  const getLatestFormValues = useMemoizedFn(() => formValuesLatestRef.current);
  const reservedTransfer = useRef<{
    key: string;
    gas: string;
    gasPrice: number;
  } | null>(null);
  const customGasEstimateRef = useRef<{
    key: string;
    gasNumber: number;
  } | null>(null);
  const gasEstimateRequestRef = useRef(0);
  const getGasEstimateKey = useMemoizedFn(
    (input?: {
      chainItem?: Chain | null;
      tokenItem?: TokenItem;
      currentAddress?: string;
    }) => {
      const latest = getSendChainToken();
      const values = getLatestFormValues();
      return JSON.stringify([
        input?.chainItem?.serverId ?? latest.chainItem?.serverId,
        input?.tokenItem?.id ?? latest.currentToken.id,
        (input?.currentAddress ?? currentAccount?.address)?.toLowerCase(),
        values.to?.toLowerCase(),
        values.messageDataForSendToEoa,
        values.messageDataForContractCall,
      ]);
    },
  );
  const getReservedGasLimit = useMemoizedFn((to: string) => {
    const { showGasReserved, reservedGas } = getSendTokenScreenState();
    return showGasReserved &&
      reservedGas &&
      addressUtils.isSameAddress(reservedGas.to, to)
      ? reservedGas.gasLimit
      : 0;
  });
  const getEstimatedNativeGas = useMemoizedFn((chain: Chain) => {
    if (!chain.isTestnet) {
      return getSendTokenScreenState().estimatedGas;
    }
    const estimate = customGasEstimateRef.current;
    return estimate?.key === getGasEstimateKey() ? estimate.gasNumber : 0;
  });
  const setCommittedFormValues = useCallback(
    (next: FormSendToken | ((prev: FormSendToken) => FormSendToken)) => {
      setFormValues(prev => {
        const latest = formValuesLatestRef.current;
        const nextValues = typeof next === 'function' ? next(latest) : next;
        if (isEqual(latest, nextValues)) {
          return prev;
        }
        formValuesLatestRef.current = nextValues;
        formValuesStoreRef.current?.setState(nextValues, true);
        jotaiStore.set(sendTokenFormValuesAtom, nextValues);
        if (isEqual(prev, nextValues)) {
          return prev;
        }
        if (!shouldSyncSendTokenReactiveFormValues(prev, nextValues)) {
          return prev;
        }
        return nextValues;
      });
    },
    [],
  );
  const externalFormPatch = useAtomValue(sendTokenExternalPatchAtom);
  const handledExternalFormPatchNonceRef = useRef(0);

  useEffect(() => {
    formValuesLatestRef.current = formValues;
    formValuesStoreRef.current?.setState(formValues, true);
    jotaiStore.set(sendTokenFormValuesAtom, formValues);
  }, [formValues]);

  const [stableAmountValue, setStableAmountValue] = useState(formValues.amount);
  useEffect(() => {
    const formValuesStore = formValuesStoreRef.current;
    if (!formValuesStore) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = formValuesStore.subscribe((values, prevValues) => {
      if (values.amount === prevValues.amount) {
        return;
      }
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        setStableAmountValue(values.amount);
      }, 300);
    });

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      unsubscribe();
    };
  }, []);

  const { addressType } = useCheckAddressType(
    formValues.to,
    chainItem,
    currentAccount,
  );

  const { isShowMessageDataForToken, isShowMessageDataForContract } =
    useMemo(() => {
      return {
        isShowMessageDataForToken: isNativeToken && addressType === 'EOA',
        isShowMessageDataForContract:
          isNativeToken && addressType === 'CONTRACT',
      };
    }, [isNativeToken, addressType]);

  const getParams = useCallback(
    ({
      to,
      amount,
      messageDataForSendToEoa,
      messageDataForContractCall,
    }: FormSendToken) => {
      const chain = findChainByServerID(currentToken.chain)!;
      const sendValue = new BigNumber(amount || 0)
        .multipliedBy(10 ** currentToken.decimals)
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
        [to, sendValue.toFixed(0)] as any[],
      ] as const;

      if (!isValidAddress(to)) {
        to = dataInput[1][0] = '0x0000000000000000000000000000000000000000';
      } else {
        dataInput[1][0] = toChecksumAddress(to);
      }

      const params: Record<string, any> = {
        chainId: chain.id,
        from: currentAccount!.address,
        to: currentToken.id,
        value: '0x0',
        data: abiCoder.encodeFunctionCall(dataInput[0], dataInput[1]),
        isSend: true,
      };
      const safeInfo = getSendTokenScreenState().safeInfo;
      if (safeInfo?.nonce != null) {
        params.nonce = safeInfo.nonce;
      }
      if (isNativeToken) {
        params.to = to;
        delete params.data;

        if (isShowMessageDataForToken && messageDataForSendToEoa) {
          const encodedValue = formatTxInputDataOnERC20(
            messageDataForSendToEoa,
          ).hexData;

          params.data = encodedValue;
        } else if (isShowMessageDataForContract && messageDataForContractCall) {
          params.data = messageDataForContractCall;
        }

        params.value = `0x${sendValue.toString(16)}`;
        const reserved = reservedTransfer.current;
        if (
          reserved &&
          getSendTokenScreenState().showGasReserved &&
          reserved.key === transferKey(params)
        ) {
          params.gas = reserved.gas;
          params.gasPrice = reserved.gasPrice;
        }
      }

      return params;
    },
    [
      currentAccount,
      currentToken.chain,
      currentToken.decimals,
      currentToken.id,
      isNativeToken,
      isShowMessageDataForContract,
      isShowMessageDataForToken,
    ],
  );

  useEffect(() => {
    setCommittedFormValues(prev => {
      return {
        ...DF_SEND_TOKEN_FORM,
        to: prev.to,
      };
    });
  }, [currentAccount?.type, currentAccount?.address, setCommittedFormValues]);

  const { validationSchema } = useMemo(() => {
    return {
      validationSchema: makeSendTokenValidationSchema({ t }),
    };
  }, [t]);

  const loadGasList = useMemoizedFn(async () =>
    fetchGasList(
      chainItem,
      getParams(getLatestFormValues()) as Tx,
      currentAccount,
    ),
  );

  const loadGasListAndResolve = useCallback(async () => {
    const result = {
      isValidArray: true,
      gasList: [] as GasLevel[],
      instantGasLevel: null as null | GasLevel,
      normalGasLevel: null as null | GasLevel,
    };
    let reqResult: GasLevel[] = [];
    try {
      reqResult = await loadGasList();
      result.isValidArray = Array.isArray(reqResult);
    } catch (err) {
      result.isValidArray = false;
      console.error(err);
      Sentry.captureException(err);
    } finally {
      result.gasList = result.isValidArray ? reqResult : [];
      result.instantGasLevel = findInstanceLevel(result.gasList) || null;
      result.normalGasLevel =
        result.gasList.find(item => item.level === 'normal') || null;
    }

    return result;
  }, [loadGasList]);

  useEffect(() => {
    if (
      !isFocused ||
      !screenState.initialTokenIdentityReady ||
      !isValidAddress(formValues.to)
    ) {
      return;
    }

    let active = true;
    loadGasListAndResolve().then(result => {
      if (active && result.isValidArray) {
        putScreenState({ gasList: result.gasList });
      }
    });

    return () => {
      active = false;
    };
  }, [
    // Refetch on chain switch; the cleanup drops a late previous-chain result.
    chainItem?.serverId,
    formValues.to,
    isFocused,
    loadGasListAndResolve,
    screenState.initialTokenIdentityReady,
  ]);

  const {
    openDirect,
    prefetch: prefetchMiniSigner,
    instance: miniSignInstance,
    close: closeMiniSigner,
    resetGasStore,
  } = useMiniSigner({
    account: currentAccount || fallbackAccount,
    chainServerId: chainItem?.serverId,
    autoResetGasStoreOnChainChange: true,
  });

  const { runAsync: runFetchPendingCount } = usePollSendPendingCount({
    isForMultipleAddress: isForMultipleAddress,
  });

  const persistSendTxHistory = useCallback(async (tx: SendTxHistoryItem) => {
    try {
      await transactionHistoryServiceApi.addSendTxHistory(tx);
    } catch (error) {
      console.error('sendToken persist local history failed', error);
    }
  }, []);

  const patchFormValues = useCallback(
    (changedValues: Partial<FormSendToken>) => {
      setCommittedFormValues(prev => {
        const nextState = {
          ...prev,
          ...changedValues,
        };

        return nextState;
      });
    },
    [setCommittedFormValues],
  );

  const handleFormValuesChange = useCallback(
    (
      changedValues: Partial<FormSendToken> | null,
      opts?: {
        currentPartials?: Partial<FormSendToken>;
        token?: TokenItem;
        isInitFromCache?: boolean;
      },
    ) => {
      let { currentPartials } = opts || {};
      const currentValues = {
        ...getLatestFormValues(),
        ...currentPartials,
      };

      const { token, isInitFromCache } = opts || {};
      const latestScreenState = getSendTokenScreenState();
      if (changedValues && changedValues.to) {
        putScreenState({ temporaryGrant: false });
      }

      if (
        (!isInitFromCache && changedValues?.to) ||
        (!changedValues && currentValues.to)
      ) {
        currentValues.messageDataForSendToEoa = '';
        currentValues.messageDataForContractCall = '';
      }

      const targetToken = token || currentToken;
      // devLog('handleFormValuesChange:: token', token);
      if (!currentValues.to || !isValidAddress(currentValues.to)) {
        putScreenState({ editBtnDisabled: true, showWhitelistAlert: true });
      } else {
        putScreenState({ editBtnDisabled: false, showWhitelistAlert: true });
      }
      let resultAmount = currentValues.amount;
      if (!/^\d*(\.\d*)?$/.test(currentValues.amount)) {
        resultAmount = cacheAmountRef.current;
      }

      if (currentValues.amount !== cacheAmountRef.current) {
        if (
          latestScreenState.showGasReserved &&
          coerceNumber(resultAmount, 0) > 0
        ) {
          putScreenState({ showGasReserved: false });
        } /*  else if (isNativeToken && !screenState.isGnosisSafe) {
          const gasCostTokenAmount = calcGasCost({ chainEnum, gasPriceMap });
          if (
            new BigNumber(targetToken.raw_amount_hex_str || 0)
              .div(10 ** targetToken.decimals)
              .minus(currentValues.amount)
              .minus(gasCostTokenAmount)
              .lt(0)
          ) {
            putScreenState({
              balanceWarn: t('page.sendToken.balanceWarn.gasFeeReservation'),
            });
          } else {
            putScreenState({ balanceWarn: null });
          }
        } */
      }

      if (
        new BigNumber(resultAmount || 0).isGreaterThan(
          new BigNumber(targetToken.raw_amount_hex_str || 0).div(
            10 ** targetToken.decimals,
          ),
        )
      ) {
        // Insufficient balance
        putScreenState({
          balanceError: t('page.sendToken.balanceError.insufficientBalance'),
        });
      } else {
        putScreenState({ balanceError: null });
      }

      if (
        changedValues?.amount === undefined &&
        coerceNumber(resultAmount) === 0
      ) {
        resultAmount = '';
      }

      const nextFormValues = {
        ...currentValues,
        to: currentValues.to,
        amount: resultAmount,
      };

      // await persistPageStateCache({
      //   values: nextFormValues,
      //   currentToken: targetToken,
      // });
      patchFormValues(nextFormValues);
      cacheAmountRef.current = resultAmount;
      if (!resultAmount && latestScreenState.showGasReserved) {
        putScreenState({ showGasReserved: false });
      }
      const aliasName = apiContact.getAliasName(currentValues.to.toLowerCase());
      if (aliasName) {
        putScreenState({
          showContactInfo: true,
          contactInfo: { address: currentValues.to, name: aliasName },
        });
      } else if (latestScreenState.contactInfo) {
        putScreenState({ contactInfo: null });
      }
    },
    [
      patchFormValues,
      // chainEnum,
      // gasPriceMap,
      // isNativeToken,
      getLatestFormValues,
      currentToken,
      t,
    ],
  );

  const [riskStore] = useState(createSendRiskStore);
  const forceSignTx = useStore(
    riskStore,
    state => !!state.decision?.forceSignTx,
  );
  const riskAtAuth = useRef<SendRiskDecision | null>(null);
  const getTransfer = useMemoizedFn(() => ({
    account: currentAccount,
    to: getLatestFormValues().to,
    token: getSendTokenScreenState().currentToken,
  }));
  const isCurrentTransfer = useMemoizedFn(
    (decision: SendRiskDecision) =>
      riskStore.getState().decision === decision &&
      decision.key === sendRiskKey(getTransfer()) &&
      getSendTokenScreenState().initialTokenReady,
  );

  const submitFormWithOptions = useMemoizedFn(
    async (options?: { forceConfirmation?: boolean }) => {
      const decision = getApprovedSend(riskStore, getTransfer());
      if (!decision || decision !== riskAtAuth.current) {
        return;
      }
      riskAtAuth.current = null;
      const values = {
        ...getLatestFormValues(),
        amount: formatSpeicalAmount(getLatestFormValues().amount),
      };

      try {
        await validationSchema.validate(values, { abortEarly: false });
      } catch (error) {
        if (__DEV__) {
          console.warn('[SendToken] submit validation failed', error);
        }
        return;
      }

      if (decision !== getApprovedSend(riskStore, getTransfer())) {
        return;
      }
      riskStore.setState({ acknowledged: null });
      handleSubmit({
        ...values,
        decision,
        isForceSignTx:
          decision.forceSignTx || options?.forceConfirmation === true,
      });
    },
  );
  const submitForm = useMemoizedFn(() => submitFormWithOptions());
  const submitFormForConfirmation = useMemoizedFn(() =>
    submitFormWithOptions({ forceConfirmation: true }),
  );

  useEffect(() => {
    if (!externalFormPatch.patch || !externalFormPatch.nonce) {
      return;
    }
    if (externalFormPatch.nonce === handledExternalFormPatchNonceRef.current) {
      return;
    }

    handledExternalFormPatchNonceRef.current = externalFormPatch.nonce;

    const nextPatch: Partial<FormSendToken> = {
      ...externalFormPatch.patch,
      ...(externalFormPatch.patch.amount !== undefined
        ? {
            amount: formatSpeicalAmount(externalFormPatch.patch.amount),
          }
        : {}),
    };

    handleFormValuesChange(nextPatch, {
      currentPartials: {
        ...getLatestFormValues(),
        ...nextPatch,
      },
    });
  }, [externalFormPatch, getLatestFormValues, handleFormValuesChange]);

  const directSignBtnRef = useRef<DirectSignBtnMethods>(null);
  const formValuesRef = useRef(
    new FormValuesOnSubmit<BridgeFormSnapshot>({
      comparers: {
        amount: createAmountComparer(),
      },
    }),
  );
  const saveCurrentFormValuesSnapshot = useMemoizedFn(() => {
    riskAtAuth.current = getApprovedSend(riskStore, getTransfer());
    formValuesRef.current.save({ amount: getLatestFormValues().amount || '' });
  });

  const handleFieldChange = useMemoizedFn(
    <T extends keyof FormSendToken>(
      f: T,
      value: FormSendToken[T],
      options?: {
        /** @description maybe bad practice? */
        __NO_TRIGGER_FORM_VALUESCHANGE_CALLBACK__?: boolean;
      },
    ) => {
      if (directSignBtnRef.current?.isAuthInProgress()) {
        return;
      }
      const nextVal = { ...getLatestFormValues(), [f]: value };
      formValuesRef.current.save({ amount: nextVal.amount });

      const { __NO_TRIGGER_FORM_VALUESCHANGE_CALLBACK__ = false } =
        options || {};
      if (!__NO_TRIGGER_FORM_VALUESCHANGE_CALLBACK__) {
        handleFormValuesChange({ [f]: value }, { currentPartials: nextVal });
      } else {
        patchFormValues({ [f]: value });
      }
    },
  );

  const prepareRef = useRef<Promise<Tx | void>>(undefined);
  const prepareCountRef = useRef(0);

  const invalidatePreparedTx = useCallback(() => {
    // Bump rather than reset: a reset lets the counter return to a value an
    // in-flight prepare still holds, so its stale tx would pass the
    // `ref === prepareCountRef.current` checks and get prefetched.
    prepareCountRef.current += 1;
    prepareRef.current = undefined;
  }, []);

  const prepareDirectSubmitMiniTx = useMemoizedFn(async (ref: number) => {
    const chain = findChain({
      serverId: currentToken.chain,
    })!;

    const { to, amount, messageDataForSendToEoa, messageDataForContractCall } =
      getLatestFormValues();
    if (!isPositiveSendAmount(amount)) {
      return;
    }
    const latestScreenState = getSendTokenScreenState();

    const params = getParams({
      to: to,
      amount: amount,
      messageDataForSendToEoa: messageDataForSendToEoa,
      messageDataForContractCall: messageDataForContractCall,
    });
    if (isNativeToken && !isEthereumNetwork(chain.id)) {
      // L2 has extra validation fee so we can not set gasLimit as 21000 when send native token
      const couldSpecifyIntrinsicGas =
        !CAN_NOT_SPECIFY_INTRINSIC_GAS_CHAINS.includes(chain.enum);
      const estimatedGas = getEstimatedNativeGas(chain);

      try {
        const code = await apiProvider.requestETHRpc(
          {
            method: 'eth_getCode',
            params: [to, 'latest'],
          },
          chain.serverId,
          currentAccount,
        );
        const notContract = !!code && (code === '0x' || code === '0x0');
        const gasLimit = resolveNativeTransferGasLimit({
          estimatedGas,
          needEstimateGas: needsNativeTransferGasEstimate(chain),
          couldSpecifyIntrinsicGas,
          isContract: !notContract,
        });

        // Keep gas unset while a required estimate is unavailable so the
        // transaction flow can calculate it instead of locking in 21000.
        if (gasLimit) {
          params.gas = intToHex(gasLimit);
        } else {
          delete params.gas;
        }
      } catch (e) {
        const gasLimit = resolveNativeTransferGasLimit({
          estimatedGas: chain.isTestnet ? 0 : estimatedGas,
          needEstimateGas: needsNativeTransferGasEstimate(chain),
          couldSpecifyIntrinsicGas,
        });
        if (gasLimit) {
          params.gas = intToHex(gasLimit);
        } else {
          delete params.gas;
        }
      }
      const reservedGasLimit = getReservedGasLimit(to);
      if (reservedGasLimit) {
        // Keep MAX's amount and gas limit paired.
        params.gas = intToHex(reservedGasLimit);
      }
      if (
        isShowMessageDataForToken &&
        (messageDataForContractCall || messageDataForSendToEoa)
      ) {
        delete params.gas;
      }
      if (latestScreenState.showGasReserved) {
        params.gasPrice = latestScreenState.selectedGasLevel?.price;
      }
    }

    if (
      ref === prepareCountRef.current &&
      isAccountSupportMiniApproval(currentAccount?.type || '') &&
      !chain.isTestnet
    ) {
      const res = await apiProvider.sendRequest(
        {
          data: {
            method: 'eth_sendTransaction',
            params: [params],
            $ctx: {
              ga: {
                category: 'Send',
                source: 'sendToken',
                toAddress,
                trigger: 'sendToken',
              },
            },
          },
          session: INTERNAL_REQUEST_SESSION,
          account: currentAccount,
        },
        true,
      );
      const tx = res.params?.[0];

      if (ref === prepareCountRef.current) {
        if (tx) {
          prefetchMiniSigner({
            txs: [tx],
            ga: {
              category: 'Send',
              source: 'sendToken',
              toAddress,
              trigger: 'sendToken',
            },
            checkGasFeeTooHigh: true,
            synGasHeaderInfo: true,
          });
          return tx as Tx;
        }
      }
    }
  });

  const [ignoreMiniSignGasFee, setIgnoreMiniSignGasFee] = useState(false);
  const handleIgnoreGasFeeChange = useCallback((b: boolean) => {
    setIgnoreMiniSignGasFee(b);
  }, []);

  /**
   * Run right after a send is signed, before any await. Until the amount is
   * cleared, the auto-prepare effect may build the sent amount again; once it
   * is cleared, the debounced amount still holds the old value for 300ms. Both
   * prefetch a tx the user never asked for, on the next nonce with the
   * just-sent tx replayed as pending, and its pre-exec fails as soon as that tx
   * is mined.
   */
  const stopPrefetchAfterSent = useMemoizedFn(() => {
    invalidatePreparedTx();
    setStableAmountValue('');
    handleFieldChange('amount', '');
  });

  const handleSubmit = useCallback(
    async ({
      to,
      amount,
      messageDataForSendToEoa,
      messageDataForContractCall,
      decision,
      isForceSignTx,
    }: FormSendToken & {
      decision: SendRiskDecision;
      isForceSignTx: boolean;
    }) => {
      if (
        !isCurrentTransfer(decision) ||
        getSendTokenScreenState().isEstimatingGas
      ) {
        return;
      }
      if (storeApiExpSettingData.getShouldBlockSubmitIfFormChangedOnAuth()) {
        const snapshot = formValuesRef.current.getSnapshot();

        if (!snapshot) {
          toast.info(i18next.t('page.bridge.formChangedAmount'));
          return;
        }

        // Check if amount changed during authentication
        const comparison = formValuesRef.current.compare({
          amount: amount || '',
        });

        // If amount changed during authentication, close modal and alert user
        if (comparison.isChanged) {
          formValuesRef.current.clear();
          Alert.alert(
            i18next.t('page.bridge.formChangedTitle') || 'Form Changed',
            i18next.t('page.bridge.formChangedAmount'),
            [{ text: i18next.t('global.ok') || 'OK' }],
          );
          return;
        }
      }

      // Clear snapshot after validation
      formValuesRef.current.clear();

      sendTokenEventsRef.current.emit(SendTokenEvents.ON_SEND);
      putScreenState({ isSubmitLoading: true });
      const latestScreenState = getSendTokenScreenState();
      const chain = findChain({
        serverId: currentToken.chain,
      })!;

      const params = getParams({
        to,
        amount,
        messageDataForSendToEoa,
        messageDataForContractCall,
      });
      const directSubmit =
        isAccountSupportMiniApproval(currentAccount?.type || '') &&
        !chain.isTestnet;
      if (
        isNativeToken &&
        !isEthereumNetwork(chain.id) &&
        (!directSubmit || isForceSignTx)
      ) {
        // L2 has extra validation fee so we can not set gasLimit as 21000 when send native token
        const couldSpecifyIntrinsicGas =
          !CAN_NOT_SPECIFY_INTRINSIC_GAS_CHAINS.includes(chain.enum);
        const estimatedGas = getEstimatedNativeGas(chain);

        try {
          const code = await apiProvider.requestETHRpc(
            {
              method: 'eth_getCode',
              params: [to, 'latest'],
            },
            chain.serverId,
            currentAccount,
          );
          const notContract = !!code && (code === '0x' || code === '0x0');
          const gasLimit = resolveNativeTransferGasLimit({
            estimatedGas,
            needEstimateGas: needsNativeTransferGasEstimate(chain),
            couldSpecifyIntrinsicGas,
            isContract: !notContract,
          });

          // Keep gas unset while a required estimate is unavailable so the
          // transaction flow can calculate it instead of locking in 21000.
          if (gasLimit) {
            params.gas = intToHex(gasLimit);
          } else {
            delete params.gas;
          }
        } catch (e) {
          const gasLimit = resolveNativeTransferGasLimit({
            estimatedGas: chain.isTestnet ? 0 : estimatedGas,
            needEstimateGas: needsNativeTransferGasEstimate(chain),
            couldSpecifyIntrinsicGas,
          });
          if (gasLimit) {
            params.gas = intToHex(gasLimit);
          } else {
            delete params.gas;
          }
        }
        const reservedGasLimit = getReservedGasLimit(to);
        if (reservedGasLimit) {
          // Keep MAX's amount and gas limit paired.
          params.gas = intToHex(reservedGasLimit);
        }
        if (
          isShowMessageDataForToken &&
          (messageDataForContractCall || messageDataForSendToEoa)
        ) {
          delete params.gas;
        }
        putScreenState({ isSubmitLoading: false });
        if (latestScreenState.showGasReserved) {
          params.gasPrice = latestScreenState.selectedGasLevel?.price;
        }
      }
      try {
        await setLastTimeSendToken(currentAccount!.address, currentToken);
        if (!isCurrentTransfer(decision)) {
          return;
        }
        if (
          !isForceSignTx &&
          isAccountSupportMiniApproval(currentAccount?.type || '') &&
          !chain.isTestnet
        ) {
          if (!prepareRef.current) {
            prepareCountRef.current++;
            putScreenState({ buildTxsCount: prepareCountRef.current });
            prepareRef.current = prepareDirectSubmitMiniTx(
              prepareCountRef.current,
            );
          }
          const tx = await prepareRef.current;
          if (tx && isCurrentTransfer(decision)) {
            if (
              isNativeToken &&
              isEthereumNetwork(chain.id) &&
              (transferKey(tx) !== transferKey(params) ||
                Number(tx.gas || 0) !== Number(params.gas || 0) ||
                (params.gasPrice != null &&
                  Number(params.gasPrice) !== Number(tx.gasPrice)))
            ) {
              prepareRef.current = undefined;
              toast.info(i18next.t('page.bridge.formChangedAmount'));
              return;
            }
            try {
              const res = await openDirect({
                txs: [tx],
                checkGasFeeTooHigh: true,
                ignoreGasFeeTooHigh: ignoreMiniSignGasFee || false,
                ga: {
                  category: 'Send',
                  source: 'sendToken',
                  toAddress,
                  trigger: 'sendToken',
                },
              });
              stopPrefetchAfterSent();

              await persistSendTxHistory({
                token: currentToken,
                amount: Number(amount),
                to,
                from: currentAccount?.address!,
                chainId: chain.id,
                hash: last(res) || '',
                address: currentAccount?.address!,
                status: 'pending',
                createdAt: Date.now(),
              });

              runFetchPendingCount();
              runFetchLocalPendingTx();
              sendTokenEventsRef.current.emit(
                SendTokenEvents.ON_SIGNED_SUCCESS,
                { hash: last(res) || '' },
              );
            } catch (error: any) {
              console.log('sendToken mini sign error', error);
              if (error === MINI_SIGN_ERROR.USER_CANCELLED) {
              } else if (
                [
                  MINI_SIGN_ERROR.GAS_FEE_TOO_HIGH,
                  MINI_SIGN_ERROR.CANT_PROCESS,
                ].includes(error)
              ) {
                if (error === MINI_SIGN_ERROR.CANT_PROCESS) {
                  prepareCountRef.current++;
                  putScreenState({ buildTxsCount: prepareCountRef.current });
                  prefetchMiniSigner({ txs: [] });
                  prepareRef.current = prepareDirectSubmitMiniTx(
                    prepareCountRef.current,
                  );
                }

                return;
              } else {
                handleSubmit({
                  to,
                  amount,
                  messageDataForSendToEoa,
                  messageDataForContractCall,
                  decision,
                  isForceSignTx: true,
                });
                return;
              }

              prepareCountRef.current++;
              putScreenState({ buildTxsCount: prepareCountRef.current });
              prepareRef.current = prepareDirectSubmitMiniTx(
                prepareCountRef.current,
              );
            }
          }

          return;
        } else {
          await apiProvider
            .sendRequest({
              data: {
                method: 'eth_sendTransaction',
                params: [params],
                $ctx: {
                  ga: {
                    category: 'Send',
                    source: 'sendToken',
                    toAddress,
                    // trigger: filterRbiSource('sendToken', rbisource) && rbisource, // mark source module of `sendToken`
                    trigger: 'sendToken',
                  },
                },
              },
              session: INTERNAL_REQUEST_SESSION,
              account: currentAccount,
            })
            .then(async resp => {
              const hash = resp as string;
              console.debug('hash', hash);
              stopPrefetchAfterSent();
              if (currentAccount?.type !== KEYRING_CLASS.GNOSIS) {
                await persistSendTxHistory({
                  token: currentToken,
                  amount: Number(amount),
                  to,
                  from: currentAccount?.address!,
                  chainId: chain.id,
                  hash,
                  address: currentAccount?.address!,
                  status: 'pending',
                  createdAt: Date.now(),
                });
              }

              runFetchPendingCount();
              runFetchLocalPendingTx();
              sendTokenEventsRef.current.emit(
                SendTokenEvents.ON_SIGNED_SUCCESS,
                { hash },
              );
            })
            .catch(err => {
              console.error(err);
              // toast.info(err.message);
            });
        }
      } catch (e: any) {
        Alert.alert(e.message);
        console.error(e);
      } finally {
        putScreenState({ isSubmitLoading: false });
      }
    },
    [
      ignoreMiniSignGasFee,
      isCurrentTransfer,
      prefetchMiniSigner,

      currentToken,
      getParams,
      currentAccount,
      isNativeToken,
      isShowMessageDataForToken,
      prepareDirectSubmitMiniTx,
      getEstimatedNativeGas,
      getReservedGasLimit,
      openDirect,
      persistSendTxHistory,
      runFetchPendingCount,
      runFetchLocalPendingTx,
      stopPrefetchAfterSent,
      toAddress,
    ],
  );

  // useEffect(() => {
  //   toAddress && handleFieldChange('to', toAddress);
  //   // eslint-disable-next-line react-hooks/exhaustive-deps
  // }, [toAddress]);

  const estimateGasOnChain = useCallback(
    async (input?: {
      chainItem?: Chain | null;
      tokenItem?: TokenItem;
      currentAddress?: string;
      shouldCommit?: () => boolean;
    }) => {
      const result = { gasNumber: 0 };
      const requestId = ++gasEstimateRequestRef.current;
      const estimateKey = getGasEstimateKey(input);
      const latestChainToken = getSendChainToken();
      const {
        chainItem: lastestChainItem = latestChainToken.chainItem,
        tokenItem = latestChainToken.currentToken,
        currentAddress = currentAccount?.address,
      } = input || {};

      const doReturn = (gasNumber: number) => {
        result.gasNumber = gasNumber;
        if (
          (!input?.shouldCommit || input.shouldCommit()) &&
          (!lastestChainItem?.isTestnet ||
            (requestId === gasEstimateRequestRef.current &&
              estimateKey === getGasEstimateKey()))
        ) {
          if (lastestChainItem?.isTestnet) {
            customGasEstimateRef.current = { key: estimateKey, gasNumber };
          }
          putScreenState({ estimatedGas: gasNumber });
        }
        return result;
      };

      if (!lastestChainItem) {
        return doReturn(0);
      }
      // The signing flow estimates the actual Ethereum transfer. Refreshing
      // the balance must not replace a verified MAX reservation.
      if (isEthereumNetwork(lastestChainItem.id)) return result;
      if (!needsNativeTransferGasEstimate(lastestChainItem)) {
        return doReturn(DEFAULT_NATIVE_TRANSFER_GAS_LIMIT);
      }
      if (!currentAddress) {
        return doReturn(
          lastestChainItem.isTestnet ? 0 : DEFAULT_NATIVE_TRANSFER_GAS_LIMIT,
        );
      }
      if (lastestChainItem.serverId !== tokenItem.chain) {
        return result;
      }

      const to = getLatestFormValues().to;
      if (
        lastestChainItem.isTestnet &&
        (tokenItem.id !== lastestChainItem.nativeTokenAddress ||
          !isValidAddress(to))
      ) {
        return doReturn(0);
      }
      const gasNumber = await estimateNativeTransferGas({
        chain: lastestChainItem,
        from: currentAddress,
        to: to && isValidAddress(to) ? to : zeroAddress(),
        estimateGas: tx =>
          apiProvider.requestETHRpc<string>(
            { method: 'eth_estimateGas', params: [tx] },
            lastestChainItem.serverId,
            currentAccount,
          ),
      });
      return doReturn(gasNumber);
    },
    [currentAccount, getLatestFormValues, getGasEstimateKey],
  );

  const loadCurrentToken = useMemoizedFn(
    async (
      id: string,
      chainId: string,
      currentAddress: string,
      disableBalanceCheck?: boolean,
      shouldCommit?: () => boolean,
    ) => {
      const balanceLoadedKey = makeBalanceLoadKey(chainId, currentAddress, id);
      const chain = findChain({
        serverId: chainId,
      });
      const result: TokenItem | null = await getTokenRealtime(
        chainId,
        currentAddress,
        id,
      );
      if (shouldCommit && !shouldCommit()) {
        return null;
      }
      if (result) {
        const { isEstimatingGas, showGasReserved } = getSendTokenScreenState();
        // Once MAX has reserved gas, keep that limit paired with its amount.
        // A balance refresh must not replace it with another estimate.
        if (!chain?.isTestnet || (!isEstimatingGas && !showGasReserved)) {
          void estimateGasOnChain({
            chainItem: chain,
            tokenItem: result,
            currentAddress,
            shouldCommit,
          });
        }
        putChainToken({ currentToken: { ...result, tokenId: id } });
      }
      putScreenState({
        isLoading: false,
        showBalanceLoading: false,
        balanceLoadedKey,
      });

      if (
        !disableBalanceCheck &&
        new BigNumber(getLatestFormValues().amount || 0).isGreaterThan(
          new BigNumber(result?.raw_amount_hex_str || 0).div(
            10 ** (result?.decimals || 0),
          ),
        )
      ) {
        // Insufficient balance
        putScreenState({
          balanceError: t('page.sendToken.balanceError.insufficientBalance'),
        });
      } else {
        putScreenState({ balanceError: null });
      }

      return result;
    },
  );

  const onGasChange = useCallback(
    ({
      gasLevel,
      updateTokenAmount = true,
      gasLimit = MINIMUM_GAS_LIMIT,
    }: {
      gasLevel: GasLevel;
      updateTokenAmount?: boolean;
      gasLimit?: number;
    }) => {
      const nextPartials = {} as Partial<SendScreenState>;
      nextPartials.selectedGasLevel = gasLevel;
      const gasTokenAmount = new BigNumber(gasLevel.price)
        .times(gasLimit)
        .div(1e18);
      nextPartials.tokenAmountForGas = gasTokenAmount.toFixed();
      putScreenState(nextPartials);

      if (updateTokenAmount && currentToken) {
        const diffValue = new BigNumber(currentToken.raw_amount_hex_str || 0)
          .div(10 ** currentToken.decimals)
          .minus(gasTokenAmount);

        if (diffValue.lt(0)) {
          putScreenState({ showGasReserved: false });
        }
        const amount = diffValue.gt(0) ? diffValue.toFixed() : '0';
        handleFieldChange('amount', amount, {
          __NO_TRIGGER_FORM_VALUESCHANGE_CALLBACK__: true,
        });
      }

      return gasTokenAmount;
    },
    [currentToken, handleFieldChange],
  );

  const scrollViewRef = useRef<KeyboardAwareScrollView | null>(null);
  const scrollToBottom = useCallback(() => {
    // Gas and footer updates must not override the focused input's position.
    if (!Keyboard.isVisible()) {
      scrollViewRef.current?.scrollToEnd(true);
    }
  }, []);
  const reloadTxRefreshPausedRef = useRef(false);
  const setReloadTxRefreshPaused = useCallback((paused: boolean) => {
    reloadTxRefreshPausedRef.current = paused;
  }, []);
  const handleMaxInfoChanged = useCallback(
    async (input?: { gasLevel: GasLevel }) => {
      if (!currentAccount) {
        return;
      }

      const latestScreenState = getSendTokenScreenState();
      if (latestScreenState.isLoading) {
        return;
      }
      if (latestScreenState.isEstimatingGas) {
        return;
      }

      const formSnapshot = getLatestFormValues();
      const estimateKey = getGasEstimateKey();
      const isCurrent = () =>
        estimateKey === getGasEstimateKey() &&
        isEqual(formSnapshot, getLatestFormValues()) &&
        currentToken.raw_amount_hex_str ===
          getSendChainToken().currentToken.raw_amount_hex_str;
      const tokenBalance = new BigNumber(
        currentToken.raw_amount_hex_str || 0,
      ).div(10 ** currentToken.decimals);
      let amount = tokenBalance.toFixed();
      const to = formSnapshot.to;
      const couldReserveGas = isNativeToken && !latestScreenState.isGnosisSafe;

      putScreenState({ isEstimatingGas: true });
      try {
        const gasLevel =
          input?.gasLevel ||
          latestScreenState.selectedGasLevel ||
          (await loadGasListAndResolve()).instantGasLevel;
        if (!isCurrent()) {
          return;
        }
        const hasUsableGasPrice =
          !!gasLevel && Number.isFinite(gasLevel.price) && gasLevel.price >= 0;
        if (couldReserveGas && chainItem && isEthereumNetwork(chainItem.id)) {
          reservedTransfer.current = null;
          putScreenState({ showGasReserved: false, reservedGas: null });
          if (!gasLevel || !hasUsableGasPrice || !isValidAddress(to)) {
            toast.info(i18next.t('page.signTx.failToFetchGasCost'));
            return;
          }
          const tx = getParams(formSnapshot);
          const result = await estimateMaxTransfer({
            balance: currentToken.raw_amount_hex_str || '0',
            gasPrice: gasLevel.price,
            shouldBuffer: async () => {
              if (tx.data) return true;
              const code = await apiProvider.requestETHRpc<string>(
                { method: 'eth_getCode', params: [to, 'latest'] },
                chainItem.serverId,
                currentAccount,
              );
              return code !== '0x' && code !== '0x0';
            },
            estimate: value =>
              apiProvider.requestETHRpc<string>(
                {
                  method: 'eth_estimateGas',
                  params: [
                    {
                      from: tx.from,
                      to,
                      data: tx.data || '0x',
                      value,
                      gasPrice: '0x0',
                    },
                  ],
                },
                chainItem.serverId,
                currentAccount,
              ),
          });
          if (!isCurrent()) return;
          if (!result) {
            toast.info(i18next.t('page.signTx.failToFetchGasCost'));
            return;
          }
          amount = new BigNumber(result.value)
            .shiftedBy(-currentToken.decimals)
            .toFixed();
          reservedTransfer.current = {
            key: transferKey({ ...tx, value: result.value }),
            gas: intToHex(result.gasLimit),
            gasPrice: gasLevel.price,
          };
          putScreenState({
            estimatedGas: result.gasLimit,
            showGasReserved: result.value !== '0x0',
          });
          onGasChange({
            gasLevel,
            updateTokenAmount: false,
            gasLimit: result.gasLimit,
          });
        } else if (couldReserveGas && gasLevel && hasUsableGasPrice) {
          putScreenState({ showGasReserved: true, reservedGas: null });
          const chainServerId = chainItem?.serverId;
          const [{ gasNumber: baseGasNumber }, codeRecipientGas] =
            await Promise.all([
              estimateGasOnChain({
                chainItem,
                tokenItem: currentToken,
                shouldCommit: isCurrent,
              }),
              chainServerId && to && isValidAddress(to)
                ? estimateCodeRecipientTransferGas({
                    from: currentAccount.address,
                    to,
                    getCode: address =>
                      apiProvider.requestETHRpc<string>(
                        { method: 'eth_getCode', params: [address, 'latest'] },
                        chainServerId,
                        currentAccount,
                      ),
                    estimateGas: tx =>
                      apiProvider.requestETHRpc<string>(
                        { method: 'eth_estimateGas', params: [tx] },
                        chainServerId,
                        currentAccount,
                      ),
                  })
                : 0,
            ]);
          if (!isCurrent()) {
            return;
          }
          let gasNumber = baseGasNumber;
          if (gasNumber > 0 && codeRecipientGas > 0) {
            gasNumber = Math.max(gasNumber, codeRecipientGas);
            putScreenState({ reservedGas: { to, gasLimit: gasNumber } });
          }
          if (gasNumber > 0) {
            let gasTokenAmount = onGasChange({
              gasLevel,
              updateTokenAmount: false,
              gasLimit: gasNumber,
            });
            if (
              chainItem &&
              CAN_ESTIMATE_L1_FEE_CHAINS.includes(chainItem.enum)
            ) {
              const l1GasFee = await apiProvider.fetchEstimatedL1Fee(
                {
                  txParams: {
                    chainId: chainItem.id,
                    from: currentAccount.address,
                    to: to && isValidAddress(to) ? to : zeroAddress(),
                    value: currentToken.raw_amount_hex_str,
                    gas: intToHex(DEFAULT_NATIVE_TRANSFER_GAS_LIMIT),
                    gasPrice: `0x${new BigNumber(gasLevel.price).toString(16)}`,
                    data: '0x',
                  },
                  account: currentAccount,
                },
                chainItem.enum,
              );
              gasTokenAmount = gasTokenAmount
                .plus(new BigNumber(l1GasFee).div(1e18))
                .times(1.1);
            }
            if (!isCurrent()) {
              return;
            }
            const tokenForSend = tokenBalance.minus(gasTokenAmount);
            amount = tokenForSend.gt(0) ? tokenForSend.toFixed() : '0';
            if (tokenForSend.lt(0)) {
              putScreenState({ showGasReserved: false });
            }
          } else {
            // Custom networks may not support the gas probe (or expose no
            // usable gas price). MAX must still fill the balance like the
            // online build; the submit-time gas check reports real failures.
            putScreenState({ showGasReserved: false });
            amount = tokenBalance.toFixed();
          }
        }
        if (isCurrent()) {
          patchFormValues({ ...getLatestFormValues(), amount });
        }
      } catch (error) {
        if (isCurrent()) {
          putScreenState({ showGasReserved: false });
          toast.info(i18next.t('page.signTx.failToFetchGasCost'));
        }
      } finally {
        putScreenState({ isEstimatingGas: false });
      }
    },
    [
      currentAccount,
      currentToken,
      getLatestFormValues,
      getGasEstimateKey,
      getParams,
      loadGasListAndResolve,
      isNativeToken,
      patchFormValues,

      estimateGasOnChain,
      chainItem,
      onGasChange,
    ],
  );
  const handleGasLevelChanged = useMemoizedFn(async (gl?: GasLevel | null) => {
    let gasLevel = gl
      ? gl
      : await loadGasListAndResolve().then(
          result => result.normalGasLevel || result.instantGasLevel,
        );

    if (gasLevel) {
      putScreenState({ reserveGasOpen: false, selectedGasLevel: gasLevel });
      handleMaxInfoChanged({ gasLevel });
    } else {
      putScreenState({ reserveGasOpen: false });
    }
  });

  const handleSlider100 = useMemoizedFn(async () => {
    const latestScreenState = getSendTokenScreenState();
    const couldReserveGas = isNativeToken && !latestScreenState.isGnosisSafe;
    if (currentToken && couldReserveGas) {
      if (chainItem?.isTestnet || isEthereumNetwork(chainItem?.id)) {
        const gasLevel = latestScreenState.gasList?.find(
          e => e.level === 'fast',
        );
        await handleMaxInfoChanged(gasLevel ? { gasLevel } : undefined);
        return;
      }
      if (latestScreenState.gasList) {
        const gasLevel = latestScreenState.gasList.find(
          e => e.level === 'fast',
        );
        if (gasLevel) {
          putScreenState({ selectedGasLevel: gasLevel });
          handleMaxInfoChanged({ gasLevel });
        } else {
          patchFormValues({ amount: tokenAmountBn(currentToken).toString(10) });
        }
      } else {
        patchFormValues({ amount: tokenAmountBn(currentToken).toString(10) });
      }
    } else {
      patchFormValues({ amount: tokenAmountBn(currentToken).toString(10) });
    }
  });

  const handleClickMaxButton = useMemoizedFn(async () => {
    putScreenState(prev => ({ ...prev, clickedMax: true }));

    handleSlider100();
    // if (couldReserveGas) {
    //   putScreenState({ reserveGasOpen: true });
    // } else {
    //   handleMaxInfoChanged();
    // }

    setTimeout(() => {
      scrollToBottom();
    }, 300);
  });

  const { onChangeSlider, setSlider, isDraggingSlider, setIsDraggingSlider } =
    useSwapBridgeSlider({
      setAmount: (amount: string) => {
        patchFormValues({ amount });
      },
      fromToken: currentToken,
      handleSlider100: handleSlider100,
      currentAmount: formValues.amount,
    });

  const handleCurrentTokenChange = useMemoizedFn(async (token: TokenItem) => {
    if (getSendTokenScreenState().showGasReserved) {
      putScreenState({ showGasReserved: false });
    }
    if (!currentAccount) {
      console.error('[handleCurrentTokenChange] no currentAccount');
    }
    const newToken =
      token.id !== currentToken.id || token.chain !== currentToken.chain;
    if (newToken) {
      patchFormValues({
        amount: '',
      });
      setSlider(0);
      setIsDraggingSlider(false);
    }
    const nextChainItem = findChainByServerID(token.chain);
    putChainToken({
      chainEnum: nextChainItem?.enum ?? CHAINS_ENUM.ETH,
      currentToken: token,
    });
    putScreenState({
      estimatedGas: 0,
    });

    // await persistPageStateCache({ currentToken: token });

    putScreenState({
      balanceError: null,
      balanceWarn: null,
    });
    if (currentAccount) {
      apiSendToken.markBalanceLoading({
        tokenId: token.id,
        chainId: token.chain,
        currentAddress: currentAccount.address,
      });
    }

    if (currentAccount) {
      await loadCurrentToken(
        token.id,
        token.chain,
        currentAccount.address,
        newToken,
      );
    }
  });

  const checkCexSupport = useMemoizedFn(async (token: TokenItem) => {
    const { reason } = disableItemCheck?.(token) || {};
    const confirmCallback = () => {
      if (!isForMultipleAddress) {
        handleCurrentTokenChange(token);
      } else {
        const { accountSwitchTo } = switchAccountOnSelectedToken({
          token,
          currentAccount,
        });
        if (!accountSwitchTo) {
          handleCurrentTokenChange(token);
        } else {
          const currChainItem = findChainByServerID(token.chain);
          naviReplace(RootNames.StackTransaction, {
            screen: RootNames.Send,
            params: {
              ...(multiNavParams || {}),
              chainEnum: currChainItem?.enum,
              tokenId: token.id,
            },
          });
        }
      }
    };
    if (toAddress && reason) {
      Alert.alert(reason, '', [
        {
          text: t('page.sendToken.noSupportBtns.cancel'),
          style: 'cancel',
        },
        {
          text: t('page.sendToken.noSupportBtns.confirm'),
          onPress: confirmCallback,
        },
      ]);
      return;
    }
    confirmCallback();
  });

  const handleChainChanged = useCallback(
    async (val: CHAINS_ENUM) => {
      putScreenState(prev => ({ ...prev, clickedMax: false }));
      // fallback to eth, but we don't expect this to happen
      const chain = findChainByEnum(val, { fallback: true })!;
      const defaultToken = {
        ...getChainDefaultToken(val),
        cex_ids: [],
      } as TokenItem;

      putChainToken({
        chainEnum: val,
        currentToken: defaultToken,
      });
      putScreenState({ estimatedGas: 0 });

      let nextToken: TokenItem | null = null;
      try {
        if (currentAccount?.address) {
          nextToken = await loadCurrentToken(
            defaultToken.id,
            chain.serverId,
            currentAccount?.address,
          );
        }
      } catch (error) {
        console.error(error);
      }

      patchFormValues({
        amount: '',
      });
      setSlider(0);
      setIsDraggingSlider(false);
      putScreenState({ showGasReserved: false });
      handleFormValuesChange(
        { amount: '' },
        {
          currentPartials: { amount: '' },
          ...(nextToken && { token: nextToken }),
        },
      );
    },
    [
      patchFormValues,
      handleFormValuesChange,
      loadCurrentToken,
      currentAccount?.address,
      setSlider,
      setIsDraggingSlider,
    ],
  );

  const computed = useMemo(() => {
    return {
      canDirectSign:
        !forceSignTx &&
        isAccountSupportMiniApproval(currentAccount?.type || '') &&
        !chainItem?.isTestnet,
    };
  }, [currentAccount?.type, chainItem?.isTestnet, forceSignTx]);

  const resetFormValues = useCallback(() => {
    cacheAmountRef.current = DFLT_SEND_STATE.cacheAmount;
    setCommittedFormValues({ ...DF_SEND_TOKEN_FORM });
  }, [setCommittedFormValues]);

  const refreshCurrentTokenBalance = useMemoizedFn(
    async (shouldCommit?: () => boolean) => {
      if (shouldCommit && !shouldCommit()) {
        return;
      }
      if (!currentAccount?.address) {
        return;
      }

      putScreenState({
        balanceError: null,
        balanceWarn: null,
      });
      markBalanceLoading({
        tokenId: currentToken.id,
        chainId: currentToken.chain,
        currentAddress: currentAccount.address,
      });

      try {
        await loadCurrentToken(
          currentToken.id,
          currentToken.chain,
          currentAccount.address,
          false,
          shouldCommit,
        );
      } catch (error) {
        console.error('SendScreen refresh current token error', error);
      }
    },
  );

  // A prepared MiniSign transaction cannot cross a change of transfer.
  React.useLayoutEffect(() => {
    invalidatePreparedTx();
  }, [
    currentAccount?.address,
    currentAccount?.type,
    currentAccount?.brandName,
    currentToken.chain,
    currentToken.id,
    formValues.to,
    forceSignTx,
    invalidatePreparedTx,
  ]);

  const resetAfterSignedSuccess = useCallback(() => {
    invalidatePreparedTx();
    closeMiniSigner();
    resetGasStore();
    formValuesRef.current.clear();
    setSlider(0);
    setIsDraggingSlider(false);

    handleFormValuesChange(
      {
        amount: '',
        messageDataForSendToEoa: '',
        messageDataForContractCall: '',
      },
      {
        currentPartials: {
          ...getLatestFormValues(),
          amount: '',
          messageDataForSendToEoa: '',
          messageDataForContractCall: '',
        },
      },
    );

    putScreenState(prev => ({
      ...prev,
      ...DFLT_SEND_SUCCESS_RESET_STATE,
    }));
  }, [
    invalidatePreparedTx,
    closeMiniSigner,
    resetGasStore,
    formValuesRef,
    setSlider,
    setIsDraggingSlider,
    handleFormValuesChange,
    getLatestFormValues,
  ]);

  useEffect(() => {
    const disposeRets = [] as Function[];
    subscribeEvent(
      sendTokenEventsRef.current,
      SendTokenEvents.ON_SIGNED_SUCCESS,
      () => {
        resetAfterSignedSuccess();
        refreshCurrentTokenBalance();
      },
      { disposeRets },
    );

    return () => {
      disposeRets.forEach(dispose => dispose());
    };
  }, [refreshCurrentTokenBalance, resetAfterSignedSuccess]);

  useEffect(() => {
    if (!isFocused || !currentAccount?.address) {
      return;
    }

    let delayedRefreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshOnTxReload = (payload?: { addressList?: string[] }) => {
      if (reloadTxRefreshPausedRef.current || isGasAccountDepositFlowActive()) {
        return;
      }

      const addressList = payload?.addressList;
      if (
        addressList?.length &&
        !addressList.some(address =>
          addressUtils.isSameAddress(address, currentAccount.address),
        )
      ) {
        return;
      }

      refreshCurrentTokenBalance();
      if (delayedRefreshTimer) {
        clearTimeout(delayedRefreshTimer);
      }
      delayedRefreshTimer = setTimeout(() => {
        refreshCurrentTokenBalance();
      }, 5000);
    };

    eventBus.addListener(EVENTS.RELOAD_TX, refreshOnTxReload);

    return () => {
      eventBus.removeListener(EVENTS.RELOAD_TX, refreshOnTxReload);
      if (delayedRefreshTimer) {
        clearTimeout(delayedRefreshTimer);
      }
    };
  }, [currentAccount?.address, isFocused, refreshCurrentTokenBalance]);

  useEffect(() => {
    if (
      isFocused &&
      screenState.initialTokenIdentityReady &&
      isAccountSupportMiniApproval(currentAccount?.type || '') &&
      !chainItem?.isTestnet
    ) {
      const task = InteractionManager.runAfterInteractions(() => {
        prefetchMiniSigner({
          txs: [],
        });
      });

      return () => {
        task.cancel();
      };
    }
  }, [
    isFocused,
    prefetchMiniSigner,
    chainItem?.id,
    // formValues.to,
    stableAmountValue,
    // formValues.messageDataForSendToEoa,
    // formValues.messageDataForContractCall,
    currentAccount?.type,
    chainItem?.isTestnet,
    toAddress,
    currentAccount?.address,
    screenState.initialTokenIdentityReady,
  ]);

  const canPrepareDirectSubmit =
    !forceSignTx &&
    isValidAddress(formValues.to) &&
    !screenState.balanceError &&
    new BigNumber(stableAmountValue || 0).gt(0) &&
    !screenState.isLoading;

  useEffect(() => {
    if (
      isFocused &&
      isAccountSupportMiniApproval(currentAccount?.type || '') &&
      !chainItem?.isTestnet &&
      canPrepareDirectSubmit &&
      formValues.to &&
      isSendAmountSettledForPrefetch({
        latestAmount: getLatestFormValues().amount,
        stableAmount: stableAmountValue,
      })
    ) {
      prepareCountRef.current += 1;
      putScreenState({ buildTxsCount: prepareCountRef.current });
      prepareRef.current = prepareDirectSubmitMiniTx(prepareCountRef.current);
    }
  }, [
    isFocused,
    chainItem?.id,
    chainItem?.isTestnet,
    canPrepareDirectSubmit,
    currentToken.chain,
    currentToken.id,
    currentAccount?.brandName,
    formValues.to,
    stableAmountValue,
    formValues.messageDataForSendToEoa,
    formValues.messageDataForContractCall,
    currentAccount?.type,
    currentAccount?.address,
    screenState.estimatedGas,
    prepareDirectSubmitMiniTx,
    getLatestFormValues,
  ]);

  const svBottomAreaHeight = useSharedValue(0);
  useAnimatedReaction(
    () => {
      return svBottomAreaHeight.value;
    },
    (cur, prev) => {
      if (cur !== prev) {
        runOnJS(scrollToBottom)();
      }
    },
  );
  const onBottomAreaLayout = useCallback(
    (event: LayoutChangeEvent) => {
      'worklet';
      svBottomAreaHeight.value = event.nativeEvent.layout.height;
    },
    [svBottomAreaHeight],
  );

  return {
    chainEnum,
    chainItem,
    handleChainChanged,

    currentToken,
    loadCurrentToken,
    refreshCurrentTokenBalance,
    checkCexSupport,
    handleCurrentTokenChange,

    directSignBtnRef,
    formValuesRef,
    formValuesStore: formValuesStoreRef.current,
    riskStore,
    saveCurrentFormValuesSnapshot,

    handleGasLevelChanged,
    handleClickMaxButton,
    handleIgnoreGasFeeChange,
    setReloadTxRefreshPaused,
    onBottomAreaLayout,
    scrollViewRef,
    svBottomAreaHeight,
    scrollToBottom,

    onChangeSlider,
    setSlider,

    sendTokenEvents: sendTokenEventsRef.current,
    submitForm,
    submitFormForConfirmation,
    formValues,
    resetFormValues,
    handleFieldChange,
    patchFormValues,
    handleFormValuesChange,

    computed,
    miniSignInstance,
  };
}
type InternalContext = {
  computed: {
    account: Account | null;
    fromAddress: string;
    chainItem: Chain | null;
    currentToken: TokenItem | null;
    currentTokenBalance: string;
    whitelistEnabled: boolean;
    canDirectSign: boolean;
    toAccount: SendRecipientDerivedState['toAccount'];
    toAddressIsCex: boolean;
    toAddressInContactBook: boolean;
    toAddressPositiveTips:
      | SendRecipientDerivedState['toAddressPositiveTips']
      | null;
    toAddrCex: SendRecipientDerivedState['toAddrCex'];
  };

  sendTokenEvents: EventEmitter;
  scrollViewRef: React.MutableRefObject<KeyboardAwareScrollView | null>;
  svBottomAreaHeight: SharedValue<number> | number;
  fns: {
    // putScreenState: (
    //   patch:
    //     | Partial<SendScreenState>
    //     | ((prev: SendScreenState) => Partial<SendScreenState>),
    // ) => void;
    fetchContactAccounts: () => void;
    disableItemCheck: ITokenCheck;
  };
  directSignBtnRef: React.RefObject<DirectSignBtnMethods | null>;
  formValuesRef: React.MutableRefObject<FormValuesOnSubmit<BridgeFormSnapshot>>;
  formValuesStore: SendTokenFormValuesStore;
  riskStore: ReturnType<typeof createSendRiskStore>;
  callbacks: {
    handleCurrentTokenChange: (token: TokenItem) => void;
    checkCexSupport: (token: TokenItem) => void;
    submitForm: () => void;
    submitFormForConfirmation: () => void;
    handleFieldChange: <T extends keyof FormSendToken>(
      f: T,
      value: FormSendToken[T],
    ) => void;
    handleGasLevelChanged: (gl?: GasLevel | null) => Promise<void> | void;
    handleClickMaxButton: () => Promise<void> | void;
    handleIgnoreGasFeeChange: (b: boolean) => void;
    saveCurrentFormValuesSnapshot: () => void;
    setReloadTxRefreshPaused: (paused: boolean) => void;
    // onGasChange: (input: {
    //   gasLevel: GasLevel;
    //   updateTokenAmount?: boolean;
    //   gasLimit?: number;
    // }) => void;
    // onFormValuesChange: (changedValues: Partial<FormSendToken>) => void;
    onChangeSlider: (v: number, syncAmount?: boolean) => void;
    setSlider: (v: number) => void;
    onBottomAreaLayout: (layout: LayoutChangeEvent) => void;
    onGasInfoDebouncedLoaded: () => void;
    // isAuthInProgress?: () => boolean;
  };
};
const DEFAULT_SEND_TOKEN_INTERNAL_CONTEXT: InternalContext = {
  computed: {
    account: null,
    fromAddress: '',
    chainItem: null,
    currentToken: null,
    currentTokenBalance: '',
    whitelistEnabled: false,
    toAccount: null,
    toAddressIsCex: false,
    toAddressInContactBook: false,
    toAddressPositiveTips: null,
    canDirectSign: false,

    toAddrCex: null,
  },

  sendTokenEvents: null as any,
  scrollViewRef: { current: null },
  svBottomAreaHeight: 0,
  fns: {
    // putScreenState: () => { },
    fetchContactAccounts: () => {},
    disableItemCheck: () => ({
      disable: false,
      reason: '',
      simpleReason: '',
    }),
  },
  directSignBtnRef: React.createRef<DirectSignBtnMethods>(),
  formValuesRef: { current: null } as any,
  formValuesStore: defaultSendTokenFormValuesStore,
  riskStore: createSendRiskStore(),
  callbacks: {
    handleCurrentTokenChange: () => {},
    checkCexSupport: () => {},
    submitForm: () => {},
    submitFormForConfirmation: () => {},
    handleFieldChange: () => {},
    handleGasLevelChanged: () => {},
    handleClickMaxButton: () => {},
    handleIgnoreGasFeeChange: () => {},
    saveCurrentFormValuesSnapshot: () => {},
    setReloadTxRefreshPaused: () => {},
    onChangeSlider: () => {},
    setSlider: () => {},
    onBottomAreaLayout: () => {},
    onGasInfoDebouncedLoaded: () => {},
    // isAuthInProgress: () => false,
  },
};

const createSendTokenInternalStore = (initialState: InternalContext) =>
  createStore<InternalContext>()(
    zMutative<InternalContext>(() => initialState),
  );

type SendTokenInternalStore = ReturnType<typeof createSendTokenInternalStore>;

const defaultSendTokenInternalStore = createSendTokenInternalStore(
  DEFAULT_SEND_TOKEN_INTERNAL_CONTEXT,
);

const SendTokenInternalStoreContext =
  React.createContext<SendTokenInternalStore | null>(null);

export function SendTokenInternalContextProvider({
  value,
  children,
}: React.PropsWithChildren<{ value: InternalContext }>) {
  const storeRef = React.useRef<SendTokenInternalStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = createSendTokenInternalStore(value);
  }

  React.useLayoutEffect(() => {
    const store = storeRef.current;
    if (!store) {
      return;
    }
    const prev = store.getState();
    store.setState(
      {
        ...value,
        computed: {
          ...value.computed,
          whitelistEnabled: prev.computed.whitelistEnabled,
          toAccount: prev.computed.toAccount,
          toAddressIsCex: prev.computed.toAddressIsCex,
          toAddressInContactBook: prev.computed.toAddressInContactBook,
          toAddressPositiveTips: prev.computed.toAddressPositiveTips,
          toAddrCex: prev.computed.toAddrCex,
        },
        fns: {
          ...value.fns,
          fetchContactAccounts: prev.fns.fetchContactAccounts,
        },
      },
      true,
    );
  }, [value]);

  return React.createElement(
    SendTokenInternalStoreContext.Provider,
    { value: storeRef.current },
    children,
  );
}

function useSendTokenInternalStoreApi() {
  return (
    React.useContext(SendTokenInternalStoreContext) ||
    defaultSendTokenInternalStore
  );
}

export function useSendTokenInternalSelector<T>(
  selector: (ctx: InternalContext) => T,
) {
  const store = useSendTokenInternalStoreApi();
  return useStore(store, selector);
}

export function useSendTokenInternalShallowSelector<T>(
  selector: (ctx: InternalContext) => T,
) {
  const store = useSendTokenInternalStoreApi();
  const shallowSelector = useShallow(selector);
  return useStore(store, shallowSelector);
}

export function useSendTokenFormValuesSelector<T>(
  selector: (values: FormSendToken) => T,
) {
  const formValuesStore = useSendTokenInternalSelector(
    ctx => ctx.formValuesStore,
  );
  return useStore(formValuesStore, selector);
}

export function useSendTokenFormValuesShallowSelector<T>(
  selector: (values: FormSendToken) => T,
) {
  const formValuesStore = useSendTokenInternalSelector(
    ctx => ctx.formValuesStore,
  );
  const shallowSelector = useShallow(selector);
  return useStore(formValuesStore, shallowSelector);
}

export function SendTokenRecipientController({
  toAddressBrandName,
}: {
  toAddressBrandName?: string;
}) {
  const store = useSendTokenInternalStoreApi();
  const { account, sendTokenEvents } = useSendTokenInternalShallowSelector(
    ctx => ({
      account: ctx.computed.account,
      sendTokenEvents: ctx.sendTokenEvents,
    }),
  );
  const toAddress = useSendTokenFormValuesSelector(values => values.to);
  const toAddrDesc = useSendTokenScreenStateSelector(state => state.toAddrDesc);
  const { fetchContactAccounts, reFetch, state } = useSendRecipientState({
    currentAccount: account,
    toAddress,
    toAddressBrandName,
    toAddrDesc,
  });

  React.useLayoutEffect(() => {
    const prev = store.getState();
    store.setState(
      {
        ...prev,
        computed: {
          ...prev.computed,
          ...state,
        },
        fns: {
          ...prev.fns,
          fetchContactAccounts,
        },
      },
      true,
    );
  }, [fetchContactAccounts, state, store]);

  React.useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const dispose = subscribeEvent(
      sendTokenEvents,
      SendTokenEvents.ON_SIGNED_SUCCESS,
      () => {
        if (isGasAccountDepositFlowActive()) {
          return;
        }
        void reFetch();
        refreshTimer = setTimeout(() => {
          if (!isGasAccountDepositFlowActive()) {
            void reFetch();
          }
        }, 5000);
      },
    );

    return () => {
      dispose();
      if (refreshTimer) {
        clearTimeout(refreshTimer);
      }
    };
  }, [reFetch, sendTokenEvents]);

  return null;
}

export function useSendTokenCanSubmit() {
  const { balanceError, initialTokenReady, isLoading, isEstimatingGas } =
    useSendTokenScreenStateShallowSelector(state => ({
      balanceError: state.balanceError,
      initialTokenReady: state.initialTokenReady,
      isLoading: state.isLoading,
      isEstimatingGas: state.isEstimatingGas,
    }));
  const { amount, to } = useSendTokenFormValuesShallowSelector(values => ({
    amount: values.amount,
    to: values.to,
  }));

  return (
    initialTokenReady &&
    isValidAddress(to) &&
    !balanceError &&
    new BigNumber(amount || 0).gt(0) &&
    !isLoading &&
    !isEstimatingGas
  );
}

export function subscribeEvent<T extends SendTokenEvents>(
  events: EventEmitter,
  type: T,
  cb: (payload: any) => void,
  options?: { disposeRets?: Function[] },
) {
  const { disposeRets } = options || {};
  const dispose = () => {
    events.off(type, cb);
  };

  if (disposeRets) {
    disposeRets.push(dispose);
  }

  events.on(type, cb);

  return dispose;
}
export function useInputBlurOnEvents(
  inputRef: React.RefObject<TextInput | null>,
) {
  const sendTokenEvents = useSendTokenInternalSelector(
    ctx => ctx.sendTokenEvents,
  );
  useEffect(() => {
    const disposeRets = [] as Function[];
    subscribeEvent(
      sendTokenEvents,
      SendTokenEvents.ON_PRESS_DISMISS,
      () => {
        inputRef.current?.blur();
      },
      { disposeRets },
    );

    subscribeEvent(
      sendTokenEvents,
      SendTokenEvents.ON_SEND,
      () => {
        inputRef.current?.blur();
      },
      { disposeRets },
    );

    return () => {
      disposeRets.forEach(dispose => dispose());
    };
  }, [sendTokenEvents, inputRef]);
}
