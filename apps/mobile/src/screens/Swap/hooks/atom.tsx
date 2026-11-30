import {
  TokenItem,
  TokenItemWithEntity,
} from '@rabby-wallet/rabby-api/dist/types';
import { atom, useAtom } from 'jotai';
import type { RabbyFeeTier } from './fee';

const rabbyFeeVisibleAtom = atom({ visible: false, compareVisible: false } as {
  visible: boolean;
  compareVisible: boolean;
  feeTier?: RabbyFeeTier;
  dexFeeDesc?: string;
  dexName?: string;
});

export const useRabbyFeeVisible = () => useAtom(rabbyFeeVisibleAtom);

const longPressTokenAtom = atom({
  visible: false,
  position: { x: 0, y: 0, height: 0 },
  tokenEntity: null,
  tokenItem: null,
} as {
  visible: boolean;
  position: { x: number; y: number; height: number };
  tokenEntity: TokenItemWithEntity | null;
  tokenItem: TokenItem | null;
});

export const useLongPressTokenAtom = () => useAtom(longPressTokenAtom);
// 是否从返回按钮进入
export const isFromBackAtom = atom(true);
