import { RootNames } from '@/constant/layout';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import type { Account } from '@/types/account';
import { naviPush, naviReplace, navigationRef } from '@/utils/navigation';
import type { PendingTxTarget } from '@/utils/pendingTxQueue';
import { CommonActions } from '@react-navigation/native';

/** The history list right below the current page, if that is where it is from. */
function getHistoryRouteBelow() {
  const rootState = navigationRef.getRootState();
  const below = rootState?.routes[rootState.index - 1];
  if (below?.name !== RootNames.StackTransaction) {
    return undefined;
  }
  const route = below.state?.routes[below.state.index ?? 0];
  const isHistoryList =
    route?.name === RootNames.History ||
    route?.name === RootNames.MultiAddressHistory;
  const params = route?.params as { isInTokenDetail?: boolean } | undefined;
  return isHistoryList && !params?.isInTokenDetail ? route : undefined;
}

/**
 * Leaves the tx detail for the history list, which then scrolls to the first
 * pending tx and highlights it.
 */
export async function openHistoryAtPendingTx({
  target,
  account,
  closeModal,
}: {
  target: PendingTxTarget;
  account: Account;
  /** Set when the detail is shown in a modal rather than as a page. */
  closeModal?: () => void;
}) {
  const historyRoute = closeModal ? undefined : getHistoryRouteBelow();
  if (historyRoute?.key) {
    navigationRef.dispatch({
      ...CommonActions.setParams({ locatePendingTx: target }),
      source: historyRoute.key,
    });
    navigationRef.goBack();
    return;
  }

  await switchSceneCurrentAccount('History', account);
  const params = {
    screen: RootNames.History,
    params: {
      isForMultipleAddress: false,
      currentAddress: target.address.toLowerCase(),
      locatePendingTx: target,
    },
  } as const;
  if (closeModal) {
    closeModal();
    naviPush(RootNames.StackTransaction, params);
  } else {
    naviReplace(RootNames.StackTransaction, params);
  }
}
