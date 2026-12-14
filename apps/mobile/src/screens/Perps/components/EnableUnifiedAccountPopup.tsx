/* eslint-disable react-native/no-inline-styles */
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Text } from '@/components/Typography';
import AutoLockView from '@/components/AutoLockView';
import RcIconTips from '@/assets2024/icons/perps/IconTips.svg';
import {
  BOTTOM_BUTTON_DOUBLE_HEIGHT,
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
} from '@/constant/layout';

export const EnableUnifiedAccountPopup: React.FC<{
  visible?: boolean;
  onClose(): void;
  onConfirm(): Promise<void>;
}> = ({ visible, onClose, onConfirm }) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);

  React.useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss();
    }
  }, [visible]);

  const handleConfirm = useCallback(async () => {
    try {
      setIsLoading(true);
      await onConfirm();
    } finally {
      setIsLoading(false);
    }
  }, [onConfirm]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      onDismiss={onClose}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: 'bg1',
      })}
      enableDynamicSizing>
      <AutoLockView as="BottomSheetView" style={styles.container}>
        <Text style={styles.title}>
          {t('page.perps.EnableUnifiedAccount.title')}
        </Text>
        <Text style={styles.desc}>
          {t('page.perps.EnableUnifiedAccount.desc')}
        </Text>
        <View style={styles.importantContainer}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
            }}>
            <RcIconTips />
            <Text style={styles.importantTitle}>
              {t('page.perps.EnableUnifiedAccount.important')}
            </Text>
          </View>
          <Text style={styles.importantDesc}>
            {t('page.perps.EnableUnifiedAccount.importantTips')}
          </Text>
        </View>
        <View style={styles.footer}>
          <View style={{ flex: 1 }}>
            <Button
              style={styles.footerBtn}
              height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              onPress={onClose}
              title={t('page.perps.EnableUnifiedAccount.cancel')}
              type="hyperliquid-light"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              style={styles.footerBtn}
              height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              onPress={handleConfirm}
              title={t('page.perps.EnableUnifiedAccount.confirm')}
              type="hyperliquid"
              loading={isLoading}
            />
          </View>
        </View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    marginBottom: 16,
  },
  desc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    marginBottom: 16,
  },
  importantContainer: {
    gap: 2,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-5']
      : colorsTurbo['neutral-bg-3'],
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 12,
    marginBottom: 24,
  },
  importantTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  importantDesc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  footer: {
    flexDirection: 'row' as const,
    gap: BOTTOM_BUTTON_GAP,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingBottom: 0,
  },
  footerBtn: {
    flex: 1,
  },
}));
