import { useEffect } from 'react';

import accountStore from '@/store/account';

/** 非首页按需水合置顶地址（幂等并发去重，已水合后零 I/O）。 */
export function useEnsurePinnedAddressesHydrated(enabled = true) {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    accountStore.ensurePinnedAddressesHydrated().catch(() => {});
  }, [enabled]);
}
