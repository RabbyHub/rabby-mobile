import {
  MODAL_NAMES,
  type APPROVAL_MODAL_NAMES,
} from '@/components/GlobalBottomSheetModalOld/types';
import {
  createGlobalBottomSheetModalOld,
  removeGlobalBottomSheetModalOld,
  snapToIndexGlobalBottomSheetModalOld,
} from '@/components/GlobalBottomSheetModalOld';
import { atom, useAtom } from 'jotai';
import React, { useCallback } from 'react';

const ids = new Set<string>();
const idAtom = atom<string | null>(null);

const clearPopup = (idToClear: string | null) => {
  if (!idToClear) {
    return;
  }
  removeGlobalBottomSheetModalOld(idToClear);
  ids.delete(idToClear);
};

/**
 * New popup window for approval
 */
export const useApprovalPopup = () => {
  const [id, setId] = useAtom(idAtom);

  const showPopup = useCallback(
    (approvalComponent?: APPROVAL_MODAL_NAMES) => {
      const _id = createGlobalBottomSheetModalOld({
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

  const snapToIndexPopup = React.useCallback(
    (index: number) => {
      if (id) {
        snapToIndexGlobalBottomSheetModalOld(id, index);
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
