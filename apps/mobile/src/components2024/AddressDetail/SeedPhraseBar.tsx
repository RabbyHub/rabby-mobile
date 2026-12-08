import { apiMnemonic } from '@/core/apis';
import { useEnterPassphraseModal } from '@/hooks/useEnterPassphraseModal';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useTranslation } from 'react-i18next';
import ArrowSVG from '@/assets2024/icons/common/arrow-right-cc.svg';
import { TouchableOpacity } from 'react-native';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import { createGlobalBottomSheetModalTurbo } from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { Text } from '@/components/Typography';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import * as SecretVault from '@/core/utils/secretVault';
import { dismissImportMoreAddressPopup } from '@/hooks/useShowImportMoreAddressPopup';

interface Props {
  account: KeyringAccountWithAlias;
  onCancel: () => void;
}

export const SeedPhraseBar: React.FC<Props> = ({ account, onCancel }) => {
  const { address } = account;
  const { t } = useTranslation();
  const invokeEnterPassphrase = useEnterPassphraseModal('address');
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const goToHDManager = async () => {
    if (!(await ensureWalletUnlockedForAction())) {
      return;
    }

    const passphrase = await invokeEnterPassphrase(address);
    const mnemonics = await apiMnemonic.getMnemonicByAddress(address)!;
    const result = await apiMnemonic.generateKeyringWithMnemonic(
      mnemonics,
      passphrase,
    );
    const keyringId = result.keyringId;

    const id = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.IMPORT_MORE_ADDRESS,
      params: {
        type: KEYRING_TYPE.HdKeyring,
        mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
          mnemonics,
          passphrase: passphrase || '',
        }),
        keyringId: keyringId || undefined,
        isExistedKR: result.isExistedKR,
        account,
        brandName: KEYRING_CLASS.MNEMONIC,
      },
      onCancel: async () => {
        await dismissImportMoreAddressPopup(id);
        onCancel();
      },
    });
  };

  return (
    <TouchableOpacity onPress={goToHDManager} style={styles.main}>
      <Text style={styles.text}>
        {t('page.addressDetail.manage-addresses-under-this-seed-phrase')}{' '}
      </Text>
      <ArrowSVG
        style={styles.arrow}
        color={colorsTurbo['neutral-foot']}
        width={16}
        height={16}
      />
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  main: {
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
    gap: 8,
  },
  text: {
    fontSize: 16,
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 20,
    // Let long locales wrap and grow the bar naturally; the arrow keeps its
    // fixed slot on the right, so only the text side absorbs the width.
    flexShrink: 1,
    minWidth: 0,
  },
  arrow: {
    flexShrink: 0,
  },
}));
