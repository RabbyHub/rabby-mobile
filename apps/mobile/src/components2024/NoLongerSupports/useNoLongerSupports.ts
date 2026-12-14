import type { KeyringAccountWithAlias } from '@/hooks/account';
import { storeApiAccounts } from '@/hooks/account';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import type { MODAL_ID } from '@/components/GlobalBottomSheetModal/types';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { apisAccount } from '@/core/apis';
import { redirectToAddAddressEntry } from '@/utils/navigation';
import type { RefLikeObject } from '@/utils/type';
import { bindKeyringEventOnce } from '@/core/serviceApi/keyring';

const modalIdRef: RefLikeObject<MODAL_ID | null> = { current: null };

const removeWalletConnect = async (accounts: KeyringAccountWithAlias[]) => {
  await Promise.allSettled([
    ...accounts.map(async account => {
      if (account.type === KEYRING_TYPE.WalletConnectKeyring) {
        await storeApiAccounts.removeAccount(account);
      }
    }),
  ]);

  const hasRestAccounts = await apisAccount.hasVisibleAccounts();
  if (!hasRestAccounts) {
    redirectToAddAddressEntry({ action: 'resetTo' });
  }
};

export const trimNoLongerSupportsOnUnlock = () => {
  void bindKeyringEventOnce('unlock', async () => {
    if (modalIdRef.current) {
      return;
    }

    const accounts = await storeApiAccounts.fetchAccounts();

    if (
      !accounts?.some(
        account => account.type === KEYRING_TYPE.WalletConnectKeyring,
      )
    ) {
      return;
    }

    modalIdRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.NO_LONGER_SUPPORTS,
      bottomSheetModalProps: {
        onDismiss: () => {
          removeWalletConnect(accounts);
        },
      },
      onDone() {
        removeWalletConnect(accounts);
        removeGlobalBottomSheetModalTurbo(modalIdRef.current);
      },
    });
  }).catch(console.error);
};
