import { useThemeTurbo } from '@/hooks/theme';
import * as ethUtil from 'ethereumjs-util';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { apiPrivateKey } from '@/core/apis';
import { navigateDeprecated, replaceToFirst } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useDuplicateAddressModal } from './components/DuplicateAddressModal';
import { useScanner } from '../Scanner/ScannerScreen';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import HelpIcon from '@/assets2024/icons/common/help.svg';
import PrivateKeyIcon from '@/assets2024/icons/common/private-key.svg';
import PasteButton from '@/components2024/PasteButton';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { NextInput } from '@/components2024/Form/Input';
import TouchableView from '@/components/Touchable/TouchableView';
import { RcIconScannerCC } from '@/assets/icons/address';
import { useSetPasswordFirst } from '@/hooks/useLock';
import { useImportAddressProc } from '@/hooks/address/useNewUser';
import {
  isNewlyInputTextSameWithContentFromClipboard,
  onPastedSensitiveData,
} from '@/utils/clipboard';
import { Text } from '@/components/Typography';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';

export const ImportPrivateKeyScreen2024 = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const { t } = useTranslation();
  const [privateKey, setPrivateKey] = React.useState<string>('');
  const [error, setError] = React.useState<string>();
  const duplicateAddressModal = useDuplicateAddressModal();
  const scanner = useScanner();

  const { shouldRedirectToSetPasswordBefore2024 } = useSetPasswordFirst();
  const { setConfirmCB } = useImportAddressProc();

  const importPrivateKey = React.useCallback(() => {
    return apiPrivateKey
      .importPrivateKey(privateKey)
      .then(([account]) => {
        replaceToFirst(RootNames.StackAddress, {
          screen: RootNames.ImportSuccess2024,
          params: {
            type: KEYRING_TYPE.SimpleKeyring,
            brandName: KEYRING_CLASS.PRIVATE_KEY,
            address: account?.address,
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

  const verfiyPrivateKey = React.useCallback(() => {
    const privateKeyPrefix = ethUtil.stripHexPrefix(privateKey);
    const buffer = Buffer.from(privateKeyPrefix, 'hex');
    try {
      if (!ethUtil.isValidPrivate(buffer)) {
        setError(t('background.error.invalidPrivateKey'));
        return false;
      }
      return true;
    } catch {
      setError(t('background.error.invalidPrivateKey'));
      return false;
    }
  }, [privateKey, t]);

  const handleConfirm = React.useCallback(async () => {
    // verify private key for setPassword
    if (!verfiyPrivateKey()) {
      return;
    }

    if (
      await shouldRedirectToSetPasswordBefore2024({
        backScreen: RootNames.ImportSuccess2024,
        isFirstImportPassword: true,
      })
    ) {
      setConfirmCB(importPrivateKey);
      return;
    }

    if (!(await ensureWalletUnlockedForAction())) {
      return;
    }

    importPrivateKey();
  }, [
    importPrivateKey,
    setConfirmCB,
    shouldRedirectToSetPasswordBefore2024,
    verfiyPrivateKey,
  ]);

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
      as="KeyboardAvoidingView"
      buttonProps={{
        title: t('global.Confirm'),
        onPress: handleConfirm,
        disabled: !privateKey || !!error,
        ...makeTestIDProps(E2E_ID.onboarding.privateKeySubmit),
      }}
      style={styles.screen}
      footerBottomOffset={56}
      footerContainerStyle={{
        paddingHorizontal: 20,
      }}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.container}>
          <View style={styles.topContent}>
            <PrivateKeyIcon style={styles.icon} />
            <View>
              <NextInput.TextArea
                style={styles.textContainer}
                inputStyle={styles.textArea}
                tipText={error}
                hasError={!!error}
                fieldErrorContainerStyle={styles.errorContainer}
                containerStyle={Object.assign(
                  {},
                  error
                    ? {}
                    : {
                        borderColor: 'transparent',
                      },
                )}
                inputProps={{
                  placeholder: 'Enter your private Key',
                  value: privateKey,
                  secureTextEntry: true,
                  textContentType: 'none',
                  blurOnSubmit: true,
                  returnKeyType: 'done',
                  ...makeTestIDProps(E2E_ID.onboarding.privateKeyInput),
                  onChangeText: (text: string) => {
                    setPrivateKey(text);
                    isNewlyInputTextSameWithContentFromClipboard(text).then(
                      isSame => {
                        if (isSame) {
                          onPastedSensitiveData({ type: 'seedPhrase' });
                        }
                      },
                    );
                  },
                }}
                // eslint-disable-next-line react/no-unstable-nested-components
                customIcon={ctx => (
                  <TouchableView
                    style={ctx.wrapperStyle}
                    onPress={() => {
                      navigateDeprecated(RootNames.Scanner);
                    }}>
                    <RcIconScannerCC
                      style={ctx.iconStyle}
                      color={colorsTurbo['neutral-title-1']}
                    />
                  </TouchableView>
                )}
              />
            </View>

            <PasteButton
              style={styles.pasteButton}
              onPaste={text => {
                setPrivateKey(text);
                onPastedSensitiveData({ type: 'privateKey' });
              }}
            />
          </View>
          <Pressable
            style={styles.tipWrapper}
            onPress={() => {
              const modalId = createGlobalBottomSheetModalTurbo({
                name: MODAL_NAMES.DESCRIPTION,
                title: t('page.newAddress.whatIsPrivateKey.title'),
                sections: [
                  {
                    description: t(
                      'page.newAddress.whatIsPrivateKey.description1',
                    ),
                  },
                  {
                    title: t('page.newAddress.whatIsPrivateKey.title2'),
                    description: t(
                      'page.newAddress.whatIsPrivateKey.description2',
                    ),
                  },
                  {
                    title: t('page.newAddress.whatIsPrivateKey.title3'),
                    description: t(
                      'page.newAddress.whatIsPrivateKey.description3',
                    ),
                  },
                  {
                    title: t('page.newAddress.whatIsPrivateKey.title4'),
                    description: t(
                      'page.newAddress.whatIsPrivateKey.description4',
                    ),
                  },
                ],
                bottomSheetModalProps: {
                  enableContentPanningGesture: true,
                  enablePanDownToClose: true,
                },
                nextButtonProps: {
                  title: (
                    <Text style={styles.modalNextButtonText}>
                      {t('page.newAddress.whatIsPrivateKey.ButtonGotIt')}
                    </Text>
                  ),
                  titleStyle: StyleSheet.flatten([styles.modalNextButtonText]),
                  onPress: () => {
                    removeGlobalBottomSheetModalTurbo(modalId);
                  },
                },
              });
            }}>
            <Text style={styles.tip}>
              {t('page.newAddress.whatIsPrivateKey.title')}
            </Text>
            <HelpIcon style={styles.tipIcon} />
          </Pressable>
        </View>
      </TouchableWithoutFeedback>
    </FooterButtonScreenContainer>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  screen: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
    height: '100%',
    width: '100%',
    paddingHorizontal: 20,
  },
  topContent: {
    alignItems: 'center',
    flexShrink: 0,
  },
  icon: {
    width: 40,
    height: 40,
  },
  itemAddressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 4,
  },
  qAndASection: {
    marginBottom: 24,
  },
  textContainer: {
    marginTop: 20,
    backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
  },
  textArea: {
    marginTop: 14,
    paddingHorizontal: 20,
    backgroundColor: ctx.colors['neutral-card-1'],
  },
  errorContainer: {
    alignSelf: 'flex-start',
    paddingLeft: 0,
  },
  pasteButton: {
    marginTop: 58,
  },
  tipWrapper: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    width: '100%',
    marginBottom: 28,
  },
  tip: {
    color: ctx.colorsTurbo['neutral-info'],
    fontWeight: '400',
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
  },
  tipIcon: {
    width: 16,
    height: 16,
  },
  modalNextButtonText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    textAlign: 'center',
    color: ctx.colorsTurbo['neutral-InvertHighlight'],
    backgroundColor: ctx.colorsTurbo['brand-default'],
  },
}));
