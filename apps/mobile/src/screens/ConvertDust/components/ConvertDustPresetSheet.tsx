import React, { useEffect, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';

export type ConvertDustPresetOption = {
  label: string;
  value: string;
};

export function ConvertDustPresetSheet({
  visible,
  title,
  value,
  options,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  value: string;
  options: readonly ConvertDustPresetOption[];
  onCancel: () => void;
  onConfirm: (value: string) => void;
}) {
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const { styles } = useThemeTurbo({ getStyle });
  const [draftValue, setDraftValue] = useState(value);
  const { t } = useTranslation();

  useEffect(() => {
    if (visible) {
      setDraftValue(value);
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [value, visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      index={0}
      snapPoints={[258]}
      onDismiss={onCancel}
      // backgroundStyle={styles.sheetBackground}
    >
      <BottomSheetView style={[styles.presetSheet]}>
        <Text style={styles.presetSheetTitle}>{title}</Text>
        <View style={styles.presetOptions}>
          {options.map(option => {
            const selected = draftValue === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                onPress={() => setDraftValue(option.value)}
                style={[
                  styles.presetOption,
                  selected && styles.presetOptionActive,
                ]}>
                <Text
                  style={[
                    styles.presetOptionText,
                    selected && styles.presetOptionTextActive,
                  ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.presetActions}>
          <TouchableOpacity
            style={[styles.presetActionButton, styles.presetCancelButton]}
            onPress={onCancel}>
            <Text style={[styles.presetActionText, styles.presetCancelText]}>
              {t('global.Cancel')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.presetActionButton, styles.presetConfirmButton]}
            onPress={() => onConfirm(draftValue)}>
            <Text style={[styles.presetActionText, styles.presetConfirmText]}>
              {t('global.Confirm')}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
}

export const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  sheetBackground: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  sheet: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderCurve: 'continuous',
  },
  sheetHandle: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  sheetHandleIndicator: {
    width: 50,
    height: 6,
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-line'],
  },
  presetSheet: {
    paddingTop: 20,
    paddingHorizontal: 19,
  },
  presetSheetTitle: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    textAlign: 'center',
  },
  stopSheetDesc: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    marginTop: 12,
    textAlign: 'center',
  },
  presetOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 25,
  },
  presetOption: {
    flex: 1,
    height: 40,
    borderRadius: 6,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderWidth: 1,
    borderColor: 'transparent',
  },
  presetOptionActive: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-light-2'],
  },
  presetOptionText: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  presetOptionTextActive: {
    color: colorsTurbo['brand-default'],
  },
  presetActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 25,
  },
  presetActionButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetCancelButton: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
  },
  presetConfirmButton: {
    backgroundColor: colorsTurbo['brand-default'],
  },
  stopButton: {
    backgroundColor: colorsTurbo['red-default'],
  },
  presetActionText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
  },
  presetCancelText: {
    color: colorsTurbo['neutral-title-1'],
  },
  presetConfirmText: {
    color: colorsTurbo['neutral-InvertHighlight'],
  },
}));
