import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { isValidAddress } from '@ethereumjs/util';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { AddrDescResponse } from '@rabby-wallet/rabby-api/dist/types';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { openapi } from '@/core/request';
import type { Account } from '@/types/account';
import { withTimeoutFallback } from '@/utils/async';
import {
  getAddressRisks,
  RiskType,
  sortRisksDesc,
} from '@/components/SendLike/addressRisks';

const ADDRESS_CHECK_TIMEOUT_MS = 3000;

// A late response must not restore direct signing after the deadline.
export async function resolveSendAddressDesc(
  lookup: Promise<AddrDescResponse['desc'] | undefined>,
) {
  try {
    const desc = await withTimeoutFallback(
      lookup,
      ADDRESS_CHECK_TIMEOUT_MS,
      null,
    );
    return desc ?? null;
  } catch {
    return null;
  }
}

type Transfer = {
  account: Account | null;
  to: string;
  token: { chain: string; id: string } | null;
};

export function sendRiskKey({ account, to, token }: Transfer) {
  return JSON.stringify([
    account?.address.toLowerCase(),
    account?.type,
    account?.brandName,
    to.toLowerCase(),
    token?.chain,
    token?.id.toLowerCase(),
  ]);
}

type Warning = { key: string; type?: RiskType; value: string };
export type SendRiskDecision = {
  key: string;
  warning: Warning | null;
  forceSignTx: boolean;
};

export const createSendRiskStore = () =>
  createStore<{
    decision: SendRiskDecision | null;
    acknowledged: Warning | null;
    revision: number;
  }>(() => ({ decision: null, acknowledged: null, revision: 0 }));

type SendRiskStore = ReturnType<typeof createSendRiskStore>;

export function getApprovedSend(store: SendRiskStore, transfer: Transfer) {
  const { decision, acknowledged } = store.getState();
  if (!decision || decision.key !== sendRiskKey(transfer)) {
    return null;
  }
  return !decision.warning || decision.warning === acknowledged
    ? decision
    : null;
}

// A changed request is pending during render, before effect cleanup. Never
// publish a response belonging to a previous request or a timed-out check.
function useAddressCheck<T>(
  request: (() => Promise<T>) | null,
  fallback: T,
  revision: number,
  timeout = ADDRESS_CHECK_TIMEOUT_MS,
) {
  const [store] = useState(() =>
    createStore<{
      request?: typeof request;
      revision?: number;
      result?: T;
    }>(() => ({})),
  );
  const result = useStore(store, state =>
    state.request === request && state.revision === revision
      ? state.result
      : undefined,
  );
  useEffect(() => {
    if (!request) {
      return;
    }
    let finished = false;
    const finish = (value: T) => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      store.setState({ request, revision, result: value });
    };
    const timer = timeout
      ? setTimeout(() => finish(fallback), timeout)
      : undefined;
    request().then(finish, () => finish(fallback));
    return () => {
      finished = true;
      clearTimeout(timer);
    };
  }, [store, request, fallback, revision, timeout]);
  return request ? result : fallback;
}

export function useSendTokenRisks({
  account,
  to,
  token,
  store,
  hasPositiveTips,
  tokenRisk,
  addressDesc,
  active,
}: Transfer & {
  store: SendRiskStore;
  hasPositiveTips: boolean;
  tokenRisk?: string;
  // undefined while looking up the current recipient, null when unavailable.
  addressDesc?: AddrDescResponse['desc'] | null;
  active: boolean;
}) {
  const { t } = useTranslation();
  const from = account?.address;
  const chain = token?.chain;
  const id = token?.id;
  const key = useMemo(
    () => sendRiskKey({ account, to, token }),
    [account, to, token],
  );
  const valid = active && !!from && isValidAddress(from) && isValidAddress(to);
  const revision = useStore(store, state => state.revision);
  const refresh = useCallback(() => {
    store.setState(state => ({
      revision: state.revision + 1,
      acknowledged: null,
    }));
  }, [store]);
  const pair = useMemo(
    () => (valid && !isSameAddress(from, to) ? { from, to } : null),
    [valid, from, to],
  );
  const checkSpoofing = useCallback(async () => {
    if (!pair) {
      return false;
    }
    const result = await openapi.checkSpoofing(pair);
    return typeof result?.is_spoofing === 'boolean' ? result.is_spoofing : null;
  }, [pair]);
  const checkTransfer = useCallback(async () => {
    if (!pair) {
      return false;
    }
    const result = await openapi.hasTransferAllChain(pair.from, pair.to);
    return result?.has_transfer === true;
  }, [pair]);
  const checkDeposit = useCallback(async () => {
    if (!valid || !chain || !id) {
      return '';
    }
    const result = await openapi.checkTokenDepositForbidden({
      user_addr: from,
      to_addr: to,
      chain_id: chain,
      id,
    });
    return typeof result?.msg === 'string' ? result.msg : '';
  }, [valid, chain, id, from, to]);

  const spoofing = useAddressCheck(pair && checkSpoofing, null, revision);
  const hasSent = useAddressCheck(pair && checkTransfer, false, revision);
  // Deposit advice can arrive later. A different displayed message always
  // invalidates consent, even if the recipient is unchanged.
  const depositTip = useAddressCheck(
    valid && chain && id ? checkDeposit : null,
    '',
    revision,
    0,
  );

  const risks = getAddressRisks(addressDesc, t, spoofing === true);
  if (depositTip) {
    risks.push({ type: RiskType.FORBIDDEN_TIP, value: depositTip });
  }
  if (pair && !hasPositiveTips && hasSent === false) {
    risks.push({
      type: RiskType.NEVER_SEND,
      value: t('page.confirmAddress.risks.noSend'),
    });
  }
  const [risk] = risks.sort(sortRisksDesc);
  const type = risk?.type;
  const value = valid ? risk?.value ?? tokenRisk : undefined;
  const warning = useMemo(
    () => (value ? { key, type, value } : null),
    [key, type, value],
  );
  const acknowledged = useStore(store, state => state.acknowledged);
  const checked = !!warning && acknowledged === warning;
  const loading =
    !valid ||
    !chain ||
    !id ||
    addressDesc === undefined ||
    spoofing === undefined ||
    hasSent === undefined;
  // An unavailable verdict can only tighten local signing requirements.
  // A valid result never authorizes signing or overrides account/network rules.
  const forceSignTx = addressDesc === null || (!!pair && spoofing === null);
  const decision = useMemo(
    () => (loading ? null : { key, warning, forceSignTx }),
    [loading, key, warning, forceSignTx],
  );
  useLayoutEffect(() => {
    store.setState({ decision });
    return () => store.setState({ decision: null });
  }, [store, decision]);

  return {
    refresh,
    warning,
    checked,
    setChecked: (next: boolean) =>
      store.setState({ acknowledged: next ? warning : null }),
    loading,
    canSubmit: !!decision && (!warning || checked),
    forceSignTx,
  };
}
