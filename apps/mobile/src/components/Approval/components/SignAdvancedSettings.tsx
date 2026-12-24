import { Tip } from '@/components';
import {
  AppBottomSheetModal,
  AppBottomSheetModalTitle,
} from '@/components/customized/BottomSheet';
import { FooterButton } from '@/components/FooterButton/FooterButton';
import { MINIMUM_GAS_LIMIT } from '@/constant/gas';
import { useTheme2024 } from '@/hooks/theme';
import { BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import BigNumber from 'bignumber.js';
import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  NativeSyntheticEvent,
  StyleSheet,
  TextInputChangeEventData,
  TouchableOpacity,
  View,
} from 'react-native';
import { Card } from './Actions/components/Card';
import DescItem from './Actions/components/DescItem';
import { getStyle } from './TxComponents/GasSelector/styles';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { Text } from '@/components/Typography';

export interface AdvancedSettingsChange {
  gasLimit: number;
  nonce: number;
  gasLimitEdited: boolean;
  nonceEdited: boolean;
}

interface GasSelectorProps {
  minimumGasLimit?: number;
  gasLimit: string | undefined;
  onChange(gas: AdvancedSettingsChange): void;
  isReady: boolean;
  recommendGasLimit: number | string | BigNumber;
  recommendNonce: number | string | BigNumber;
  nonce: string;
  disableNonce: boolean;
  disabled?: boolean;
  manuallyChangeGasLimit: boolean;
}

export const SignAdvancedSettings = ({
  minimumGasLimit = MINIMUM_GAS_LIMIT,
  gasLimit,
  onChange,
  isReady,
  recommendGasLimit,
  recommendNonce,
  nonce,
  disableNonce,
  disabled,
  manuallyChangeGasLimit,
}: GasSelectorProps) => {
  const [visible, setVisible] = React.useState(false);
  const { t } = useTranslation();
  const [gasLimitDraft, setGasLimitDraft] = React.useState<string>();
  const afterGasLimit = gasLimitDraft ?? Number(gasLimit);
  const validGasLimit =
    Number.isSafeInteger(Number(afterGasLimit)) &&
    Number(afterGasLimit) >= minimumGasLimit;
  const { colors2024, classicalColors, styles } = useTheme2024({ getStyle });
  const [nonceDraft, setNonceDraft] = React.useState<number>();
  const customNonce = nonceDraft ?? Number(nonce);
  const [isFirstTimeLoad, setIsFirstTimeLoad] = React.useState(true);
  const [validateStatus, setValidateStatus] = React.useState<
    Record<string, { status: any; message: string | null }>
  >({
    gasLimit: {
      status: 'success',
      message: null,
    },
    nonce: {
      status: 'success',
      message: null,
    },
  });

  const modalRef = React.useRef<AppBottomSheetModal>(null);
  React.useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  const handleSetRecommendTimes = () => {
    if (disabled) return;
    const value = new BigNumber(recommendGasLimit).times(1.5).toFixed(0);
    setGasLimitDraft(value);
  };

  const formValidator = () => {
    const newValue: Record<string, { status: any; message: string | null }> = {
      ...validateStatus,
      gasLimit: {
        status: 'success',
        message: null,
      },
      nonce: {
        status: 'success',
        message: null,
      },
    };

    if (!afterGasLimit) {
      newValue.gasLimit = {
        status: 'error',
        message: t('page.signTx.gasLimitEmptyAlert'),
      };
    } else if (!validGasLimit) {
      newValue.gasLimit = {
        status: 'error',
        message: t('page.signTx.gasLimitMinValueAlert', {
          min: minimumGasLimit,
        }),
      };
    }
    if (new BigNumber(customNonce).lt(recommendNonce) && !disableNonce) {
      newValue.nonce = {
        status: 'error',
        // @ts-expect-error
        message: t('page.signTx.nonceLowerThanExpect', [
          new BigNumber(recommendNonce).toString(),
        ]),
      };
    }

    setValidateStatus(newValue);
  };

  const handleConfirmGas = () => {
    onChange({
      gasLimit: Number(afterGasLimit),
      nonce: Number(customNonce),
      gasLimitEdited: gasLimitDraft !== undefined,
      nonceEdited: nonceDraft !== undefined,
    });
  };

  const handleGasLimitChange = (
    e: NativeSyntheticEvent<TextInputChangeEventData>,
  ) => {
    if (/^\d*$/.test(e.nativeEvent.text)) {
      setGasLimitDraft(e.nativeEvent.text);
    }
  };

  const handleCustomNonceChange = (
    e: NativeSyntheticEvent<TextInputChangeEventData>,
  ) => {
    if (/^\d*$/.test(e.nativeEvent.text)) {
      setNonceDraft(Number(e.nativeEvent.text));
    }
  };

  const handleModalConfirmGas = () => {
    if (!validGasLimit) return;
    handleConfirmGas();
    setVisible(false);
  };

  React.useEffect(() => {
    formValidator();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimumGasLimit, validGasLimit, afterGasLimit, customNonce]);

  React.useEffect(() => {
    if (isReady && isFirstTimeLoad) {
      setIsFirstTimeLoad(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  return (
    <>
      <Card
        headline={t('page.signTx.advancedSettings')}
        onAction={() => {
          setGasLimitDraft(undefined);
          setNonceDraft(undefined);
          setVisible(true);
        }}
        hasDivider={manuallyChangeGasLimit}>
        {manuallyChangeGasLimit && (
          <View style={styles.cardBody}>
            <DescItem>
              <Text style={styles.cardBodyText}>
                {t('page.signTx.manuallySetGasLimitAlert')} {Number(gasLimit)}
              </Text>
            </DescItem>
          </View>
        )}
      </Card>

      <AppBottomSheetModal
        enableDynamicSizing
        keyboardBlurBehavior="restore"
        onDismiss={() => setVisible(false)}
        ref={modalRef}
        {...makeBottomSheetProps({
          colors: colors2024,
          linearGradientType: 'bg2',
        })}>
        <BottomSheetView style={styles.cardModal}>
          <AppBottomSheetModalTitle
            style={{ paddingTop: 8 }}
            title={t('page.signTx.advancedSettings')}
          />

          <View style={styles.cardMain}>
            <View>
              <Tip
                content={
                  disabled
                    ? t('page.signTx.gasNotRequireForSafeTransaction')
                    : undefined
                }>
                <Text
                  style={StyleSheet.flatten([
                    styles.gasLimitLabelText,
                    disabled && styles.gasLimitLabelTextDisabled,
                  ])}>
                  {t('page.signTx.gasLimitTitle')}
                </Text>
                <BottomSheetTextInput
                  keyboardType="number-pad"
                  style={styles.gasLimitInput}
                  value={afterGasLimit.toString()}
                  onChange={handleGasLimitChange}
                />
              </Tip>
              <View
                style={StyleSheet.flatten({
                  overflow: 'hidden',
                  height: 25,
                })}>
                {validateStatus.gasLimit.message ? (
                  <Text
                    style={StyleSheet.flatten([
                      styles.tip,
                      {
                        color: classicalColors['red-default'],
                      },
                    ])}>
                    {validateStatus.gasLimit.message}
                  </Text>
                ) : (
                  <View
                    style={StyleSheet.flatten({
                      flexDirection: 'row',
                      alignItems: 'baseline',
                    })}>
                    <Text
                      style={StyleSheet.flatten([
                        styles.tip,
                        disabled && styles.tipDisabled,
                      ])}>
                      <Trans
                        i18nKey="page.signTx.recommendGasLimitTip"
                        values={{
                          est: Number(recommendGasLimit),
                          current: new BigNumber(afterGasLimit)
                            .div(recommendGasLimit)
                            .toFixed(1),
                        }}
                      />
                    </Text>
                    <TouchableOpacity onPress={handleSetRecommendTimes}>
                      <Text
                        style={StyleSheet.flatten([
                          styles.tip,
                          styles.recommendTimes,
                          disabled && styles.tipDisabled,
                        ])}>
                        1.5x
                      </Text>
                    </TouchableOpacity>
                    <Text
                      style={StyleSheet.flatten([
                        styles.tip,
                        disabled && styles.tipDisabled,
                      ])}>
                      .
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <View
              style={StyleSheet.flatten({
                opacity: disableNonce ? 0.5 : 1,
              })}>
              <Text style={styles.nonceTitle}>
                {t('page.signTx.nonceTitle')}
              </Text>
              <BottomSheetTextInput
                keyboardType="number-pad"
                style={styles.gasLimitInput}
                value={customNonce.toString()}
                onChange={handleCustomNonceChange}
                // disabled={disableNonce}
              />
              {validateStatus.nonce.message ? (
                <Text
                  style={StyleSheet.flatten([
                    styles.tip,
                    {
                      color: classicalColors['red-default'],
                    },
                  ])}>
                  {validateStatus.nonce.message}
                </Text>
              ) : (
                <Text style={styles.tip}>
                  {t('page.signTx.gasLimitModifyOnlyNecessaryAlert')}
                </Text>
              )}
            </View>
          </View>
          <FooterButton
            footerStyle={styles.footer}
            title={t('global.confirm')}
            onPress={handleModalConfirmGas}
            disabled={!isReady || !validGasLimit}
          />
        </BottomSheetView>
      </AppBottomSheetModal>
    </>
  );
};
