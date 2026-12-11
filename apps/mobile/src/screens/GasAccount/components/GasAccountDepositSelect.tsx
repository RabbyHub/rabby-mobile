import { RcIconApple, RcIconGooglePayCC } from '@/assets2024/icons/gas-account';
import { Tip } from '@/components';
import { Button } from '@/components2024/Button';
import { useThemeTurbo } from '@/hooks/theme';
import { useGasAccountDepositAvailableTokens } from '@/screens/GasAccount/hooks/useDepositTokenAvailability';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InteractionManager, Platform, View } from 'react-native';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const GasAccountDepositSelect: React.FC<{
  onSelect(type: 'token' | 'pay'): void;
  minDepositPrice?: number;
  disableL2Deposit?: boolean;
}> = ({ onSelect, minDepositPrice, disableL2Deposit }) => {
  const { t } = useTranslation();
  const { styles, isLight } = useThemeTurbo({
    getStyle: getStyles,
  });
  const { bottom } = useSafeAreaInsets();
  const [showDisabledTip, setShowDisabledTip] = useState(false);
  const {
    tokenDisabled,
    checkIsExpireAndUpdate,
    refreshBridgeSupportTokenList,
  } = useGasAccountDepositAvailableTokens(minDepositPrice, {
    disableL2Deposit,
  });

  // The disabled state reads cached balances and support list; refresh them
  // here because a disabled button never reaches the token form's refresh.
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      Promise.allSettled([
        checkIsExpireAndUpdate(),
        refreshBridgeSupportTokenList(),
      ]);
    });

    return () => {
      task.cancel();
    };
  }, [checkIsExpireAndUpdate, refreshBridgeSupportTokenList]);

  useEffect(() => {
    if (!tokenDisabled) {
      setShowDisabledTip(false);
    }
  }, [tokenDisabled]);

  const handlePressDepositToken = useCallback(() => {
    if (tokenDisabled) {
      setShowDisabledTip(true);
      return;
    }

    onSelect('token');
  }, [onSelect, tokenDisabled]);

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: getBottomButtonBottomOffset(bottom) },
      ]}>
      <View style={styles.containerHorizontal}>
        <Text style={styles.title}>
          {t('page.gasAccount.depositPopup.gasDepositTitle')}
        </Text>
      </View>

      <View style={styles.accountDepositGroup}>
        <Button
          type="primary"
          onPress={handlePressDepositToken}
          titleStyle={styles.btnTitle}
          title={
            <Tip
              placement="top"
              childContentSpacing={20}
              isVisible={showDisabledTip}
              onClose={() => setShowDisabledTip(false)}
              content={
                <View style={styles.tipContent}>
                  <Text style={styles.tipText} numberOfLines={1}>
                    {t(
                      'page.gasAccount.depositSelectPopup.insufficientTokenBalance',
                    )}
                  </Text>
                </View>
              }
              contentStyle={styles.tipContentStyle}
              tooltipStyle={styles.tipTooltipStyle}>
              <View style={styles.depositWithTitle}>
                <Text style={styles.btnTitle}>
                  {t('page.gasAccount.depositSelectPopup.depositToken')}
                </Text>
              </View>
            </Tip>
          }
          buttonStyle={
            tokenDisabled
              ? [styles.depositTokenBtn, styles.depositTokenDisabledBtn]
              : styles.depositTokenBtn
          }
        />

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
                <Text style={[styles.btnTitle, styles.payTitle]}>
                  {t('page.gasAccount.depositWith')}
                </Text>
                {Platform.OS === 'android' ? (
                  <RcIconGooglePayCC color={isLight ? '#fff' : '#000'} />
                ) : (
                  <>
                    <RcIconApple color={isLight ? '#fff' : '#000'} />
                    <Text style={[styles.btnTitle, styles.payTitle]}>
                      {t('page.gasAccount.depositSelectPopup.appStore')}
                    </Text>
                  </>
                )}
              </View>
            </View>
          }
        />
      </View>
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    width: '100%',
    paddingBottom: 36,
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
    marginTop: 26,
    paddingHorizontal: 20,
    justifyContent: 'flex-end',
  },

  accountDepositGroup: {
    flexDirection: 'column',
    gap: BOTTOM_BUTTON_GAP,
    width: '100%',
    marginTop: 16,
    paddingHorizontal: 20,
  },

  depositWithPayBtn: {
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    ...(isLight
      ? {
          backgroundColor: '#000',
        }
      : {
          backgroundColor: '#fff',
          borderWidth: 1,
          borderColor: colorsTurbo['neutral-line'],
        }),
  },
  depositTokenBtn: {
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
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

  payTitle: {
    color: isLight ? '#fff' : '#000',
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
  depositTokenDisabledBtn: {
    backgroundColor: colorsTurbo['brand-disable'],
  },
  tipTooltipStyle: {
    shadowColor: 'rgba(0, 0, 0, 0.06)',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 20,
  },
  tipContentStyle: {
    backgroundColor: colorsTurbo['neutral-black'],
    borderRadius: 8,
    borderCurve: 'continuous',
    padding: 0,
  },
  tipContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tipText: {
    color: colorsTurbo['neutral-title-2'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'left',
  },
}));
