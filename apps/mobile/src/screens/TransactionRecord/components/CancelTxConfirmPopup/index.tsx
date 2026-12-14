import { RcIconRightCC } from '@/assets/icons/common';
import { RcIconWarningCC } from '@/assets2024/icons/common';
import { AppBottomSheetModal } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { Tip } from '@/components/Tip';
import { FooterButtonGroup } from '@/components2024/FooterButtonGroup';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { CANCEL_TX_TYPE } from '@/constant';
import type { TransactionHistoryItem } from '@/core/services/transactionHistory';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { Text } from '@/components/Typography';

export const CancelTxConfirmPopupContent = ({
  onClose,
  onConfirm,
}: {
  onClose?(): void;
  onConfirm?(): void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <AutoLockView>
      <View style={styles.header}>
        <Text style={styles.title}>
          {t('page.activities.signedTx.CancelTxConfirmPopup.title')}
        </Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.desc}>
          {t('page.activities.signedTx.CancelTxConfirmPopup.desc')}
        </Text>
        <View style={styles.alert}>
          <RcIconWarningCC color={colorsTurbo['red-default']} />
          <View style={styles.alertContent}>
            <Text style={styles.alertText}>
              {t('page.activities.signedTx.CancelTxConfirmPopup.warning')}
            </Text>
          </View>
        </View>
      </View>
      <FooterButtonGroup
        style={styles.footer}
        onCancel={onClose}
        onConfirm={onConfirm}
      />
    </AutoLockView>
  );
};

export const CancelTxConfirmPopup = ({
  visible,
  onClose,
  onConfirm,
}: {
  visible?: boolean;
  onClose?(): void;
  onConfirm?(): void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  return (
    <AppBottomSheetModal
      onDismiss={onClose}
      ref={modalRef}
      {...makeBottomSheetProps({
        linearGradientType: 'bg1',
        colors: colorsTurbo,
      })}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}>
      <BottomSheetScrollView style={styles.popup}>
        <CancelTxConfirmPopupContent onClose={onClose} onConfirm={onConfirm} />
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  popup: {
    margin: 0,
    height: '100%',
    minHeight: 364,
  },
  header: {
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    paddingBottom: 0,
  },
  body: {
    paddingHorizontal: 24,
  },
  desc: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    marginBottom: 24,
  },
  alert: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['red-light-1'],
    padding: 8,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  alertContent: { flex: 1 },
  alertText: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    color: colorsTurbo['red-default'],
  },
  footer: {
    paddingTop: 30,
    paddingBottom: 56,
    paddingHorizontal: 24,
  },
}));
