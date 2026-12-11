import {
  useState,
  useCallback,
  useEffect,
  type ElementType,
  type Ref,
} from 'react';
import { StyleSheet, TextInputProps, TextStyle } from 'react-native';

import { BottomSheetTextInput } from '@gorhom/bottom-sheet';

import {
  ALLOWED_NUMBIC_INPUT,
  coerceFloat,
  formatSpeicalAmount,
} from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { TextInput } from '@/components/Typography';

type BottomSheetTextInputProps = React.ComponentProps<
  typeof BottomSheetTextInput
>;

type NumericInputComponentProps = TextInputProps & {
  ref?: Ref<TextInput>;
};

type NumericInputProps = Omit<TextInputProps, 'onChangeText'> & {
  value?: string | number;
  onChangeText?: (value: string) => void | boolean;
  min?: number;
  max?: number;
  TextInputComponent?: ElementType<NumericInputComponentProps>;
};

function correctInputToNumber<T extends number | string>(
  numericValue: T,
  options?: { min?: number; max?: number },
) {
  const { min, max } = options || {};

  const formattedValue = formatSpeicalAmount(numericValue);

  if (min !== undefined && coerceFloat(formattedValue) < min) {
    return min;
  }

  if (max !== undefined && coerceFloat(formattedValue) > max) {
    return max;
  }

  // keep original input tough formattedValue not equal to numericValue
  return numericValue;
}

const getInputStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      input: {
        color: colors2024['neutral-title-1'],
      } as TextStyle,
    };
  },
);

export const NumericInput = ({
  style,
  value = '',
  onChangeText,
  min,
  max,
  keyboardType = 'decimal-pad',
  TextInputComponent = TextInput,
  ref,
  ...props
}: NumericInputProps & { ref?: Ref<TextInput> }) => {
  const { styles } = useTheme2024({ getStyle: getInputStyles });
  const Input = TextInputComponent;
  const [internalValue, setInternalValue] = useState(
    correctInputToNumber(value, { min, max }).toString(),
  );

  const handleChange = useCallback(
    (newValue: string) => {
      if (ALLOWED_NUMBIC_INPUT.test(newValue)) {
        newValue = correctInputToNumber(newValue, { min, max }).toString();
        const result = onChangeText?.(newValue);
        if (result !== false) {
          setInternalValue(newValue);
        }
      }
    },
    [min, max, onChangeText],
  );

  useEffect(() => {
    setInternalValue(correctInputToNumber(value, { min, max }).toString());
  }, [value, min, max]);

  return (
    <Input
      {...props}
      keyboardType={keyboardType}
      ref={ref}
      style={StyleSheet.flatten([styles.input, style])}
      value={internalValue}
      onChangeText={handleChange}
    />
  );
};

export const BottomSheetModalNumericInput = ({
  style,
  value,
  onChangeText,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  keyboardType = 'decimal-pad',
  ref,
  ...props
}: NumericInputProps &
  Omit<BottomSheetTextInputProps, 'onChangeText'> & {
    ref?: Ref<TextInput>;
  }) => {
  const [internalValue, setInternalValue] = useState(
    correctInputToNumber(value || '', { min, max }).toString(),
  );

  const handleChange = useCallback(
    (newValue: string) => {
      if (/^\d*(\.\d*)?$/.test(newValue)) {
        newValue = correctInputToNumber(newValue, { min, max }).toString();
        setInternalValue(newValue);
        onChangeText?.(newValue);
      }
    },
    [min, max, onChangeText],
  );

  useEffect(() => {
    setInternalValue(
      correctInputToNumber(value || '', { min, max }).toString(),
    );
  }, [value, min, max]);

  return (
    <BottomSheetTextInput
      {...props}
      ref={ref as any}
      keyboardType={keyboardType}
      style={style}
      value={internalValue}
      onChangeText={handleChange}
    />
  );
};
