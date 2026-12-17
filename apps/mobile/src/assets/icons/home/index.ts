import { default as RcIconHeaderSettingsCC } from './header-settings-cc.svg';

import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { ThemeColors } from '@/constant/theme';

export const RcIconHeaderSettings = makeThemeIconFromCC(
  RcIconHeaderSettingsCC,
  {
    onLight: ThemeColors.light['neutral-foot'],
    onDark: ThemeColors.dark['neutral-foot'],
  },
);
