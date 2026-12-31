import type { CombineNFTItem } from './store';
import type { NftCollectionResourceValue } from '@/store/nftAssetsIndex';

export type NftItemWithCollection = CombineNFTItem | NftCollectionResourceValue;
