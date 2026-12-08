import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { default as RcIconGasAccountCC } from './gas-account-cc.svg';
import { default as RcIconQuoteStartCC } from './quote-start-cc.svg';
import { default as RcIconQuoteEndCC } from './quote-end-cc.svg';
import { default as RcIconHeaderRightCC } from './header-right-cc.svg';

import { ThemeColorsOld } from '@/constant/theme';

export const RcIconGasAccount = makeThemeIconFromCC(RcIconGasAccountCC, {
  onLight: ThemeColorsOld.light['neutral-foot'],
  onDark: ThemeColorsOld.dark['neutral-foot'],
});

export const RcIconQuoteStart = makeThemeIconFromCC(RcIconQuoteStartCC, {
  onLight: ThemeColorsOld.light['blue-light-disable'],
  onDark: ThemeColorsOld.dark['blue-light-disable'],
});

export const RcIconQuoteEnd = makeThemeIconFromCC(RcIconQuoteEndCC, {
  onLight: ThemeColorsOld.light['blue-light-disable'],
  onDark: ThemeColorsOld.dark['blue-light-disable'],
});

export const RcIconGasAccountHeaderRight = makeThemeIconFromCC(
  RcIconHeaderRightCC,
  {
    onLight: ThemeColorsOld.light['neutral-title-1'],
    onDark: ThemeColorsOld.dark['neutral-title-1'],
  },
);
