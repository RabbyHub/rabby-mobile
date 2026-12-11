import React, { useCallback } from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { KeyringAccountWithAlias, useBackupReminder } from '@/hooks/account';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { navigateDeprecated } from '@/utils/navigation';
import { isNarrowScreenWidth, RootNames } from '@/constant/layout';
import { useTranslation } from 'react-i18next';
import { apiPrivateKey } from '@/core/apis';
import { useEnterPassphraseModal } from '@/hooks/useEnterPassphraseModal';
import { createGetStylesTurbo } from '@/utils/styles';
import { Card } from '../Card';
import { Item } from './Item';
import { AuthenticationModal2024 } from '@/components/AuthenticationModal/AuthenticationModal2024';
import { BackupBadge } from './BackupBadge';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import * as SecretVault from '@/core/utils/secretVault';

interface AddressInfoProps {
  account: KeyringAccountWithAlias;
  onCancel: () => void;
}

export const AddressBackupItem: React.FC<AddressInfoProps> = props => {
  const { account, onCancel } = props;
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const invokeEnterPassphrase = useEnterPassphraseModal('address');
  const needsBackupReminder = useBackupReminder(account);

  const handlePressBackupPrivateKey = useCallback(() => {
    let data = '';

    AuthenticationModal2024.show({
      confirmText: t('global.confirm'),
      cancelText: t('global.Cancel'),
      title: t('page.addressDetail.backup-private-key'),
      validationHandler: async (password: string) => {
        data = await apiPrivateKey.getPrivateKey(password, {
          address: account.address,
          type: account.type,
        });

        if (account.type === KEYRING_TYPE.HdKeyring) {
          await invokeEnterPassphrase(account.address);
        }
      },
      onFinished(ctx) {
        if (ctx.hasSetupCustomPassword && !data) {
          return;
        }
        onCancel();
        navigateDeprecated(RootNames.StackAddress, {
          screen: RootNames.BackupPrivateKey,
          params: {
            privateKeyVaultId: SecretVault.store(data),
          },
        });
      },
    });
  }, [account.address, account.type, invokeEnterPassphrase, onCancel, t]);

  const handlePressBackupSeedPhrase = useCallback(async () => {
    if (!(await ensureWalletUnlockedForAction())) {
      return;
    }

    navigateDeprecated(RootNames.Backup, {
      address: account.address,
      type: account.type,
      brandName: account.brandName,
    });
  }, [account.address, account.type, account.brandName]);

  if (
    account.type !== KEYRING_TYPE.HdKeyring &&
    account.type !== KEYRING_TYPE.SimpleKeyring
  ) {
    return null;
  }

  return (
    <Card style={styles.card}>
      {account.type === KEYRING_TYPE.HdKeyring && (
        <Item
          label={t('page.addressDetail.backup-seed-phrase')}
          value={needsBackupReminder ? <BackupBadge /> : null}
          labelNumberOfLines={2}
          labelBox
          valueGrow
          style={styles.seedPhraseItem}
          showArrow
          onPress={handlePressBackupSeedPhrase}
        />
      )}

      {(account.type === KEYRING_TYPE.SimpleKeyring ||
        account.type === KEYRING_TYPE.HdKeyring) && (
        <Item
          label={t('page.addressDetail.backup-private-key')}
          showArrow
          onPress={handlePressBackupPrivateKey}
        />
      )}
    </Card>
  );
};

const getStyle = createGetStylesTurbo(({ windowWidth }) => ({
  card: {
    gap: 24,
    marginHorizontal: 16,
    width: 'auto',
  },
  // Only the 375pt tier needs the tighter row: it leaves enough room for the
  // English label and the backup chip to stay on one line. Wider screens keep
  // the Item default. See `IPHONE_SCREEN_TIERS` in `@/constant/layout`.
  seedPhraseItem: { gap: isNarrowScreenWidth(windowWidth) ? 6 : 8 },
}));
