import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => {
  return {
    container: {
      flex: 1,
      height: '100%',
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    scrollViewContent: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 16,
      flexGrow: 1,
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colorsTurbo['neutral-title-1'],
      marginBottom: 24,
      textAlign: 'center',
    },
    cardList: {
      gap: 16,
    },
    modeCard: {
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colorsTurbo['neutral-bg-2'],
      borderWidth: 1,
      borderColor: colorsTurbo['neutral-bg-2'],
    },
    modeCardActive: {
      // borderColor: colorsTurbo['brand-default'],
      // backgroundColor: isLight
      //   ? colorsTurbo['brand-light-1']
      //   : colorsTurbo['neutral-bg-2'],
    },
    modeHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      // justifyContent: 'flex-start',
      gap: 12,
      // marginBottom: 8,
    },
    modeTitle: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    textWrapper: {
      flex: 1,
      flexDirection: 'column',
      gap: 4,
    },
    modeDesc: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: colorsTurbo['neutral-foot'],
    },
    radioOuter: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderCurve: 'continuous',
      borderWidth: 2,
      borderColor: colorsTurbo['neutral-line'],
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterActive: {
      borderColor: 'rgba(80, 210, 193, 0.4)',
    },
    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderCurve: 'continuous',
      backgroundColor: '#50D2C1',
    },
    footer: {
      marginTop: 'auto',
      backgroundColor: colorsTurbo['neutral-bg-1'],
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
  };
});

export const PerpMarginModePopup: React.FC<{
  visible: boolean;
  selectedMarginMode: 'cross' | 'isolated';
  onConfirm: (mode: 'cross' | 'isolated') => void;
  onClose: () => void;
}> = ({ visible, selectedMarginMode, onConfirm, onClose }) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const [selectedMode, setSelectedMode] = React.useState<'cross' | 'isolated'>(
    selectedMarginMode,
  );
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle,
  });
  const { t } = useTranslation();

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  React.useEffect(() => {
    if (visible) {
      setSelectedMode(selectedMarginMode);
    }
  }, [visible, selectedMarginMode]);

  const handleConfirm = useMemoizedFn(() => {
    onConfirm(selectedMode);
  });

  const isCross = selectedMode === 'cross';

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: 'bg1',
      })}
      onDismiss={onClose}
      snapPoints={[510]}>
      <AutoLockView style={styles.container}>
        <View>
          <Text style={styles.title}>
            {t('page.perpsDetail.PerpsPosition.marginMode')}
          </Text>
        </View>
        <View style={styles.cardList}>
          <TouchableOpacity
            onPress={() => {
              setSelectedMode('cross');
            }}
            style={[styles.modeCard, isCross ? styles.modeCardActive : null]}>
            <View style={styles.modeHeader}>
              <View
                style={[
                  styles.radioOuter,
                  isCross ? styles.radioOuterActive : null,
                ]}>
                {isCross ? <View style={styles.radioInner} /> : null}
              </View>
              <View style={styles.textWrapper}>
                <Text style={styles.modeTitle}>
                  {t('page.perpsDetail.PerpMarginModePopup.crossTitle')}
                </Text>
                <Text style={styles.modeDesc}>
                  {t('page.perpsDetail.PerpMarginModePopup.crossDesc')}
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setSelectedMode('isolated');
            }}
            style={[styles.modeCard, !isCross ? styles.modeCardActive : null]}>
            <View style={styles.modeHeader}>
              <View
                style={[
                  styles.radioOuter,
                  !isCross ? styles.radioOuterActive : null,
                ]}>
                {!isCross ? <View style={styles.radioInner} /> : null}
              </View>
              <View style={styles.textWrapper}>
                <Text style={styles.modeTitle}>
                  {t('page.perpsDetail.PerpMarginModePopup.isolatedTitle')}
                </Text>
                <Text style={styles.modeDesc}>
                  {t('page.perpsDetail.PerpMarginModePopup.isolatedDesc')}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>
        <View style={styles.footer}>
          <Button
            type="hyperliquid"
            title={t('global.confirm')}
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
            onPress={handleConfirm}
          />
        </View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
};
