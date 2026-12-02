import type { CHAINS_ENUM } from '@debank/common';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useMemoizedFn } from 'ahooks';
import { useState } from 'react';
import useDebounce from 'react-use/lib/useDebounce';
import { openapi } from '@/core/request';
import { findChainByEnum } from '@/utils/chain';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';
import { useSceneActiveAsync } from './useSceneActiveAsync';

export type SelectedTokenOptions = {
  userAddress?: string;
  chain?: CHAINS_ENUM;
  fallbackChainId?: string;
  active: boolean;
  refreshId: number;
  initialToken?: TokenItem;
};

/** 加载所选代币的余额，供滑块按当前账户的余额计算金额。 */
export function useSelectedToken({
  userAddress,
  chain,
  fallbackChainId,
  active,
  refreshId,
  initialToken,
}: SelectedTokenOptions) {
  const [{ token, balanceOwner }, setSelection] = useState<{
    token?: TokenItem & { tokenId?: string };
    balanceOwner?: string;
  }>({ token: initialToken });

  const { value, loading, error } = useSceneActiveAsync(
    async () => {
      if (userAddress && token?.id && chain) {
        const chainId = findChainByEnum(chain)?.serverId ?? fallbackChainId;
        if (!chainId) {
          return;
        }
        const data = await openapi.getToken(userAddress, chainId, token.id);
        return {
          token: { ...data, tokenId: token.id },
          balanceOwner: userAddress,
        };
      }
    },
    active,
    [refreshId, userAddress, token?.id, chain, fallbackChainId],
  );

  // 账户、链和代币仍匹配时才回填余额。
  const canReuseLoadedBalance = (target?: TokenItem & { tokenId?: string }) =>
    !!(
      active &&
      value &&
      !error &&
      !loading &&
      userAddress &&
      isSameAddress(value.balanceOwner, userAddress) &&
      target &&
      target.chain === value.token.chain &&
      isSameAddress(target.id, value.token.tokenId)
    );

  const selectToken = useMemoizedFn(
    (next?: TokenItemMaybeWithOwner, owner?: string) => {
      // 选币列表的零余额可能是占位值，需明确归属账户。
      const knownOwner = next?.amount ? next.owner_addr ?? owner : owner;
      if (!knownOwner && canReuseLoadedBalance(next)) {
        setSelection(value!);
        return;
      }
      setSelection({ token: next, balanceOwner: knownOwner });
    },
  );

  const applyLoadedToken = useMemoizedFn(() => {
    if (canReuseLoadedBalance(token)) {
      setSelection(value!);
    }
  });
  useDebounce(applyLoadedToken, 300, [active, value, error, loading]);

  return {
    token,
    selectToken,
    balanceOwner,
    error,
    verifiedToken:
      balanceOwner && userAddress && isSameAddress(balanceOwner, userAddress)
        ? token
        : undefined,
  };
}
