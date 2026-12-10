import type { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useMemoizedFn } from 'ahooks';
import { type Atom, useStore } from 'jotai';
import { useEffect, useRef, useState } from 'react';
import useDebounce from 'react-use/lib/useDebounce';
import { openapi } from '@/core/request';
import { findChainByEnum } from '@/utils/chain';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';

export type TokenRefreshSignal = { id: number; force: boolean };

export type SelectedTokenOptions = {
  userAddress?: string;
  chain?: CHAINS_ENUM;
  active: boolean;
  /**
   * Imperative refresh source. When provided, the hook refetches on every atom
   * bump without subscribing the component tree to the atom, so quote-cycle
   * token refreshes do not re-render the whole page.
   */
  refreshIdAtom?: Atom<TokenRefreshSignal>;
  initialToken?: TokenItem;
};

type LoadedToken = {
  token: TokenItem & { tokenId?: string };
  balanceOwner?: string;
};

const isSameOptionalAddress = (left?: string, right?: string) =>
  left && right ? isSameAddress(left, right) : left === right;

/** 账户、链、代币、余额、价格与市场状态都没变时跳过 state 更新，避免刷新时整页重渲染。 */
function isSameLoadedToken(left: LoadedToken | undefined, right: LoadedToken) {
  if (!left) {
    return false;
  }
  const a = left.token;
  const b = right.token;
  return (
    isSameOptionalAddress(left.balanceOwner, right.balanceOwner) &&
    isSameOptionalAddress(a.id, b.id) &&
    a.chain === b.chain &&
    isSameOptionalAddress(a.tokenId, b.tokenId) &&
    a.amount === b.amount &&
    a.raw_amount_hex_str === b.raw_amount_hex_str &&
    a.price === b.price &&
    a.usd_value === b.usd_value &&
    a.market_status === b.market_status &&
    a.low_credit_score === b.low_credit_score
  );
}

/** 加载所选代币的余额，供滑块按当前账户的余额计算金额。 */
export function useSelectedToken({
  userAddress,
  chain,
  active,
  refreshIdAtom,
  initialToken,
}: SelectedTokenOptions) {
  const [{ token, balanceOwner }, setSelection] = useState<{
    token?: TokenItem & { tokenId?: string };
    balanceOwner?: string;
  }>({ token: initialToken });

  const loadedRef = useRef<LoadedToken | undefined>(undefined);
  const [loaded, setLoaded] = useState<LoadedToken | undefined>(undefined);
  const loadingRef = useRef(false);
  const [loadError, setLoadError] = useState<unknown>(undefined);
  const fetchIdRef = useRef(0);
  const inFlightFetchKeyRef = useRef<string | null>(null);
  const jotaiStore = useStore();
  const selectionRef = useRef({ token, balanceOwner });
  selectionRef.current = { token, balanceOwner };

  const fetchSelectedToken = useMemoizedFn((force = false) => {
    if (!active) {
      fetchIdRef.current += 1;
      loadingRef.current = false;
      inFlightFetchKeyRef.current = null;
      return;
    }
    if (!userAddress || !token?.id || !chain) {
      fetchIdRef.current += 1;
      loadingRef.current = false;
      inFlightFetchKeyRef.current = null;
      setLoadError(prev => (prev === undefined ? prev : undefined));
      return;
    }
    const chainId = findChainByEnum(chain)?.serverId;
    if (!chainId) {
      fetchIdRef.current += 1;
      loadingRef.current = false;
      inFlightFetchKeyRef.current = null;
      setLoadError(prev => (prev === undefined ? prev : undefined));
      return;
    }

    const fetchKey = `${userAddress.toLowerCase()}|${chainId}|${token.id.toLowerCase()}`;
    if (
      !force &&
      loadingRef.current &&
      inFlightFetchKeyRef.current === fetchKey
    ) {
      return;
    }

    const fetchId = fetchIdRef.current + 1;
    fetchIdRef.current = fetchId;
    loadingRef.current = true;
    inFlightFetchKeyRef.current = fetchKey;
    setLoadError(prev => (prev === undefined ? prev : undefined));
    openapi.getToken(userAddress, chainId, token.id).then(
      data => {
        if (fetchId !== fetchIdRef.current) {
          return;
        }
        loadingRef.current = false;
        inFlightFetchKeyRef.current = null;
        setLoadError(prev => (prev === undefined ? prev : undefined));
        const next: LoadedToken = {
          token: { ...data, tokenId: token.id },
          balanceOwner: userAddress,
        };
        if (!isSameLoadedToken(loadedRef.current, next)) {
          loadedRef.current = next;
          setLoaded(next);
          return;
        }
        const current = selectionRef.current;
        const cached = loadedRef.current!;
        if (
          current.token &&
          current.token.chain === cached.token.chain &&
          isSameOptionalAddress(current.token.id, cached.token.tokenId) &&
          !isSameLoadedToken(
            { token: current.token, balanceOwner: current.balanceOwner },
            cached,
          )
        ) {
          setSelection(cached);
        }
      },
      error => {
        if (fetchId !== fetchIdRef.current) {
          return;
        }
        loadingRef.current = false;
        inFlightFetchKeyRef.current = null;
        setLoadError(error);
      },
    );
  });

  useEffect(() => {
    fetchSelectedToken();
    if (!refreshIdAtom) {
      return;
    }
    return jotaiStore.sub(refreshIdAtom, () => {
      fetchSelectedToken(jotaiStore.get(refreshIdAtom).force);
    });
  }, [
    active,
    refreshIdAtom,
    jotaiStore,
    fetchSelectedToken,
    userAddress,
    token?.id,
    chain,
  ]);

  // 账户、链和代币仍匹配时才回填余额。
  const canReuseLoadedBalance = (target?: TokenItem & { tokenId?: string }) =>
    !!(
      active &&
      loaded &&
      !loadError &&
      !loadingRef.current &&
      userAddress &&
      !!loaded.balanceOwner &&
      isSameAddress(loaded.balanceOwner, userAddress) &&
      target &&
      target.chain === loaded.token.chain &&
      !!loaded.token.tokenId &&
      isSameAddress(target.id, loaded.token.tokenId)
    );

  const selectToken = useMemoizedFn(
    (next?: TokenItemMaybeWithOwner, owner?: string) => {
      // 选币列表的零余额可能是占位值，需明确归属账户。
      const knownOwner = next?.amount ? next.owner_addr ?? owner : owner;
      if (!knownOwner && canReuseLoadedBalance(next)) {
        setSelection(loaded!);
        return;
      }
      setSelection({ token: next, balanceOwner: knownOwner });
    },
  );

  const applyLoadedToken = useMemoizedFn(() => {
    if (!canReuseLoadedBalance(token)) {
      return;
    }
    const current = selectionRef.current;
    // Avoid re-setting an identical loaded token (would trip a page render on
    // every quote refresh even though nothing changed).
    if (
      current.token === loaded!.token &&
      current.balanceOwner === loaded!.balanceOwner
    ) {
      return;
    }
    setSelection(loaded!);
  });
  useDebounce(applyLoadedToken, 300, [active, loaded, loadError]);

  return {
    token,
    selectToken,
    balanceOwner,
    error: loadError,
    verifiedToken:
      balanceOwner && userAddress && isSameAddress(balanceOwner, userAddress)
        ? token
        : undefined,
  };
}
