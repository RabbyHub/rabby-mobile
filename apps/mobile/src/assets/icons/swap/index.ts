import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { ThemeColors } from '@/constant/theme';

import { default as RcIconSwapBottomArrowCC } from './bottom-arrow-cc.svg';
import { default as RcIconSwitchQuoteCC } from './switch-cc.svg';
import { default as RcIconSwapHiddenArrowCC } from './hidden-arrow-cc.svg';
import { default as RcIconSwapReceiveInfoCC } from './info-outline-cc.svg';
import { default as RcIconMaxButton } from './max-button.svg';

export { RcIconSwitchQuoteCC, RcIconMaxButton };

export const RcIconSwapBottomArrow = makeThemeIconFromCC(
  RcIconSwapBottomArrowCC,
  {
    onLight: ThemeColors.light['neutral-foot'],
    onDark: ThemeColors.dark['neutral-foot'],
  },
);

export const RcIconSwapHiddenArrow = makeThemeIconFromCC(
  RcIconSwapHiddenArrowCC,
  {
    onLight: ThemeColors.light['neutral-foot'],
    onDark: ThemeColors.dark['neutral-foot'],
  },
);

export const RcIconSwapReceiveInfo = makeThemeIconFromCC(
  RcIconSwapReceiveInfoCC,
  {
    onLight: ThemeColors.light['neutral-foot'],
    onDark: ThemeColors.dark['neutral-foot'],
  },
);
