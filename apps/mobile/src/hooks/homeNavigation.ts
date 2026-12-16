import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import {
  apisHomeTabIndex,
  HomeTabName,
  resetNavigationTo,
} from '@/hooks/navigation';
import {
  setHomeActiveAll,
  setHomeActiveSingle,
} from '@/store/homeActiveAddress';
import type { Account } from '@/types/account';
import { getReadyNavigationInstance } from '@/utils/navigation';

/**
 * 统一替代已下线的单地址 Portfolio 页跳转：
 * - 指定单地址时：切换首页单地址并落到第 2 个 Tab（Token 资产页）；
 * - 未指定单地址（全部钱包）时：切换全部钱包并落到第 1 个 Tab（Overview 总览首屏）。
 */
export function navigateToHomeWithAccount(
  account?: KeyringAccount | Account | null,
  options?: {
    navigation?: Parameters<typeof resetNavigationTo>[0] | null;
  },
) {
  const isSingleTarget = Boolean(account);
  if (account) {
    setHomeActiveSingle(account);
  } else {
    setHomeActiveAll();
  }
  const targetTabName = isSingleTarget
    ? HomeTabName.token
    : HomeTabName.overview;
  const targetTabIndex = isSingleTarget ? 1 : 0;
  const navigation = options?.navigation ?? getReadyNavigationInstance();
  if (navigation) {
    resetNavigationTo(navigation, 'Home', {
      initialTabName: targetTabName,
    });
  } else {
    apisHomeTabIndex.resetTabIndex(targetTabIndex, targetTabName);
  }
}
