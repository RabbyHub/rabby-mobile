import { RcArrowRight2CC } from '@/assets/icons/common';
import { RcIconGooglePayCC } from '@/assets2024/icons/gas-account';
import { Button } from '@/components2024/Button';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, TouchableOpacity, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
} from '@/constant/layout';

export const GasAccountDepositTipSelect: React.FC<{
  onSelect(type: 'token' | 'pay'): void;
}> = ({ onSelect }) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle: getStyles,
  });

  return (
    <KeyboardAwareScrollView
      enableOnAndroid
      scrollEnabled={false}
      keyboardOpeningTime={0}
      contentContainerStyle={styles.container}>
      <View style={styles.containerHorizontal}>
        <Text style={styles.title}>
          {t('page.gasAccount.depositPopup.gasDepositTitle')}
        </Text>
        <Text style={styles.description}>
          {t('page.gasAccount.depositSelectPopup.desc')}
        </Text>
      </View>

      <View style={styles.accountDepositGroup}>
        <Button
          type="primary"
          onPress={() => {
            onSelect('pay');
          }}
          buttonStyle={styles.depositWithPayBtn}
          titleStyle={styles.btnTitle}
          title={
            <View style={styles.depositWithTitle}>
              <View style={styles.depositWithPayRow}>
                {Platform.OS === 'android' ? (
                  <>
                    <Text style={styles.btnTitle}>
                      {t('page.gasAccount.depositSelectPopup.buyWith')}
                    </Text>
                    <RcIconGooglePayCC />
                  </>
                ) : (
                  <Text style={styles.btnTitle}>
                    {t('page.gasAccount.depositSelectPopup.buyWithApple')}
                  </Text>
                )}
              </View>
              <Text style={styles.btnDesc}>
                {Platform.OS === 'ios'
                  ? t('page.gasAccount.depositPopup.applePayFeeDesc1')
                  : t('page.gasAccount.depositPopup.googlePayFeeDesc')}
              </Text>
            </View>
          }
        />
        <View style={styles.depositTokenBtnContainer}>
          <TouchableOpacity
            style={styles.depositTokenBtn}
            onPress={() => {
              onSelect('token');
            }}>
            <Text style={styles.depositTokenBtnText}>
              {t('page.gasAccount.depositSelectPopup.depositToken')}
            </Text>
            <RcArrowRight2CC color={colorsTurbo['neutral-body']} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAwareScrollView>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    width: '100%',
    flex: 1,
  },
  containerHorizontal: {
    paddingHorizontal: 20,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontStyle: 'normal',
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    marginBottom: 12,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontStyle: 'normal',
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
  },
  amountSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
  },
  amountButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: 60,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectedAmountButton: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-default'],
  },
  amountText: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 20,
  },

  tokenLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontStyle: 'normal',
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    marginBottom: 8,
    textAlign: 'left',
    width: '100%',
  },

  btnContainer: {
    marginTop: 30,
    paddingHorizontal: 20,
    justifyContent: 'flex-end',
  },

  accountDepositGroup: {
    flexDirection: 'column',
    gap: BOTTOM_BUTTON_GAP,
    width: '100%',
    marginTop: 30,
    paddingHorizontal: 20,
  },

  depositWithPayBtn: {
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    ...(isLight
      ? {
          backgroundColor: '#000',
        }
      : {
          backgroundColor: colorsTurbo['neutral-bg-2'],
          borderWidth: 1,
          borderColor: colorsTurbo['neutral-line'],
        }),
  },
  depositWithTitle: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
  },

  depositWithPayRow: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: BOTTOM_BUTTON_TEXT_SIZE,
    lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
    fontStyle: 'normal',
    fontWeight: '700',
    color: colorsTurbo['neutral-InvertHighlight'],
  },

  btnDesc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontStyle: 'normal',
    fontWeight: '400',
    color: colorsTurbo['neutral-InvertHighlight'],
    opacity: 0.6,
  },
  depositTokenBtnContainer: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  depositTokenBtn: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  depositTokenBtnText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontStyle: 'normal',
    fontWeight: '500',
    color: colorsTurbo['neutral-body'],
  },
}));
