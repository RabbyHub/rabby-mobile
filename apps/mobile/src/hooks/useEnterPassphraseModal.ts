import { AuthenticationModal2024 } from '@/components/AuthenticationModal/AuthenticationModal2024';
import * as apiMnemonic from '@/core/apis/mnemonic';
import { bindKeyringEvent } from '@/core/serviceApi/keyring';
import i18n from '@/utils/i18n';
import React from 'react';

export const useEnterPassphraseModal = (type: 'address' | 'publickey') => {
  const invoke = React.useCallback(
    async (value?: string): Promise<string | undefined> => {
      if (!value) {
        return '';
      }

      const needPassphrase =
        await apiMnemonic.getMnemonicKeyringIfNeedPassphrase(type, value);
      let passphrase = await apiMnemonic.getMnemonicKeyringPassphrase(
        type,
        value,
      );

      if (!needPassphrase || passphrase) {
        return passphrase;
      }

      passphrase = await new Promise<string | undefined>((resolve, reject) => {
        let settled = false;
        let hideModal: (() => void) | null = null;
        let removeLockListener: (() => void) | null = null;

        const cleanup = () => {
          removeLockListener?.();
          removeLockListener = null;
        };
        const resolvePrompt = (nextPassphrase?: string) => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          resolve(nextPassphrase);
        };
        const rejectPrompt = (error: Error) => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          reject(error);
        };

        // A wallet lock while the prompt is open must cancel the pending
        // confirmation; the global modal host may tear the sheet down before
        // a native dismiss callback can arrive.
        void bindKeyringEvent('lock', () => {
          hideModal?.();
          rejectPrompt(new Error('Passphrase entry cancelled'));
        }).then(remove => {
          if (settled) {
            remove();
            return;
          }
          removeLockListener = remove;
        });

        void AuthenticationModal2024.show({
          // The parent wallet-auth sheet may still be open while this prompt
          // is requested, so keep the passphrase prompt in its own scope.
          singletonKey: 'enter-mnemonic-passphrase',
          allowMultipleInstances: true,
          authType: ['password'],
          confirmText: i18n.t('global.confirm'),
          cancelText: i18n.t('global.Cancel'),
          placeholder: i18n.t('page.manageAddress.enterThePassphrase'),
          title: i18n.t('page.manageAddress.enterPassphraseTitle'),
          async validationHandler(input) {
            if (
              !(await apiMnemonic.checkPassphraseBelongToMnemonic(
                type,
                value,
                input,
              ))
            ) {
              throw new Error(i18n.t('page.manageAddress.passphraseError'));
            }
            passphrase = input;
          },
          onFinished(ctx) {
            resolvePrompt(passphrase || ctx.getValidatedPassword());
          },
          onCancel() {
            rejectPrompt(new Error('Passphrase entry cancelled'));
          },
          onDismiss() {
            rejectPrompt(new Error('Passphrase entry cancelled'));
          },
        })
          .then(result => {
            hideModal = result.hideModal;
            if (settled) {
              result.hideModal();
            }
          })
          .catch(error => {
            rejectPrompt(
              error instanceof Error ? error : new Error(String(error)),
            );
          });
      });

      return passphrase;
    },
    [type],
  );

  return invoke;
};
