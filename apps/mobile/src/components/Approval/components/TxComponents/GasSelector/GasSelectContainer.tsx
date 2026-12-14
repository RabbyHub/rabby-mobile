import BigNumber from 'bignumber.js';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { GasLevel } from '@rabby-wallet/rabby-api/dist/types';
import { getGasLevelI18nKey } from '@/utils/trans';
import {
  NativeSyntheticEvent,
  StyleSheet,
  TextInputChangeEventData,
  TextInputSubmitEditingEventData,
  TouchableOpacity,
  View,
} from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { Skeleton } from '@rneui/themed';
import { calcGasEstimated } from '@/utils/time';
import { createGetStylesTurbo } from '@/utils/styles';
import { Text, RNGHTextInput as TextInput } from '@/components/Typography';
import { IS_ANDROID } from '@/core/native/utils';

export interface GasSelectorResponse extends GasLevel {
  gasLimit: number;
  nonce: number;
  maxPriorityFee: number;
}

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  card: {
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
    borderColor: 'transparent',
    borderWidth: 1,
    paddingTop: 14,
    paddingBottom: 12,
  },
  cardActive: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-default'],
    shadowColor: 'transparent',
  },
  cardItem: {},
  cardItemTitle: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 12,
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    lineHeight: 14,
    fontWeight: '500',
  },
  cardItemText: {
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    margin: 0,
    height: 16,
    lineHeight: 16,
    padding: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
    marginTop: 4,
  },
  cardItemTextActive: {},
  cardItemPlaceholder: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  cardBodyDisabled: {},
  cardTime: {
    marginTop: 2,
  },
  cardTimeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
    marginTop: 0,
  },
  cardTimeLoader: {
    marginTop: 2,
    alignItems: 'center',
  },
}));

export const GasSelectContainer = ({
  gasList,
  selectedGas,
  panelSelection,
  customGas,
  customGasConfirm = () => null,
  handleCustomGasChange,
  disabled,
  isSelectCustom,
  notSelectCustomGasAndIsNil,
  isLoadingGas,
  customGasEstimated,
}: {
  gasList: GasLevel[];
  selectedGas: GasLevel | null;
  panelSelection: (
    e: React.MouseEvent<HTMLDivElement, MouseEvent>,
    item: GasLevel,
  ) => void;
  customGas: string | number | undefined;
  customGasConfirm?: (
    e: NativeSyntheticEvent<TextInputSubmitEditingEventData>,
  ) => void;
  handleCustomGasChange: (
    e: NativeSyntheticEvent<TextInputChangeEventData>,
  ) => void;
  disabled?: boolean;
  isSelectCustom?: boolean;
  notSelectCustomGasAndIsNil?: boolean;
  isLoadingGas?: boolean;
  customGasEstimated?: number;
}) => {
  const { styles } = useThemeTurbo({
    getStyle: getStyles,
  });
  const { t } = useTranslation();
  const customerInputRef = useRef<TextInput>(null);
  const handlePanelSelection = (e, item) => {
    if (disabled) {
      return;
    }
    return panelSelection(e, item);
  };

  return (
    <View
      style={StyleSheet.flatten([
        styles.cardBody,
        disabled && styles.cardBodyDisabled,
      ])}>
      {gasList.map((item, idx) => (
        <TouchableOpacity
          key={`gas-item-${item.level}-${idx}`}
          style={StyleSheet.flatten([
            styles.card,
            (isSelectCustom
              ? item.level === 'custom'
              : selectedGas?.level === item.level) && styles.cardActive,
          ])}
          onPress={e => {
            handlePanelSelection(e, item);
            if (item.level === 'custom') {
              customerInputRef.current?.focus();
            } else {
              customerInputRef.current?.blur();
            }
          }}>
          <Text style={[styles.cardItem, styles.cardItemTitle]}>
            {t(getGasLevelI18nKey(item.level))}
          </Text>
          <View style={styles.cardItem}>
            {item.level === 'custom' ? (
              notSelectCustomGasAndIsNil ? (
                <Text
                  style={StyleSheet.flatten({
                    textAlign: 'center',
                  })}>
                  -
                </Text>
              ) : (
                <>
                  {IS_ANDROID && !customGas && (
                    <Text
                      accessible={false}
                      pointerEvents="none"
                      style={[styles.cardItemText, styles.cardItemPlaceholder]}>
                      0
                    </Text>
                  )}
                  <BottomSheetTextInput
                    keyboardType="numeric"
                    style={StyleSheet.flatten([
                      styles.cardItemText,
                      selectedGas?.level === item.level &&
                        styles.cardItemTextActive,
                    ])}
                    defaultValue={customGas ? customGas.toString() : ''}
                    onChange={handleCustomGasChange}
                    // onSubmitEditing={customGasConfirm}
                    onFocus={e => handlePanelSelection(e, item)}
                    ref={customerInputRef}
                    // autoFocus={selectedGas?.level === item.level}
                    // disabled={disabled}
                    placeholder={IS_ANDROID ? undefined : '0'}
                    selectTextOnFocus
                  />
                </>
              )
            ) : (
              <Text
                style={StyleSheet.flatten([
                  styles.cardItemText,
                  selectedGas?.level === item.level &&
                    styles.cardItemTextActive,
                ])}>
                {new BigNumber(item.price / 1e9).toFixed()}
              </Text>
            )}

            <View style={styles.cardTime}>
              {item.level === 'custom' ? (
                notSelectCustomGasAndIsNil ? null : isLoadingGas ? (
                  <View style={styles.cardTimeLoader}>
                    <Skeleton width={44} height={12} />
                  </View>
                ) : (
                  <Text style={styles.cardTimeText}>
                    {calcGasEstimated(customGasEstimated)}
                  </Text>
                )
              ) : (
                <Text style={styles.cardTimeText}>
                  {calcGasEstimated(item.estimated_seconds)}
                </Text>
              )}
            </View>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};
