import { useTheme2024 } from '@/hooks/theme';
import React, { useCallback, useEffect, useDeferredValue, useRef } from 'react';
import PagerView from 'react-native-pager-view';
import { useTranslation, Trans } from 'react-i18next';
import { navigateDeprecated, replaceToFirst } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { useScanner } from '../Scanner/ScannerScreen';
import PasteButton from '@/components2024/PasteButton';
import { NextInput } from '@/components2024/Form/Input';
import { createGetStyles2024 } from '@/utils/styles';
import { Keyboard, Pressable, TouchableOpacity, View } from 'react-native';
import { validateAndCleanPrivateKey } from '@/core/apis/privateKey';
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
import { IS_ANDROID } from '@/core/native/utils';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { HeaderBackButton } from '@/hooks/navigation';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import {
  isKeyringPersistenceError,
  keyringServiceApi,
} from '@/core/serviceApi/keyring';
import { toast } from '@/components2024/Toast';

/** Toast position at the top of screen */
const TOAST_POSITION_TOP = 30;

// Android needs touch-start dismissal without Pressable claiming the swipe.
const Container = IS_ANDROID ? View : Pressable;

export type TabType = 'seedPhrase' | 'privateKey';

// The header is declared once in the navigator options, so the selected tab must
// live outside the screen body (declarative header contract; QA 1344).
// Zustand is the project's state solution going forward; jotai is deprecated.
const importSecretTabStore = zCreate<{ tab: TabType }>(() => ({
  tab: 'seedPhrase',
}));

const useImportSecretTab = () =>
  useActivityStore(importSecretTabStore, state => state.tab, Object.is, {
    storeLabel: 'import-secret-tab',
  });

const setImportSecretTab = (tab: TabType) =>
  importSecretTabStore.setState({ tab });

type ScreenProps = NativeStackScreenProps<RootStackParamsList, 'ImportSecret'>;

export const ImportSecret = ({ route }: ScreenProps) => {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const navigation = useNavigation<ScreenProps['navigation']>();
  const duplicateAddressModal = useDuplicateAddressModal();
  const { showImportMorePopup } = useShowImportMoreAddressPopup();

  const { initialTab, flow } = route.params ?? {};
  const isInAppFlow = flow === 'in_app';

  const activeTab = useImportSecretTab();
  const setActiveTab = setImportSecretTab;
  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pagerRef = useRef<PagerView>(null);

  // Seed phrase state
  const [mnemonics, setMnemonics] = React.useState<string>('');
  const [mnemonicError, setMnemonicError] = React.useState<string>();

  // Private key state
  const [privateKey, setPrivateKey] = React.useState<string>('');
  const [privateKeyError, setPrivateKeyError] = React.useState<string>();
  const [importing, setImporting] = React.useState(false);

  const scanner = useScanner();

  // The header toggle writes the shared atom, so keep the pager and the error
  // state in sync with it here.
  React.useEffect(() => {
    pagerRef.current?.setPage(activeTab === 'seedPhrase' ? 0 : 1);
    setMnemonicError(undefined);
    setPrivateKeyError(undefined);
  }, [activeTab]);

  // Handle input change
  const handleInputChange = React.useCallback((tab: TabType, text: string) => {
    if (tab === 'seedPhrase') {
      setMnemonicError(undefined);
      setMnemonics(text);
    } else {
      setPrivateKeyError(undefined);
      setPrivateKey(text);
    }
  }, []);

  // Handle paste
  const handlePaste = React.useCallback((tab: TabType, text: string) => {
    if (tab === 'seedPhrase') {
      setMnemonicError(undefined);
      setMnemonics(text);
      onPastedSensitiveData({
        type: 'seedPhrase',
        toastOptions: { position: TOAST_POSITION_TOP },
      });
    } else {
      setPrivateKeyError(undefined);
      setPrivateKey(text);
      onPastedSensitiveData({
        type: 'privateKey',
        toastOptions: { position: TOAST_POSITION_TOP },
      });
    }
  }, []);

  const renderInputPage = useCallback(
    (tab: TabType) => {
      const isSeedPhrase = tab === 'seedPhrase';
      const inputError = isSeedPhrase ? mnemonicError : privateKeyError;
      const inputValue = isSeedPhrase ? mnemonics : privateKey;

      return (
        <View collapsable={false} key={tab} style={styles.pagerPage}>
          <View style={styles.topContent}>
            <NextInput.TextArea
              style={styles.textContainer}
              tipText={inputError}
              hasError={!!inputError}
              inputStyle={styles.textArea}
              containerStyle={Object.assign(
                {},
                inputError
                  ? {}
                  : {
                      borderColor: 'transparent',
                    },
              )}
              inputProps={{
                placeholder: t(
                  isSeedPhrase
                    ? 'page.newUserOnboarding.importSecret.seedPhrasePlaceholder'
                    : 'page.newUserOnboarding.importSecret.privateKeyPlaceholder',
                ),
                value: inputValue,
                secureTextEntry: true,
                textContentType: 'none',
                blurOnSubmit: true,
                returnKeyType: 'done',
                rejectResponderTermination: false,
                ...makeTestIDProps(
                  !isSeedPhrase ? E2E_ID.onboarding.privateKeyInput : null,
                ),
                onChangeText: (text: string) => handleInputChange(tab, text),
              }}
              // eslint-disable-next-line react/no-unstable-nested-components
              customIcon={ctx => (
                <TouchableOpacity
                  style={[ctx.wrapperStyle, styles.scanButtonHitArea]}
                  onPress={() => {
                    navigateDeprecated(RootNames.Scanner);
                  }}>
                  <RcIconScannerCC
                    style={ctx.iconStyle}
                    color={colors2024['neutral-title-1']}
                  />
                </TouchableOpacity>
              )}
            />

            <PasteButton
              style={styles.pasteButton}
              onPaste={text => handlePaste(tab, text)}
            />
          </View>
        </View>
      );
    },
    [
      colors2024,
      handleInputChange,
      handlePaste,
      mnemonicError,
      mnemonics,
      privateKey,
      privateKeyError,
      styles,
      t,
    ],
  );

  // Navigate to CreateNewWallet
  const handleCreateNewWallet = React.useCallback(() => {
    navigation.navigate(RootNames.SetupWallet);
  }, [navigation]);

  // Handle confirm button - navigate based on flow type
  const handleConfirmImpl = React.useCallback(async () => {
    if (activeTab === 'seedPhrase') {
      // Clean and validate mnemonic
      let cleanedMnemonic: string;
      try {
        cleanedMnemonic = validateAndCleanMnemonic(mnemonics);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : t('background.error.invalidMnemonic');
        setMnemonicError(message);
        return;
      }

      if (isInAppFlow) {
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
      } else {
        // Onboarding flow: store in SecretVault and navigate to SetupWallet
        const vaultId = SecretVault.store(cleanedMnemonic);
        navigation.navigate(RootNames.SetupWallet, {
          seedPhraseVaultId: vaultId,
        });
      }
    } else {
      // Clean and validate private key
      let cleanedPrivateKey: string;
      try {
        cleanedPrivateKey = validateAndCleanPrivateKey(privateKey);
      } catch {
        setPrivateKeyError(t('background.error.invalidPrivateKey'));
        return;
      }

      if (isInAppFlow) {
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
      } else {
        // Onboarding flow: store in SecretVault and navigate to SetupWallet
        const vaultId = SecretVault.store(cleanedPrivateKey);
        navigation.navigate(RootNames.SetupWallet, {
          privateKeyVaultId: vaultId,
        });
      }
    }
  }, [
    activeTab,
    mnemonics,
    privateKey,
    navigation,
    t,
    isInAppFlow,
    duplicateAddressModal,
    showImportMorePopup,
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
      handleInputChange(activeTab, scanner.text);
      scanner.clear();
    }
  }, [scanner, activeTab, handleInputChange]);

  const isConfirmDisabled = React.useMemo(() => {
    if (activeTab === 'seedPhrase') {
      return !mnemonics?.trim() || !!mnemonicError;
    }
    return !privateKey?.trim() || !!privateKeyError;
  }, [activeTab, mnemonics, mnemonicError, privateKey, privateKeyError]);

  const deferredHasInputContent = useDeferredValue(
    activeTab === 'seedPhrase' ? !!mnemonics?.trim() : !!privateKey?.trim(),
  );

  return (
    <FooterButtonScreenContainer
      as="KeyboardAvoidingView"
      buttonProps={{
        title: t('global.Confirm'),
        onPress: handleConfirm,
        disabled: isConfirmDisabled || importing,
        loading: importing,
        ...makeTestIDProps(
          activeTab === 'privateKey'
            ? E2E_ID.onboarding.privateKeySubmit
            : null,
        ),
      }}
      style={styles.screen}
      footerBottomOffset={48}>
      <Container
        accessible={false}
        style={styles.container}
        onTouchStart={IS_ANDROID ? Keyboard.dismiss : undefined}
        onPress={IS_ANDROID ? undefined : Keyboard.dismiss}>
        <View style={styles.content}>
          <PagerView
            ref={pagerRef}
            keyboardDismissMode="on-drag"
            style={styles.pager}
            initialPage={initialTab === 'privateKey' ? 1 : 0}
            onPageSelected={({ nativeEvent }) => {
              setActiveTab(
                nativeEvent.position === 1 ? 'privateKey' : 'seedPhrase',
              );
              setMnemonicError(undefined);
              setPrivateKeyError(undefined);
            }}>
            {renderInputPage('seedPhrase')}
            {renderInputPage('privateKey')}
          </PagerView>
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

/**
 * Header title for the import-secret screen, declared once in the navigator
 * options (declarative header contract).
 *
 * The row draws its own back button and centres the segmented toggle between two
 * equal slots, so on a narrow device (iPhone SE, QA 1344) the toggle stays
 * centred instead of being pushed right by the native back-item inset.
 */
export const ImportSecretHeader = () => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();
  return (
    <View style={[styles.headerOuter, { paddingTop: headerTop }]}>
      <ImportSecretHeaderToggle columnInset={columnInset} />
    </View>
  );
};

const ImportSecretHeaderToggle = ({
  columnInset,
}: {
  columnInset: { left: number; right: number };
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const activeTab = useImportSecretTab();
  const setActiveTab = setImportSecretTab;

  return (
    <View
      style={[
        styles.headerRow,
        {
          paddingLeft: 16 + columnInset.left,
          paddingRight: 16 + columnInset.right,
        },
      ]}>
      <HeaderBackButton
        style={styles.headerBack}
        tintColor={colors2024['neutral-title-1']}
      />
      <View style={styles.headerToggleArea}>
        <View style={styles.tabContainer}>
          <CustomTouchableOpacity
            as="RNGHTouchableOpacity"
            activeOpacity={1}
            style={[styles.tab, activeTab === 'seedPhrase' && styles.tabActive]}
            onPress={() => setActiveTab('seedPhrase')}>
            <Text
              style={[
                styles.tabText,
                activeTab === 'seedPhrase' && styles.tabTextActive,
              ]}>
              {t('page.manageAddress.seed-phrase')}
            </Text>
          </CustomTouchableOpacity>
          <CustomTouchableOpacity
            as="RNGHTouchableOpacity"
            activeOpacity={1}
            style={[styles.tab, activeTab === 'privateKey' && styles.tabActive]}
            onPress={() => setActiveTab('privateKey')}
            {...makeTestIDProps(E2E_ID.onboarding.privateKeyTab)}>
            <Text
              style={[
                styles.tabText,
                activeTab === 'privateKey' && styles.tabTextActive,
              ]}>
              {t('page.manageAddress.private-key')}
            </Text>
          </CustomTouchableOpacity>
        </View>
      </View>
      <View style={styles.headerSpacer} />
    </View>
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
  pager: {
    flex: 1,
    width: '100%',
  },
  pagerPage: {
    flex: 1,
    alignItems: 'center',
  },
  topContent: {
    alignItems: 'center',
    width: '100%',
  },
  headerOuter: {
    backgroundColor: ctx.colors2024['neutral-bg-1'],
  },
  headerRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  headerBack: {
    // 44x44 tap target: the icon stays 24x24 at the left edge of the box and the
    // box spills 20pt into the free space to its right. `marginRight: -20`
    // cancels that spill so the centred tab pill keeps its exact position.
    width: 44,
    height: 44,
    marginRight: -20,
    alignItems: 'flex-start',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerToggleArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 24,
    height: 24,
    flexShrink: 0,
  },
  tabContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ctx.colors2024['neutral-bg-2'],
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 4,
    gap: 4,
  },
  tab: {
    height: 34,
    paddingHorizontal: 16,
    paddingVertical: 3,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    backgroundColor: ctx.colors2024['brand-light-1'],
  },
  tabText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    color: ctx.colors2024['neutral-secondary'],
  },
  tabTextActive: {
    color: ctx.colors2024['brand-default'],
    fontWeight: '700',
  },
  textContainer: {
    marginTop: 0,
    backgroundColor: ctx.colors2024['neutral-bg-2'],
  },
  textArea: {
    marginTop: 14,
    paddingHorizontal: 20,
  },
  scanButtonHitArea: {
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    paddingRight: 14,
    paddingBottom: 14,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  pasteButton: {
    marginTop: 50,
  },
  error: {
    textAlign: 'left',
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
