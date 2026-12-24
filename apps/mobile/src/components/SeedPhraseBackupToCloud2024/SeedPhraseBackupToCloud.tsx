import {
  decryptFiles,
  detectCloudIsAvailable,
  getBackupsFromCloud,
  saveMnemonicToCloud,
} from '@/core/utils/cloudBackup';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { BackupUnlockScreen } from './BackupUnlockScreen';
import { toast } from '@/components2024/Toast';
import { useTranslation } from 'react-i18next';
import { apiMnemonic } from '@/core/apis';
import { addKeyringAndactiveAndPersistAccounts } from '@/core/apis/mnemonic';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { replaceToFirst } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { IS_IOS } from '@/core/native/utils';
import { useCreateAddressProc } from '@/hooks/address/useNewUser';
import * as SecretVault from '@/core/utils/secretVault';

interface Props {
  onDone: () => void;
  /**
   * Called when cloud backup cannot start (e.g. iCloud unavailable).
   * Must NOT clear the backup reminder or navigate back as a success.
   */
  onUnavailable?: () => void;
  delaySetPassword?: boolean;
  /** Seed phrase for existing user backup (from authentication) */
  seedPhraseData?: string;
  /** Skip keyring creation after backup (for existing user flow) */
  skipKeyringCreation?: boolean;
  /**
   * Legacy entry points (e.g. PreCreateSeedPhraseScreen) keep the seed in the
   * native pre-mnemonic store instead of copying it into createAddressProc.
   */
  fromPreMnemonic?: boolean;
}

export const SeedPhraseBackupToCloud: React.FC<Props> = ({
  onDone,
  onUnavailable,
  delaySetPassword,
  seedPhraseData: externalSeedPhrase,
  skipKeyringCreation = false,
  fromPreMnemonic = false,
}) => {
  const createAddressProc = useCreateAddressProc();

  const { seedPharseData, addressList, confirmPassword } = createAddressProc;

  const isExistingUserBackup = externalSeedPhrase !== undefined;

  const {
    seedPhrase,
    alias,
    address,
    accountsToCreate = [],
  } = useMemo(() => {
    // For existing user backup, use the provided seed phrase
    if (isExistingUserBackup) {
      return {
        seedPhrase: externalSeedPhrase,
        alias: '',
        address: '',
        accountsToCreate: [] as never[],
      };
    }
    // For new user flow, use data from createAddressProc
    return {
      seedPhrase: seedPharseData,
      alias: addressList?.[0]?.aliasName || '',
      address: addressList?.[0]?.address || '',
      accountsToCreate: addressList || [],
    };
  }, [externalSeedPhrase, isExistingUserBackup, seedPharseData, addressList]);

  const { t } = useTranslation();
  const mountedRef = React.useRef(true);
  React.useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const handleUpload = React.useCallback(
    async (password: string) => {
      if (!password) {
        toast.show('must have password');
        return;
      }

      try {
        if (!isExistingUserBackup && !fromPreMnemonic && delaySetPassword) {
          const res = await confirmPassword();
          if (!res) {
            return; // error set password
          }
        }

        let uploadSeed = seedPhrase;
        if (fromPreMnemonic) {
          uploadSeed = (await apiMnemonic.getPreMnemonics()) as string;
          if (!mountedRef.current) {
            return;
          }
          if (!uploadSeed) {
            toast.error(
              t('page.newAddress.seedPhrase.backupErrorCloudNotAvailable'),
            );
            return;
          }
        }

        const filename = await saveMnemonicToCloud({
          mnemonic: uploadSeed,
          password,
        });
        // check if the mnemonic is uploaded successfully
        const files = await getBackupsFromCloud([filename]);
        await decryptFiles({ password, files });
        if (fromPreMnemonic && !mountedRef.current) {
          return;
        }
        toast.success(
          IS_IOS
            ? t('page.newAddress.seedPhrase.backupSuccessICloud')
            : t('page.newAddress.seedPhrase.backupSuccessGDrive'),
        );

        if (fromPreMnemonic) {
          // Derive the account from the same generated seed, then publish only
          // if this sheet is still the active flow after the awaited lookups.
          const Keyring = (await keyringServiceApi.getKeyringClassForType(
            KEYRING_CLASS.MNEMONIC,
          )) as any;
          if (!mountedRef.current) {
            return;
          }
          const keyring = new Keyring({
            mnemonic: uploadSeed,
            passphrase: '',
          });
          const accounts: {
            address: string;
            aliasName: string;
            index?: number;
          }[] = (keyring?.getAddresses(0, 1) ?? []).map((acc: any) => ({
            address: acc.address,
            aliasName: '',
            index: acc.index,
          }));
          if (!accounts.length) {
            toast.error(t('page.newAddress.seedPhrase.backupFailedTitle'));
            return;
          }
          const preMnemonicAddress = accounts[0].address;
          await addKeyringAndactiveAndPersistAccounts(
            uploadSeed,
            '',
            accounts,
            true,
          );
          if (!mountedRef.current) {
            return;
          }
          await keyringServiceApi.removePreMnemonics();
          if (!mountedRef.current) {
            return;
          }
          onDone();
          replaceToFirst(RootNames.StackAddress, {
            screen: RootNames.ImportSuccess2024,
            params: {
              type: KEYRING_TYPE.HdKeyring,
              brandName: KEYRING_CLASS.MNEMONIC,
              isFirstImport: true,
              isFirstCreate: true,
              address: [preMnemonicAddress],
              mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
                mnemonics: uploadSeed,
                passphrase: '',
              }),
              isExistedKR: false,
              alias: '',
            },
          });
          return;
        }

        onDone();

        // Only create keyring for new user flow (not for existing user backup)
        if (
          !isExistingUserBackup &&
          !skipKeyringCreation &&
          !delaySetPassword
        ) {
          const mnemonics = seedPhrase;
          const passphrase = '';
          await addKeyringAndactiveAndPersistAccounts(
            mnemonics,
            passphrase,
            accountsToCreate,
            true,
          );
          await keyringServiceApi.removePreMnemonics();
          replaceToFirst(RootNames.StackAddress, {
            screen: RootNames.ImportSuccess2024,
            params: {
              type: KEYRING_TYPE.HdKeyring,
              brandName: KEYRING_CLASS.MNEMONIC,
              isFirstImport: true,
              isFirstCreate: true,
              address: [address],
              mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
                mnemonics,
                passphrase,
              }),
              isExistedKR: false,
              alias,
            },
          });
        }
      } catch (e) {
        toast.error(t('page.newAddress.seedPhrase.backupFailedTitle'));
      }
    },
    [
      onDone,
      t,
      seedPhrase,
      address,
      alias,
      accountsToCreate,
      confirmPassword,
      isExistingUserBackup,
      skipKeyringCreation,
      delaySetPassword,
      fromPreMnemonic,
    ],
  );

  React.useEffect(() => {
    detectCloudIsAvailable().then(isAvailable => {
      if (!isAvailable) {
        toast.error(
          t('page.newAddress.seedPhrase.backupErrorCloudNotAvailable'),
        );
        (onUnavailable || onDone)();
      }
    });
  }, [onDone, onUnavailable, t]);

  return (
    <View>
      <BackupUnlockScreen onConfirm={handleUpload} />
    </View>
  );
};
