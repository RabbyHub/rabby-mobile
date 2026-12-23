import {
  MODAL_NAMES,
  type APPROVAL_MODAL_NAMES,
} from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModal,
  removeGlobalBottomSheetModal,
  snapToIndexGlobalBottomSheetModal,
} from '@/components/GlobalBottomSheetModal';
import { withTimeoutFallback } from '@/utils/async';
import { atom, useAtom } from 'jotai';
import React, { useCallback } from 'react';

const ids = new Set<string>();
const idAtom = atom<string | null>(null);

// Gorhom's dismiss animation is ~250ms. A missing native onDismiss must not
// block closing the remaining stacked approval sheets.
const POPUP_DISMISS_TIMEOUT_MS = 500;

let closeApprovalPopupImpl: (() => void) | null = null;

const clearPopup = (idToClear: string | null): Promise<unknown> => {
  if (!idToClear) return Promise.resolve();
  const dismissed = removeGlobalBottomSheetModal(idToClear, {
    waitForDismiss: true,
  });
  ids.delete(idToClear);
  return dismissed;
};

/**
 * Close the currently presented approval popup from outside a component.
 *
 * Approval popups live in the legacy `GlobalBottomSheetModal` host, so the
 * 2024-wide "remove all modals" helper cannot dismiss them. Device automation
 * (biz-mock) needs to clear the sheet after rejecting an injected approval.
 */
export function closeApprovalPopup() {
  closeApprovalPopupImpl?.();
}

/**
 * New popup window for approval
 */
export const useApprovalPopup = () => {
  const [id, setId] = useAtom(idAtom);

  const showPopup = useCallback(
    (approvalComponent?: APPROVAL_MODAL_NAMES) => {
      const _id = createGlobalBottomSheetModal({
        name: MODAL_NAMES.APPROVAL,
        approvalComponent,
      });
      setId(_id);
      ids.add(_id);
    },
    [setId],
  );

  const enablePopup = useCallback((type: string) => {
    if (type) {
      return true;
    }

    return false;
  }, []);

  const closePopup = useCallback(() => {
    return clearPopup(id);
  }, [id]);

  /**
   * Dismiss every approval popup created by `showPopup`, newest first, waiting
   * for each native dismiss (bounded) before moving to the next one. This keeps
   * an approval chain (e.g. SignText -> waiting -> result) closing top-down
   * instead of revealing an older popup behind the current one.
   */
  const closeAllPopups = useCallback(async () => {
    const pendingIds = Array.from(ids).reverse();
    ids.clear();
    setId(null);
    for (const popupId of pendingIds) {
      await withTimeoutFallback(
        removeGlobalBottomSheetModal(popupId, { waitForDismiss: true }),
        POPUP_DISMISS_TIMEOUT_MS,
        null,
      );
    }
  }, [setId]);

  React.useEffect(() => {
    closeApprovalPopupImpl = closePopup;
    return () => {
      if (closeApprovalPopupImpl === closePopup) {
        closeApprovalPopupImpl = null;
      }
    };
  }, [closePopup]);

  const snapToIndexPopup = React.useCallback(
    (index: number) => {
      if (id) {
        snapToIndexGlobalBottomSheetModal(id, index);
      }
    },
    [id],
  );

  return {
    closePopup,
    closeAllPopups,
    showPopup,
    enablePopup,
    snapToIndexPopup,
  };
};
