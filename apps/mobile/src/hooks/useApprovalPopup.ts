import {
  MODAL_NAMES,
  type MODAL_ID,
  type APPROVAL_MODAL_NAMES,
} from '@/components2024/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
  snapToIndexGlobalBottomSheetModal,
} from '@/components2024/GlobalBottomSheetModal';
import { withTimeoutFallback } from '@/utils/async';
import { atom, useAtom } from 'jotai';
import React, { useCallback } from 'react';

const ids = new Set<MODAL_ID>();
const idAtom = atom<MODAL_ID | null>(null);

// Gorhom's dismiss animation is ~250ms. A missing native onDismiss must not
// block closing the remaining stacked approval sheets.
const POPUP_DISMISS_TIMEOUT_MS = 500;

let closeApprovalPopupImpl: (() => void) | null = null;

const clearPopup = (idToClear: MODAL_ID | null): Promise<unknown> => {
  if (!idToClear) return Promise.resolve();
  const dismissed = removeGlobalBottomSheetModal2024(idToClear, {
    waitForDismiss: true,
  });
  ids.delete(idToClear);
  return dismissed;
};

/**
 * Close the currently presented approval popup from outside a component.
 *
 * Device automation (biz-mock) needs to clear the approval sheet after
 * rejecting an injected approval.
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
      const _id = createGlobalBottomSheetModal2024({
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
        removeGlobalBottomSheetModal2024(popupId, { waitForDismiss: true }),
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
