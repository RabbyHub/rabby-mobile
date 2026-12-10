import { createContextState } from '@/hooks/contextState';
import type { RabbyFeeTier } from '@/screens/Swap/hooks/fee';

export const [, useSettingVisible, useSetSettingVisible] = createContextState<{
  visible: boolean;
  compareVisible: boolean;
  feeTier?: RabbyFeeTier;
}>({ visible: false, compareVisible: false }, true);

export const [, useQuoteVisible, useSetQuoteVisible] = createContextState(
  false,
  true,
);

export const [, useRefreshId, useSetRefreshId] = createContextState(0, true);
