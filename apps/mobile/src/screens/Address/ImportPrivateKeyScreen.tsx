import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PasteTextArea } from './components/PasteTextArea';
import { QandASection } from './components/QandASection';
import { FooterButtonScreenContainer } from '@/components/ScreenContainer/FooterButtonScreenContainer';
import { apiPrivateKey } from '@/core/apis';
import { navigateDeprecated } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useDuplicateAddressModal } from './components/DuplicateAddressModal';
import { useScanner } from '../Scanner/ScannerScreen';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    itemAddressWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 4,
    },
    qAndASection: {
      marginBottom: 24,
    },
    textArea: {
      marginBottom: 32,
    },
  });

export const ImportPrivateKeyScreen = () => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const { t } = useTranslation();
  const [privateKey, setPrivateKey] = React.useState<string>('');
  const [error, setError] = React.useState<string>();
  const duplicateAddressModal = useDuplicateAddressModal();
  const scanner = useScanner();

  const handleConfirm = React.useCallback(async () => {
    if (!(await ensureWalletUnlockedForAction())) {
      return;
    }

    apiPrivateKey
      .importPrivateKey(privateKey)
      .then(([account]) => {
        navigateDeprecated(RootNames.StackAddress, {
          screen: RootNames.ImportSuccess,
          params: {
            type: KEYRING_TYPE.SimpleKeyring,
            brandName: KEYRING_CLASS.PRIVATE_KEY,
            address: account.address,
          },
        });
      })
      .catch(err => {
        console.error(err);
        if (err.name === 'DuplicateAccountError') {
          duplicateAddressModal.show({
            address: err.message,
            brandName: KEYRING_CLASS.PRIVATE_KEY,
            type: KEYRING_TYPE.SimpleKeyring,
          });
        } else {
          setError(err.message);
        }
      });
  }, [duplicateAddressModal, privateKey]);

  React.useEffect(() => {
    setError(undefined);
  }, [privateKey]);

  React.useEffect(() => {
    if (scanner.text) {
      setError(undefined);
      setPrivateKey(scanner.text);
      scanner.clear();
    }
  }, [scanner]);

  return (
    <FooterButtonScreenContainer
      buttonText={t('global.Confirm')}
      onPressButton={handleConfirm}>
      <PasteTextArea
        style={styles.textArea}
        value={privateKey}
        onChange={setPrivateKey}
        placeholder="Enter your Private Key"
        error={error}
        enableScan
      />
      <QandASection
        style={styles.qAndASection}
        question={t('page.newAddress.privateKey.whatIsAPrivateKey.question')}
        answer={t('page.newAddress.privateKey.whatIsAPrivateKey.answer')}
      />
      <QandASection
        style={styles.qAndASection}
        question={t(
          'page.newAddress.privateKey.isItSafeToImportItInRabby.question',
        )}
        answer={t(
          'page.newAddress.privateKey.isItSafeToImportItInRabby.answer',
        )}
      />
    </FooterButtonScreenContainer>
  );
};
