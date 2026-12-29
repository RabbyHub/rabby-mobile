import { useMemo } from 'react';
import { canoicalizeDappUrl } from '@rabby-wallet/base-utils/dist/isomorphic/url';

import { useAccounts } from '@/hooks/account';
import { useBrowserActiveTabState } from '@/hooks/browser/useBrowser';
import { useDapps } from '@/hooks/useDapps';
import { resolveConnectedDappAccount } from './activeDappAccount';

/** The account that the dapp in the active tab is connected with. */
export function useActiveDappAccount() {
  const [{ url }] = useBrowserActiveTabState();
  const { dapps } = useDapps();
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const dapp = dapps[canoicalizeDappUrl(url || '').origin];

  return useMemo(
    () => resolveConnectedDappAccount(dapp, accounts),
    [dapp, accounts],
  );
}
