import { RcIconCheckedCC, RcIconUncheckCC } from '@/assets/icons/common';
import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';

export function CheckBoxCircled({
  checked = false,
  size = 16,
}: {
  checked?: boolean;
  size?: number;
} & RNViewProps) {
  const { colors } = useThemeStylesOld(getCheckBoxCircledStyles);

  if (!checked) {
    return (
      <RcIconUncheckCC
        color={colors['neutral-body']}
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

const getCheckBoxCircledStyles = createGetStylesOld(colors => {
  return {};
});
