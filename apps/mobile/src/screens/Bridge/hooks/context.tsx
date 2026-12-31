import { createContextState } from '@/hooks/contextState';

export const [, useRefreshId, useSetRefreshId] = createContextState(0, true);
