import React from 'react';

import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import {
  MODAL_NAMES,
  MODAL_ID,
} from '@/components/GlobalBottomSheetModal/types';

export function useShowUserAgreementLikeModal() {
  const openedModalIdRef = React.useRef<MODAL_ID | string>('');
  const viewTermsOfUse = React.useCallback(() => {
    openedModalIdRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.TIP_TERM_OF_USE,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        onDismiss: () => {
          removeGlobalBottomSheetModalTurbo(
            openedModalIdRef.current as MODAL_ID,
          );
          openedModalIdRef.current = '';
        },
      },
    });
  }, []);

  const openedModal2IdRef = React.useRef<MODAL_ID | string>('');
  const viewPrivacyPolicy = React.useCallback(() => {
    openedModal2IdRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.TIP_PRIVACY_POLICY,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        onDismiss: () => {
          removeGlobalBottomSheetModalTurbo(
            openedModal2IdRef.current as MODAL_ID,
          );
          openedModal2IdRef.current = '';
        },
      },
    });
  }, []);

  return {
    viewPrivacyPolicy,
    viewTermsOfUse,
  };
}
