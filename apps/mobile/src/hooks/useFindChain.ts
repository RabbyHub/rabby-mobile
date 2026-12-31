import { getChainList } from '@/constant/chains';
import type { findChain } from '@/utils/chain';
import { atom } from 'jotai';
import { useFindChainInStore } from './useChainList';
import { jotaiStore } from '@/core/utils/reexports';

export const chainListAtom = atom({
  mainnetList: getChainList('mainnet'),
  testnetList: getChainList('testnet'),
});

export function getChainListFromAtom() {
  return jotaiStore.get(chainListAtom);
}

export const useFindChain = ({
  id,
  serverId,
  enum: chainEnum,
  hex,
  networkId,
}: Parameters<typeof findChain>[0]) =>
  useFindChainInStore({
    id,
    serverId,
    enum: chainEnum,
    hex,
    networkId,
  });
