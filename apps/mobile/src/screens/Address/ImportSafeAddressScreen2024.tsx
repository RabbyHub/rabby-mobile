import { Text } from '@/components';
import { RootNames } from '@/constant/layout';
import { apisSafe } from '@/core/apis/safe';
import { useThemeTurbo } from '@/hooks/theme';
import { replaceToFirst } from '@/utils/navigation';
import { isValidAddress } from '@ethereumjs/util';
import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useMemoizedFn, useRequest } from 'ahooks';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, TouchableWithoutFeedback, View } from 'react-native';
import { Spin } from '../TransactionRecord/components/Spin';
import { useDuplicateAddressModal } from './components/DuplicateAddressModal';
import { GnosisScrollableChainList } from './components/GnosisScrollableChainList';
import { createGetStylesTurbo } from '@/utils/styles';
import { NextInput } from '@/components2024/Form/Input';
import PasteButton from '@/components2024/PasteButton';
import { ellipsisAddress } from '@/utils/address';

export const ImportSafeAddressScreen2024 = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const [input, setInput] = React.useState('');
  const [error, setError] = React.useState<string>();
  const { t } = useTranslation();

  const {
    data: chainList,
    runAsync,
    loading,
  } = useRequest(
    async (address: string) => {
      const res = await apisSafe.fetchGnosisChainList(address);
      if (!res.length) {
        throw new Error('This address is not a valid safe address');
      }
      return res;
    },
    {
      manual: true,
      debounceWait: 500,
      onBefore() {
        setError('');
      },
      onError(e) {
        setError(e.message);
      },
      onSuccess() {
        setError('');
      },
    },
  );

  const handleChange = useMemoizedFn(text => {
    const value = text;
    setInput(value);
    if (!value) {
      setError(t('page.importSafe.error.required'));
      return;
    }
    if (!isValidAddress(value)) {
      setError(t('page.importSafe.error.invalid'));
      return;
    }
    runAsync(value);
  });
  const duplicateAddressModal = useDuplicateAddressModal();

  const handleNext = async () => {
    Keyboard.dismiss();
    try {
      await apisSafe.importGnosisAddress(
        input,
        (chainList || []).map(chain => chain.network),
      );
      replaceToFirst(RootNames.StackAddress, {
        screen: RootNames.ImportSuccess2024,
        params: {
          type: KEYRING_TYPE.GnosisKeyring,
          address: input,
          brandName: KEYRING_CLASS.GNOSIS,
          alias: ellipsisAddress(input),
          supportChainList: chainList,
        },
      });
    } catch (err: any) {
      if (err.name === 'DuplicateAccountError') {
        duplicateAddressModal.show({
          address: err.message,
          brandName: KEYRING_CLASS.GNOSIS,
          type: KEYRING_TYPE.GnosisKeyring,
        });
      } else {
        setError(err?.message || t('page.importSafe.error.invalid'));
      }
    }
  };

  return (
    <FooterButtonScreenContainer
      as="KeyboardAvoidingView"
      buttonProps={{
        title: t('global.Confirm'),
        onPress: handleNext,
        disabled:
          !input || !!error || loading || (chainList && chainList.length <= 0),
      }}
      style={styles.screen}
      footerBottomOffset={56}
      footerContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 16,
      }}>
      <View style={styles.container}>
        <View style={styles.topContent}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.centerAlign}>
              <NextInput.TextArea
                style={styles.textContainer}
                inputStyle={styles.textArea}
                tipText={''}
                hasError={!!error}
                fieldErrorTextStyle={styles.error}
                containerStyle={Object.assign(
                  {},
                  error
                    ? {}
                    : {
                        borderColor: 'transparent',
                      },
                )}
                inputProps={{
                  placeholder: 'Input safe address',
                  value: input,
                  blurOnSubmit: true,
                  returnKeyType: 'done',
                  onChangeText: handleChange,
                }}
              />
              <PasteButton
                style={styles.pasteButton}
                onPaste={text => {
                  handleChange(text);
                }}
              />
            </View>
          </TouchableWithoutFeedback>
          {loading ? (
            <View style={styles.loading}>
              <Spin
                style={styles.spin}
                color={colorsTurbo['neutral-secondary']}
              />
              <Text style={styles.loadingText}>
                {t('page.importSafe.loading')}
              </Text>
            </View>
          ) : (
            <>
              {error ? (
                <Text style={styles.errorMessage}>{error}</Text>
              ) : (
                !!chainList?.length && (
                  <GnosisScrollableChainList data={chainList} />
                )
              )}
            </>
          )}
        </View>
      </View>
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
    position: 'relative',
    height: '100%',
    width: '100%',
    paddingHorizontal: 20,
  },
  centerAlign: {
    alignItems: 'center',
  },
  topContent: {
    alignItems: 'center',
    width: '100%',
    flex: 1,
  },
  errorMessage: {
    color: ctx.colorsTurbo['red-default'],
    fontSize: 13,
    marginTop: 12,
    marginBottom: 16,
  },
  textContainer: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
  },
  textArea: {
    marginTop: 14,
    paddingHorizontal: 20,
    backgroundColor: ctx.colors['neutral-card-1'],
  },
  error: {
    textAlign: 'left',
  },
  pasteButton: {
    marginTop: 20,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  spin: {
    width: 16,
    height: 16,
  },
  loadingText: {
    color: ctx.colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
  },
}));
