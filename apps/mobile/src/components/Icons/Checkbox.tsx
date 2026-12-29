import { RcIconCheckedCC, RcIconUncheckCC } from '@/assets/icons/common';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

export function CheckBoxCircled({
  checked = false,
  size = 16,
}: {
  checked?: boolean;
  size?: number;
} & RNViewProps) {
  const { colors2024, classicalColors: colors } = useTheme2024({
    getStyle: getCheckBoxCircledStyles,
  });

  if (!checked) {
    return (
      <RcIconUncheckCC
        color={colors2024['neutral-body']}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <RcIconCheckedCC
      color={colors['blue-default']}
      style={{ width: size, height: size }}
    />
  );
}

const getCheckBoxCircledStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {};
  },
);
