import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { default as RcIconHeaderRightCC } from './header-right-cc.svg';

import { ThemeColors } from '@/constant/theme';

export const RcIconGasAccountHeaderRight = makeThemeIconFromCC(
  RcIconHeaderRightCC,
  {
    onLight: ThemeColors.light['neutral-title-1'],
    onDark: ThemeColors.dark['neutral-title-1'],
  },
);
