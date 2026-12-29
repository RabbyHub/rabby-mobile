import type { Approval } from '@/core/services/notification';
import {
  getNotificationApprovalCountSnapshot,
  getNotificationWindowIdSnapshot,
  notificationServiceApi,
  retireNotificationWindowSync,
} from '@/core/serviceApi/notification';
import { eventBus, EVENT_ACTIVE_WINDOW } from '@/utils/events';
import { removeGlobalBottomSheetModal2024 } from '@/components2024/GlobalBottomSheetModal';
import React, { useCallback } from 'react';
import { useApprovalPopup } from './useApprovalPopup';
import { useDeviceConnect } from './useDeviceConnect';
import {
  ApprovalIdentityContext,
  matchesApprovalIdentity,
} from './approvalIdentity';

export const useApproval = (security?: { canResolve: () => boolean }) => {
  const identity = React.useContext(ApprovalIdentityContext);
  const bound = !!security || !!identity;
  const getApproval: () => Promise<Approval | null> = useCallback(async () => {
    const approval = await notificationServiceApi.getApproval();
    if (bound && !matchesApprovalIdentity(approval, identity)) return null;
    return approval;
  }, [bound, identity]);
  const { showPopup, enablePopup, closePopup, closeAllPopups } =
    useApprovalPopup();
  const deviceConnect = useDeviceConnect();

  const resolveApproval = async (
    data?: any,
    stay = false,
    forceReject = false,
    approvalId?: string,
  ) => {
    if (security && (!identity || !security.canResolve())) return;
    // handle connect
    if (!deviceConnect(data)) {
      return;
    }

    const approval = await getApproval();

    if (
      bound &&
      (!matchesApprovalIdentity(approval, identity) ||
        (security && !security.canResolve()))
    )
      return;

    if (approval) {
      await notificationServiceApi.resolveApproval(
        data,
        forceReject,
        identity?.id || approvalId,
      );
    }
    if (stay) {
      return;
    }

    let currentNotificationId = getNotificationWindowIdSnapshot();

    setTimeout(async () => {
      if (data && enablePopup(data.type)) {
        return showPopup(data.uiRequestComponent);
      }

      if (
        currentNotificationId &&
        getNotificationApprovalCountSnapshot() === 0
      ) {
        // Start every stacked approval popup dismissing. `closeAllPopups`
        // initiates all native dismissals and returns immediately, so the
        // approval window below starts closing in the same frame.
        await closeAllPopups();
        // A new approval can arrive while the popups are dismissing, and the
        // notification service reuses the current window id. Only tear down
        // the window when it still owns an empty queue; otherwise refresh the
        // sheet for the newly queued request instead of rejecting it.
        const activeWindowId = getNotificationWindowIdSnapshot();
        if (
          activeWindowId === currentNotificationId &&
          getNotificationApprovalCountSnapshot() === 0
        ) {
          // Retire the owner before starting the animated teardown. The host
          // keeps the sheet and its native DISMISS alive until onDismiss; a
          // request arriving during that animation must create a fresh window,
          // and the old sheet's DISMISS must not reject it.
          retireNotificationWindowSync(currentNotificationId);
          await removeGlobalBottomSheetModal2024(currentNotificationId, {
            waitForDismiss: true,
          });
          return;
        }
        closePopup();
        if (activeWindowId) {
          eventBus.emit(EVENT_ACTIVE_WINDOW, activeWindowId);
        }
        return;
      }
      closePopup();
      eventBus.emit(EVENT_ACTIVE_WINDOW, currentNotificationId);
    }, 0);
  };

  const rejectApproval = async (err?, stay = false, isInternal = false) => {
    let currentNotificationId = getNotificationWindowIdSnapshot();

    closePopup();
    const approval = await getApproval();
    if (approval?.data?.params?.data?.[0]?.isCoboSafe) {
      // wallet.coboSafeResetCurrentAccount();
    }

    if (approval) {
      await notificationServiceApi.rejectApproval(
        err,
        stay,
        isInternal,
        identity?.id,
      );
    }
    if (!stay) {
      eventBus.emit(EVENT_ACTIVE_WINDOW, currentNotificationId);
    }
  };

  React.useEffect(() => {
    // if (!getUiType().isNotification) {
    //   return;
    // }
    // window.addEventListener('beforeunload', rejectApproval);
    // return () => window.removeEventListener('beforeunload', rejectApproval);
  }, []);

  return [getApproval, resolveApproval, rejectApproval] as const;
};
