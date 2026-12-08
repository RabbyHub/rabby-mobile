import { RcIconNoCheck, RcIconHasCheckbox } from '@/assets/icons/common';
import { useThemeTurbo } from '@/hooks/theme';

export const CheckBoxRect = ({
  checked = false,
  size = 24,
  style,
  testID,
  accessibilityLabel,
}: {
  checked?: boolean;
  size?: number;
} & RNViewProps) => {
  const { styles, colorsTurbo } = useThemeTurbo();
  const iconStyle = [{ width: size, height: size }, style];

  if (!checked) {
    return (
      <RcIconNoCheck
        color={colorsTurbo['neutral-body']}
        style={iconStyle}
        testID={testID}
        width={size}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  return (
    <RcIconHasCheckbox
      color={colorsTurbo['blue-default']}
      style={iconStyle}
      testID={testID}
      width={size}
      accessibilityLabel={accessibilityLabel}
    />
  );
};
