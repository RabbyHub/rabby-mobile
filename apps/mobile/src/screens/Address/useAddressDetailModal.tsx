import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { KeyringAccountWithAlias } from '@/hooks/account';
import React from 'react';

export const useAddressDetailModal = () => {
  const gotoDetail = React.useCallback(
    ({
      account,
      onCancel,
      onDelete,
    }: {
      account: KeyringAccountWithAlias;
      onCancel?: () => void;
      onDelete?: () => void;
    }) => {
      const id = createGlobalBottomSheetModalTurbo({
        name: MODAL_NAMES.ADDRESS_DETAIL,
        bottomSheetModalProps: {
          rootViewType: 'BottomSheetScrollView',
          enableContentPanningGesture: true,
        },
        account,
        onCancel: () => {
          removeGlobalBottomSheetModalTurbo(id);
          onCancel?.();
        },
        onDelete,
      });
    },
    [],
  );

  return gotoDetail;
};
