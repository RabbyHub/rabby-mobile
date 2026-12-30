import { createContextState } from '@/hooks/contextState';

export const [, useQuoteVisible, useSetQuoteVisible] = createContextState(
  false,
  true,
);

export const [, useRefreshId, useSetRefreshId] = createContextState(0, true);
