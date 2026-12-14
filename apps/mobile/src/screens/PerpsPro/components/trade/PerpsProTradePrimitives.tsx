import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import { PerpsProCheckboxIcon } from '../common/PerpsProCheckboxIcon';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import {
  Platform,
  Pressable,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { PerpsProFieldExplanationKey } from '../../model/fieldExplanation';
import { PerpsProDottedUnderlineText } from '../common/PerpsProDottedUnderlineText';
import { usePerpsProFieldExplanation } from '../common/PerpsProFieldExplanationContext';
import { PerpsProSelectCaret } from '../common/PerpsProSelectCaret';
import {
  getPerpsProTradeControlMediumTextStyle,
  resolvePerpsProFieldBackground,
} from '../common/perpsProVisual';

export const getPerpsProTradeSelectFontStyle = (
  platform: typeof Platform.OS,
): TextStyle => getPerpsProTradeControlMediumTextStyle(platform);

const tradeSelectFontStyle = getPerpsProTradeSelectFontStyle(Platform.OS);

export const PerpsProTradeSelect: React.FC<{
  label: string;
  disabled?: boolean;
  onPress?: () => void;
  showCaret?: boolean;
  style?: ViewStyle;
  textStyle?: StyleProp<TextStyle>;
}> = React.memo(
  ({ disabled, label, onPress, showCaret = true, style, textStyle }) => {
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={[styles.select, disabled ? styles.disabled : null, style]}>
        <Text
          numberOfLines={1}
          style={[styles.selectText, tradeSelectFontStyle, textStyle]}>
          {label}
        </Text>
        {showCaret ? (
          <View style={styles.caret}>
            <PerpsProSelectCaret
              color={colorsTurbo['neutral-secondary']}
              testID="perps-pro-trade-select-caret"
            />
          </View>
        ) : null}
      </Pressable>
    );
  },
);

PerpsProTradeSelect.displayName = 'PerpsProTradeSelect';

export const PerpsProTradeSummaryRow: React.FC<{
  dottedLabel?: boolean;
  explanationKey?: PerpsProFieldExplanationKey;
  label: string;
  onPressValue?: () => void;
  trailing?: React.ReactNode;
  value: string;
  valueTestID?: string;
}> = React.memo(
  ({
    dottedLabel = false,
    explanationKey,
    label,
    onPressValue,
    trailing,
    value,
    valueTestID,
  }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const openFieldExplanation = usePerpsProFieldExplanation();
    const ValueContainer = onPressValue ? Pressable : View;
    return (
      <View style={styles.summaryRow}>
        {dottedLabel ? (
          <PerpsProDottedUnderlineText
            accessibilityLabel={label}
            onPress={
              explanationKey
                ? () => openFieldExplanation(explanationKey)
                : undefined
            }
            style={styles.summaryLabel}>
            {label}
          </PerpsProDottedUnderlineText>
        ) : (
          <Text numberOfLines={1} style={styles.summaryLabel}>
            {label}
          </Text>
        )}
        <ValueContainer
          accessibilityRole={onPressValue ? 'button' : undefined}
          hitSlop={onPressValue ? 8 : undefined}
          onPress={onPressValue}
          style={styles.summaryValueGroup}
          testID={valueTestID}>
          <Text numberOfLines={1} style={styles.summaryValue}>
            {value}
          </Text>
          {trailing}
        </ValueContainer>
      </View>
    );
  },
);

PerpsProTradeSummaryRow.displayName = 'PerpsProTradeSummaryRow';

export const PerpsProTradeCheckbox: React.FC<{
  checked?: boolean;
  disabled?: boolean;
  explanationKey?: PerpsProFieldExplanationKey;
  label: string;
  onPress?: () => void;
}> = React.memo(
  ({ checked = false, disabled, explanationKey, label, onPress }) => {
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
    const openFieldExplanation = usePerpsProFieldExplanation();
    return (
      <View style={styles.checkboxRow}>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="checkbox"
          accessibilityState={{ checked, disabled }}
          disabled={disabled}
          hitSlop={{ bottom: 8, left: 8, right: 0, top: 8 }}
          onPress={onPress}
          style={disabled ? styles.disabled : undefined}
          testID={`perps-pro-trade-checkbox-${label}`}>
          <PerpsProCheckboxIcon
            checked={checked}
            checkColor={colorsTurbo['neutral-InvertHighlight']}
            testID="perps-pro-trade-checkbox-icon"
          />
        </Pressable>
        <PerpsProDottedUnderlineText
          accessibilityLabel={label}
          containerStyle={disabled ? styles.disabled : undefined}
          onPress={
            explanationKey
              ? () => openFieldExplanation(explanationKey)
              : undefined
          }
          style={styles.checkboxLabel}>
          {label}
        </PerpsProDottedUnderlineText>
      </View>
    );
  },
);

PerpsProTradeCheckbox.displayName = 'PerpsProTradeCheckbox';

export const PerpsProTradeButton: React.FC<{
  label: string;
  disabled?: boolean;
  onPress?: () => void;
  side: 'buy' | 'sell';
  subtitle?: string;
}> = React.memo(({ disabled, label, onPress, side, subtitle }) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.tradeButton,
        subtitle ? styles.tradeButtonWithSubtitle : null,
        side === 'buy' ? styles.buyButton : styles.sellButton,
        disabled ? styles.disabled : null,
      ]}
      testID={`perps-pro-trade-button-${side}`}>
      <View style={styles.tradeButtonCopy}>
        <Text style={styles.tradeButtonText}>{label}</Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={styles.tradeButtonSubtitle}
            testID={`perps-pro-trade-button-${side}-amount`}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

PerpsProTradeButton.displayName = 'PerpsProTradeButton';

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  select: {
    alignItems: 'center',
    backgroundColor: resolvePerpsProFieldBackground({
      darkBackground: colorsTurbo['neutral-bg-5'],
      isLight,
    }),
    borderRadius: 6,
    borderCurve: 'continuous',
    flexDirection: 'row',
    height: 26,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  selectText: {
    color: colorsTurbo['neutral-title-1'],
    flex: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    minWidth: 0,
    textAlign: 'center',
  },
  caret: {
    marginLeft: 4,
  },
  disabled: {
    opacity: 0.5,
  },
  summaryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 16,
    justifyContent: 'space-between',
  },
  summaryLabel: {
    color: colorsTurbo['neutral-secondary'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
  },
  summaryValue: {
    ...PERPS_PRO_NUMBER_STYLE,
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    minWidth: 0,
    textAlign: 'right',
  },
  summaryValueGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 4,
    justifyContent: 'flex-end',
    marginLeft: 4,
    minWidth: 0,
  },
  checkboxRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    height: 20,
  },
  checkboxLabel: {
    color: colorsTurbo['neutral-body'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
  },
  tradeButton: {
    alignItems: 'center',
    borderRadius: 8,
    borderCurve: 'continuous',
    height: 34,
    justifyContent: 'center',
  },
  tradeButtonWithSubtitle: { height: 40 },
  tradeButtonCopy: {
    alignItems: 'center',
    gap: 2,
    maxWidth: '100%',
    paddingHorizontal: 4,
  },
  buyButton: {
    backgroundColor: colorsTurbo['green-default'],
  },
  sellButton: {
    backgroundColor: colorsTurbo['red-default'],
  },
  tradeButtonText: {
    color: colorsTurbo['neutral-title-2'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  tradeButtonSubtitle: {
    ...PERPS_PRO_NUMBER_STYLE,
    color: colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    fontWeight: '400',
    lineHeight: 12,
  },
}));
