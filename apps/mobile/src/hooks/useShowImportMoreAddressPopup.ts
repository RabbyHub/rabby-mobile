import { useRef } from 'react';

import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useMemoizedFn } from 'ahooks';
import { Keyboard } from 'react-native';
import { KeyringAccountWithAlias } from './account';

export async function dismissImportMoreAddressPopup(
  modalId?: ReturnType<typeof createGlobalBottomSheetModalTurbo>,
) {
  if (!modalId) {
    return;
  }

  await removeGlobalBottomSheetModalTurbo(modalId, {
    waitForDismiss: true,
  });
}

export const useShowImportMoreAddressPopup = () => {
  const modalRef =
    useRef<ReturnType<typeof createGlobalBottomSheetModalTurbo>>(undefined);

  const showImportMorePopup = useMemoizedFn(
    (params: {
      type: KEYRING_TYPE;
      mnemonicsVaultId?: string;
      keyringId?: number;
      account?: KeyringAccountWithAlias;
      brandName: string;
    }) => {
      Keyboard.dismiss();
      if (modalRef.current) {
        return;
      }

      modalRef.current = createGlobalBottomSheetModalTurbo({
        name: MODAL_NAMES.IMPORT_MORE_ADDRESS,
        params,
        bottomSheetModalProps: {
          onDismiss: () => {
            modalRef.current = undefined;
          },
        },
        onCancel: async () => {
          await dismissImportMoreAddressPopup(modalRef.current);
        },
      });
    },
  );

  return {
    showImportMorePopup,
  };
};
