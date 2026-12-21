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
import { atom, useAtom } from 'jotai';
import React, { useCallback } from 'react';

const ids = new Set<MODAL_ID>();
const idAtom = atom<MODAL_ID | null>(null);

let closeApprovalPopupImpl: (() => void) | null = null;

const clearPopup = (idToClear: MODAL_ID | null) => {
  if (!idToClear) return;
  removeGlobalBottomSheetModal2024(idToClear, { waitForDismiss: true });
  ids.delete(idToClear);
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
    clearPopup(id);
  }, [id]);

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
    showPopup,
    enablePopup,
    snapToIndexPopup,
  };
};
