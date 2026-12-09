import { useTheme2024 } from '@/hooks/theme';
import React, { useCallback, useDeferredValue, useMemo } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { navigateDeprecated, replaceToFirst } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { useScanner } from '../Scanner/ScannerScreen';
import PasteButton from '@/components2024/PasteButton';
import { NextInput } from '@/components2024/Form/Input';
import { createGetStyles2024 } from '@/utils/styles';
import { Keyboard, Pressable, TouchableOpacity, View } from 'react-native';
import { apiPrivateKey, apiMnemonic } from '@/core/apis';
import { validateAndCleanMnemonic } from '@/core/apis/mnemonic';
import { requestKeyring } from '@/core/apis/keyring';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { RcIconScannerCC } from '@/assets/icons/address';
import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { onPastedSensitiveData } from '@/utils/clipboard';
import { Text } from '@/components/Typography';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamsList } from '@/navigation-type';
import { useDuplicateAddressModal } from './components/DuplicateAddressModal';
import { useShowImportMoreAddressPopup } from '@/hooks/useShowImportMoreAddressPopup';
import * as SecretVault from '@/core/utils/secretVault';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import { cleanPrivateKeySecret } from './secretKind';
import { IS_ANDROID } from '@/core/native/utils';
import {
  isKeyringPersistenceError,
  keyringServiceApi,
} from '@/core/serviceApi/keyring';
import { toast } from '@/components2024/Toast';

/** Toast position at the top of screen */
const TOAST_POSITION_TOP = 30;

// Android needs touch-start dismissal without Pressable claiming the swipe.
const Container = IS_ANDROID ? View : Pressable;

/**
 * Reported error wording only. Detection itself never guesses from separators:
 * a 64-hex key can contain a line break and is still a private key.
 */
const hasWordSeparators = (text: string) => /[\s,]/.test(text);

type ScreenProps = NativeStackScreenProps<RootStackParamsList, 'ImportSecret'>;

export const ImportSecret = ({ route }: ScreenProps) => {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const navigation = useNavigation<ScreenProps['navigation']>();
  const duplicateAddressModal = useDuplicateAddressModal();
  const { showImportMorePopup } = useShowImportMoreAddressPopup();

  const { entryType, flow } = route.params ?? {};
  const isInAppFlow = flow === 'in_app';

  const [input, setInput] = React.useState<string>('');
  const [inputError, setInputError] = React.useState<string>();
  const [importing, setImporting] = React.useState(false);

  const scanner = useScanner();

  // The entry card picks the copy and the accepted secret type; without one the
  // merged page detects the secret from the input.
  const placeholder = useMemo(
    () =>
      t(
        entryType === 'privateKey'
          ? 'page.newUserOnboarding.importSecret.privateKeyPlaceholder'
          : entryType === 'seedPhrase'
          ? 'page.newUserOnboarding.importSecret.seedPhrasePlaceholder'
          : 'page.newUserOnboarding.importSecret.placeholder',
      ),
    [entryType, t],
  );

  const handleInputChange = useCallback((text: string) => {
    setInputError(undefined);
    setInput(text);
  }, []);

  const handlePaste = useCallback(
    (text: string) => {
      handleInputChange(text);
      onPastedSensitiveData({
        type:
          entryType ??
          (cleanPrivateKeySecret(text) ? 'privateKey' : 'seedPhrase'),
        toastOptions: { position: TOAST_POSITION_TOP },
      });
    },
    [entryType, handleInputChange],
  );

  const importMnemonic = useCallback(
    async (cleanedMnemonic: string) => {
      if (!isInAppFlow) {
        // Onboarding flow: store in SecretVault and navigate to SetupWallet
        const vaultId = SecretVault.store(cleanedMnemonic);
        navigation.navigate(RootNames.SetupWallet, {
          seedPhraseVaultId: vaultId,
        });
        return;
      }

      // Import directly and navigate to success screen
      try {
        await keyringServiceApi.assertPersistenceWritable();
        if (!(await ensureWalletUnlockedForAction())) {
          return;
        }
        const { keyringId, isExistedKR } =
          await apiMnemonic.generateKeyringWithMnemonic(
            cleanedMnemonic,
            '',
            true,
          );
        const firstAddress = await requestKeyring(
          KEYRING_TYPE.HdKeyring,
          'getAddresses',
          keyringId ?? null,
          0,
          1,
        );
        try {
          const importedAccounts = await requestKeyring(
            KEYRING_TYPE.HdKeyring,
            'getAccounts',
            keyringId ?? null,
          );
          if (
            !importedAccounts ||
            (importedAccounts?.length < 1 && !!firstAddress?.length)
          ) {
            await new Promise(resolve => setTimeout(resolve, 1));
            await apiMnemonic.activeAndPersistAccountsByMnemonics(
              cleanedMnemonic,
              '',
              firstAddress as any,
              true,
            );
            return replaceToFirst(RootNames.StackAddress, {
              screen: RootNames.ImportSuccess2024,
              params: {
                type: KEYRING_TYPE.HdKeyring,
                brandName: KEYRING_CLASS.MNEMONIC,
                isFirstImport: true,
                address: [firstAddress?.[0].address],
                mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
                  mnemonics: cleanedMnemonic,
                  passphrase: '',
                }),
                keyringId: keyringId || undefined,
                isExistedKR,
              },
            });
          }
        } catch (error) {
          if (isKeyringPersistenceError(error)) {
            throw error;
          }
          console.log('error', error);
        }
        // If account already exists, show import more popup
        showImportMorePopup({
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
          mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
            mnemonics: cleanedMnemonic,
            passphrase: '',
          }),
          keyringId: keyringId || undefined,
        });
      } catch (error) {
        if ((error as any)?.name === 'DuplicateAccountError') {
          duplicateAddressModal.show({
            address: (error as any).message,
            brandName: KEYRING_CLASS.MNEMONIC,
            type: KEYRING_TYPE.HdKeyring,
          });
        } else if (isKeyringPersistenceError(error)) {
          toast.show(t('global.failed'));
        } else {
          console.error(error);
        }
      }
    },
    [duplicateAddressModal, isInAppFlow, navigation, showImportMorePopup, t],
  );

  const importPrivateKey = useCallback(
    async (cleanedPrivateKey: string) => {
      if (!isInAppFlow) {
        // Onboarding flow: store in SecretVault and navigate to SetupWallet
        const vaultId = SecretVault.store(cleanedPrivateKey);
        navigation.navigate(RootNames.SetupWallet, {
          privateKeyVaultId: vaultId,
        });
        return;
      }

      // Import directly and navigate to success screen
      try {
        await keyringServiceApi.assertPersistenceWritable();
        if (!(await ensureWalletUnlockedForAction())) {
          return;
        }
        const [account] = await apiPrivateKey.importPrivateKey(
          cleanedPrivateKey,
        );
        replaceToFirst(RootNames.StackAddress, {
          screen: RootNames.ImportSuccess2024,
          params: {
            type: KEYRING_TYPE.SimpleKeyring,
            brandName: KEYRING_CLASS.PRIVATE_KEY,
            address: account?.address,
          },
        });
      } catch (error) {
        if ((error as any)?.name === 'DuplicateAccountError') {
          duplicateAddressModal.show({
            address: (error as any).message,
            brandName: KEYRING_CLASS.PRIVATE_KEY,
            type: KEYRING_TYPE.SimpleKeyring,
          });
        } else if (isKeyringPersistenceError(error)) {
          toast.show(t('global.failed'));
        } else {
          console.error(error);
        }
      }
    },
    [duplicateAddressModal, isInAppFlow, navigation, t],
  );

  const readMnemonic = useCallback(
    (raw: string) => {
      try {
        return validateAndCleanMnemonic(raw);
      } catch (error) {
        setInputError(
          error instanceof Error
            ? error.message
            : t('background.error.invalidMnemonic'),
        );
        return undefined;
      }
    },
    [t],
  );

  const readPrivateKey = useCallback(
    (raw: string) => {
      const cleanedPrivateKey = cleanPrivateKeySecret(raw);
      if (cleanedPrivateKey === undefined) {
        setInputError(t('background.error.invalidPrivateKey'));
      }
      return cleanedPrivateKey;
    },
    [t],
  );

  const handleConfirmImpl = useCallback(async () => {
    const raw = input.trim();

    // A dedicated entry page only accepts the secret its card promised.
    if (entryType === 'seedPhrase') {
      const cleanedMnemonic = readMnemonic(raw);
      if (cleanedMnemonic === undefined) {
        return;
      }

      await importMnemonic(cleanedMnemonic);
      return;
    }

    if (entryType === 'privateKey') {
      const cleanedPrivateKey = readPrivateKey(raw);
      if (cleanedPrivateKey === undefined) {
        return;
      }

      await importPrivateKey(cleanedPrivateKey);
      return;
    }

    // The merged page detects the secret from its content. Private keys go
    // first: they normalize to a strict 64-hex scalar even when the clipboard
    // wrapped them across lines, while a mnemonic always fails that check.
    const cleanedPrivateKey = cleanPrivateKeySecret(raw);
    if (cleanedPrivateKey !== undefined) {
      await importPrivateKey(cleanedPrivateKey);
      return;
    }

    const cleanedMnemonic = readMnemonic(raw);
    if (cleanedMnemonic !== undefined) {
      await importMnemonic(cleanedMnemonic);
      return;
    }

    // Both detectors rejected the input. `readMnemonic` already reported the
    // mnemonic error; describe a secret without word separators as a bad key.
    if (!hasWordSeparators(raw)) {
      setInputError(t('background.error.invalidPrivateKey'));
    }
  }, [
    entryType,
    importMnemonic,
    importPrivateKey,
    input,
    readMnemonic,
    readPrivateKey,
    t,
  ]);

  const handleConfirm = React.useCallback(async () => {
    if (importing) {
      return;
    }

    setImporting(true);
    try {
      await handleConfirmImpl();
    } finally {
      setImporting(false);
    }
  }, [handleConfirmImpl, importing]);

  // Handle scanner result
  React.useEffect(() => {
    if (scanner.text) {
      handleInputChange(scanner.text);
      scanner.clear();
    }
  }, [scanner, handleInputChange]);

  // Navigate to CreateNewWallet
  const handleCreateNewWallet = React.useCallback(() => {
    navigation.navigate(RootNames.SetupWallet);
  }, [navigation]);

  const isConfirmDisabled = useMemo(
    () => !input.trim() || !!inputError,
    [input, inputError],
  );

  const deferredHasInputContent = useDeferredValue(!!input.trim());

  return (
    <FooterButtonScreenContainer
      as="KeyboardAvoidingView"
      buttonProps={{
        title: t('global.Confirm'),
        onPress: handleConfirm,
        disabled: isConfirmDisabled || importing,
        loading: importing,
        ...makeTestIDProps(E2E_ID.onboarding.privateKeySubmit),
      }}
      style={styles.screen}
      footerBottomOffset={48}>
      <Container
        accessible={false}
        style={styles.container}
        onTouchStart={IS_ANDROID ? Keyboard.dismiss : undefined}
        onPress={IS_ANDROID ? undefined : Keyboard.dismiss}>
        <View style={styles.content}>
          <View style={styles.topContent}>
            <NextInput.TextArea
              style={styles.textContainer}
              tipText={inputError}
              hasError={!!inputError}
              inputStyle={styles.textArea}
              fieldErrorContainerStyle={styles.errorContainer}
              containerStyle={inputError ? undefined : styles.textContainerIdle}
              inputProps={{
                placeholder,
                value: input,
                secureTextEntry: true,
                textContentType: 'none',
                blurOnSubmit: true,
                returnKeyType: 'done',
                rejectResponderTermination: false,
                ...makeTestIDProps(E2E_ID.onboarding.privateKeyInput),
                onChangeText: handleInputChange,
              }}
              // eslint-disable-next-line react/no-unstable-nested-components
              customIcon={ctx => (
                <View style={[ctx.wrapperStyle, styles.inputActions]}>
                  <PasteButton
                    style={styles.pasteButton}
                    onPaste={handlePaste}
                  />
                  <TouchableOpacity
                    style={styles.scanButton}
                    onPress={() => {
                      navigateDeprecated(RootNames.Scanner);
                    }}
                    hitSlop={18}>
                    <RcIconScannerCC
                      style={ctx.iconStyle}
                      color={colors2024['neutral-title-1']}
                    />
                  </TouchableOpacity>
                </View>
              )}
            />
          </View>
        </View>

        {/* Create New Wallet Link - hidden for in_app flow */}
        {!isInAppFlow && !deferredHasInputContent && (
          <View style={styles.linkWrapper}>
            <Text style={styles.linkText}>
              <Trans
                i18nKey="page.newUserOnboarding.common.orYouCanCreateNewWallet"
                t={t}
                components={{
                  clickable: (
                    <Text
                      key="clickable"
                      style={styles.linkTextHighlight}
                      onPress={handleCreateNewWallet}
                      suppressHighlighting
                    />
                  ),
                }}
              />
            </Text>
          </View>
        )}
      </Container>
    </FooterButtonScreenContainer>
  );
};

const getStyles = createGetStyles2024(ctx => ({
  screen: {
    backgroundColor: ctx.colors2024['neutral-bg-1'],
  },
  container: {
    flex: 1,
    position: 'relative',
    height: '100%',
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  content: {
    flex: 1,
    alignItems: 'center',
  },
  topContent: {
    alignItems: 'center',
    width: '100%',
  },
  textContainer: {
    marginTop: 0,
    backgroundColor: ctx.colors2024['neutral-bg-2'],
  },
  textContainerIdle: {
    borderColor: 'transparent',
  },
  textArea: {
    marginTop: 14,
    paddingHorizontal: 20,
  },
  inputActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  pasteButton: {
    borderWidth: 0,
    minWidth: 0,
    paddingHorizontal: 0,
    gap: 4,
  },
  scanButton: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  errorContainer: {
    alignSelf: 'flex-start',
    paddingLeft: 0,
  },
  linkWrapper: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  linkText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    color: ctx.colors2024['neutral-secondary'],
  },
  linkTextHighlight: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    color: ctx.colors2024['brand-default'],
  },
}));
