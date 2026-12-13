import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import { apisHomeTabIndex, resetNavigationTo } from '@/hooks/navigation';
import {
  setHomeActiveAll,
  setHomeActiveSingle,
} from '@/store/homeActiveAddress';
import type { Account } from '@/types/account';
import { getReadyNavigationInstance } from '@/utils/navigation';

/** 将首页切换至指定单地址（或全部钱包）并回到首页首屏，统一替代已下线的单地址 Portfolio 页跳转。 */
export function navigateToHomeWithAccount(
  account?: KeyringAccount | Account | null,
  options?: {
    navigation?: Parameters<typeof resetNavigationTo>[0] | null;
    tabIndex?: number;
  },
) {
  if (account) {
    setHomeActiveSingle(account);
  } else {
    setHomeActiveAll();
  }
  const navigation = options?.navigation ?? getReadyNavigationInstance();
  if (navigation) {
    resetNavigationTo(navigation, 'Home');
  }
  apisHomeTabIndex.setTabIndex(options?.tabIndex ?? 0);
}
