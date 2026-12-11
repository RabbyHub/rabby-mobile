import { Button } from '@/components2024/Button';
import { globalBottomSheetModalAddListenerOld } from '@/components/GlobalBottomSheetModalOld';
import { EVENT_NAMES } from '@/components/GlobalBottomSheetModalOld/types';
import { Tip } from '@/components/Tip';
import { useThemeTurbo, useThemeColorsOld } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { extend } from 'colord';
import mixPlugin from 'colord/plugins/mix';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { PropsWithAuthSession } from './ActionsContainer';
import { ActionsContainer } from './ActionsContainer';
import { GasLessAnimatedWrapper } from './GasLessComponents';
import { useSubmitAction } from './useSubmitAction';
import { Text } from '@/components/Typography';
import { BOTTOM_BUTTON_DOUBLE_HEIGHT } from '@/constant/layout';

extend([mixPlugin]);

export const SubmitActions: React.FC<PropsWithAuthSession> = ({
  USE_LAST_UNLOCKED_AUTH: useLastUnlockedAuth = true,
  disabledProcess,
  onSubmit,
  onCancel,
  tooltipContent,
  enableTooltip,
  gasLess,
  gasLessThemeColor,
  isGasNotEnough,
  isMiniSignTx,
  chain,
  isSwap,
}) => {
  const { t } = useTranslation();
  const [isSign, setIsSign] = React.useState(false);

  React.useEffect(() => {
    if (disabledProcess) {
      setIsSign(false);
    }
  }, [disabledProcess]);

  const handleClickSign = React.useCallback(() => {
    if (disabledProcess) {
      return;
    }
    setIsSign(true);
  }, [disabledProcess]);
  const colors = useThemeColorsOld();
  const { styles } = useThemeTurbo({ getStyle: getStylesTurbo });
  const [pressedConfirm, setPressedConfirm] = React.useState(false);
  const { submitText, SubmitIcon, onPress } = useSubmitAction({
    useLastUnlockedAuth,
  });
  const handlePress = React.useCallback(() => {
    if (disabledProcess || pressedConfirm) {
      return;
    }
    setPressedConfirm(true);
    globalBottomSheetModalAddListenerOld(
      EVENT_NAMES.DISMISS,
      () => {
        setPressedConfirm(false);
      },
      true,
    );
    onPress(onSubmit, () => setPressedConfirm(false));
  }, [onSubmit, setPressedConfirm, onPress, disabledProcess, pressedConfirm]);

  return (
    <ActionsContainer onCancel={onCancel} isMiniSignTx={isMiniSignTx}>
      {isSign ? (
        <Button
          disabled={disabledProcess || pressedConfirm}
          type="primary"
          height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
          buttonStyle={[styles.button, styles.buttonConfirm]}
          titleStyle={styles.buttonText}
          onPress={handlePress}
          title={
            <View style={styles.submitButtonWrapper}>
              {SubmitIcon && (
                <SubmitIcon
                  width={18}
                  height={18}
                  style={{
                    // @ts-expect-error
                    color: colors['neutral-title-2'],
                  }}
                />
              )}
              <Text style={styles.buttonText}>{submitText}</Text>
            </View>
          }
        />
      ) : (
        <View
          style={{
            flex: 1,
          }}>
          {/* @ts-ignore */}
          <Tip content={enableTooltip ? tooltipContent : undefined}>
            <View
              style={styles.buttonWrapper}
              // Let the surrounding Tip receive taps on the disabled button.
              pointerEvents={
                disabledProcess && enableTooltip && tooltipContent
                  ? 'none'
                  : 'auto'
              }>
              <GasLessAnimatedWrapper
                isGasNotEnough={isGasNotEnough}
                gasLessThemeColor={gasLessThemeColor}
                title={t('page.signFooterBar.signAndSubmitButton')}
                titleStyle={styles.buttonText}
                buttonStyle={styles.button}
                gasLess={gasLess}
                showOrigin={!gasLess}>
                <Button
                  disabled={disabledProcess}
                  type="primary"
                  height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
                  buttonStyle={[
                    styles.button,
                    gasLess && gasLessThemeColor
                      ? {
                          backgroundColor: gasLessThemeColor,
                          borderColor: gasLessThemeColor,
                        }
                      : {},
                  ]}
                  titleStyle={styles.buttonText}
                  onPress={handleClickSign}
                  title={t('page.signFooterBar.signAndSubmitButton')}
                />
              </GasLessAnimatedWrapper>
            </View>
          </Tip>
        </View>
      )}
    </ActionsContainer>
  );
};

const getStylesTurbo = createGetStylesTurbo(({ colorsTurbo }) => ({
  button: {
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  buttonConfirm: {
    width: 220,
  },
  buttonText: {
    color: colorsTurbo['neutral-InvertHighlight'],
    fontSize: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
  buttonWrapper: {},
  submitButtonWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
}));
