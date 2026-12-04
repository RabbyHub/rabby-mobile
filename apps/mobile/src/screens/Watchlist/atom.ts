import { atom } from 'jotai';
import type { TokenPriceListResponse } from '@rabby-wallet/rabby-api/dist/types';

export const watchlistRealtimePriceAtom = atom<TokenPriceListResponse>({});
