import React, { useMemo } from 'react';
import IconArrowdown from '@/assets/icons/approval/arrow-down.svg';
import { useTranslation } from 'react-i18next';
import {
  SIGN_PERMISSION_TYPES,
  SIGN_PERMISSION_OPTIONS,
} from '@/constant/permission';
import { getIsShowTestnetSnapshot } from '@/core/serviceApi/preference';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useTheme2024 } from '@/hooks/theme';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import {
  AppBottomSheetModal,
  AppBottomSheetModalTitle,
} from '@/components/customized/BottomSheet';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { Radio } from '@/components/Radio';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    container: {
      display: 'flex',
      alignItems: 'center',
      shadowColor: 'black',
      shadowOffset: { width: 0, height: -8 },
      shadowRadius: 24,
      shadowOpacity: 0.1,
      backgroundColor: colors['neutral-card-1'],
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
      flexDirection: 'row',
    },
    radioText: {
      fontSize: 15,
      fontWeight: '500',
      color: colors['neutral-title-1'],
      flex: 1,
    },
    radioGroup: {
      flexDirection: 'row',
      borderColor: colors['neutral-line'],
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingVertical: 17,
    },
    modalContainer: {
      paddingHorizontal: 20,
    },
    radioGroupContainer: {
      backgroundColor: colors['neutral-card-2'],
      borderRadius: 8,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      overflow: 'hidden',
    },
    title: {
      fontSize: 13,
      color: colors['neutral-body'],
      lineHeight: 18,
    },
    value: {
      display: 'flex',
      alignItems: 'center',
      marginLeft: 'auto',
      gap: 2,
      fontSize: 15,
      fontWeight: '500',
      color: colors['neutral-title-1'],
      lineHeight: 18,
      flexDirection: 'row',
    },
  });

interface SignTestnetPermissionProps {
  value?: SIGN_PERMISSION_TYPES;
  onChange?: (value: SIGN_PERMISSION_TYPES) => void;
}
export const SignTestnetPermission = ({
  value: _value,
  onChange,
}: SignTestnetPermissionProps) => {
  const { classicalColors: colors, colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const isShowTestnet = getIsShowTestnetSnapshot();
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const value = _value || SIGN_PERMISSION_TYPES.MAINNET_AND_TESTNET;

  const { t } = useTranslation();
  const options = useMemo(
    () =>
      SIGN_PERMISSION_OPTIONS.map(item => {
        return {
          ...item,
          label: t(`constant.SIGN_PERMISSION_OPTIONS.${item.value}` as const),
        };
      }),
    [t],
  );
  const label = React.useMemo(() => {
    return options.find(item => item.value === value)?.label;
  }, [value, options]);

  if (!isShowTestnet) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {t('page.connect.SignTestnetPermission.title')}
      </Text>
      <TouchableOpacity
        style={styles.value}
        onPress={() => {
          modalRef.current?.present();
        }}>
        <Text style={styles.value}>{label}</Text>
        <IconArrowdown />
      </TouchableOpacity>

      <AppBottomSheetModal
        ref={modalRef}
        snapPoints={[300]}
        {...makeBottomSheetProps({
          colors: colors2024,
        })}>
        <BottomSheetView style={styles.modalContainer}>
          <AppBottomSheetModalTitle
            style={{ paddingTop: 8 }}
            title={t('page.connect.SignTestnetPermission.title')}
          />

          <View style={styles.radioGroupContainer}>
            {options.map(item => {
              return (
                <View key={item.value} style={styles.radioGroup}>
                  <Radio
                    title={item.label}
                    right
                    iconRight
                    textStyle={styles.radioText}
                    checked={value === item.value}
                    onPress={_ => {
                      onChange?.(item.value);
                      modalRef.current?.dismiss();
                    }}
                  />
                </View>
              );
            })}
          </View>
        </BottomSheetView>
      </AppBottomSheetModal>
    </View>
  );
};
