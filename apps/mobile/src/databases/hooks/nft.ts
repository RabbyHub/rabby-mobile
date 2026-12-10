import { openapi } from '@/core/request';
import { NFTItemEntity } from '@/databases/entities/nftItem';
import { syncRemoteNFTs } from '@/databases/sync/assets';
import { isValidCollection } from '@/utils/collections';
import type { Collection, NFTItem } from '@rabby-wallet/rabby-api/dist/types';

export type NftSnapshotLoadResult =
  | { status: 'snapshot'; nfts: NFTItem[]; remoteNfts?: NFTItem[] }
  | { status: 'unchanged' }
  | { status: 'superseded' };

export type NftSnapshotLoadOptions = {
  beforeRemote?: () => boolean;
  deferPersistence?: boolean;
  isExpiredOverride?: boolean;
};

export const batchQueryNFTSnapshotWithLocalCache = async (
  params: { id: string; isAll?: boolean; sortByCredit?: boolean },
  force?: boolean,
  onlySync?: boolean,
  options?: NftSnapshotLoadOptions,
): Promise<NftSnapshotLoadResult> => {
  const { id, isAll, sortByCredit } = params;
  if (isAll && sortByCredit) {
    const isExpired = force
      ? true
      : options?.isExpiredOverride ?? (await NFTItemEntity.isExpired(id));
    if (isExpired) {
      if (options?.beforeRemote && !options.beforeRemote()) {
        return { status: 'superseded' };
      }
      const collectionNfts = await openapi.collectionList({ id, isAll });
      const nftsWithCollection = (collectionNfts || []).flatMap(collection => {
        if (!isValidCollection(collection)) {
          return [];
        }
        const collectionMeta = {
          ...collection,
          nft_list: [],
        } as unknown as Collection;
        return (collection.nft_list || []).map(nft => ({
          ...nft,
          collection: collectionMeta,
        }));
      });
      if (!options?.deferPersistence) {
        syncRemoteNFTs(id, nftsWithCollection);
      }
      return {
        status: 'snapshot',
        nfts: nftsWithCollection,
        ...(options?.deferPersistence
          ? { remoteNfts: nftsWithCollection }
          : {}),
      };
    }
    if (onlySync) {
      return { status: 'unchanged' };
    }
    return {
      status: 'snapshot',
      nfts: await NFTItemEntity.batchQueryNFTs(id),
    };
  }
  return {
    status: 'snapshot',
    nfts: await openapi.listNFT(id, isAll, sortByCredit),
  };
};
