import { ThemeColorsTurbo } from '@/constant/theme';
import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { default as RcIconAddWhiteListCC } from './add.svg';
import { default as RcIconLockCC } from './lock-light.svg';
import { ManIcon } from './Man';

export const RcIconAddWhiteList = makeThemeIconFromCC(RcIconAddWhiteListCC, {
  onLight: ThemeColorsTurbo.light['neutral-body'],
  onDark: ThemeColorsTurbo.dark['neutral-body'],
});

export const RcIconMan = ManIcon;

export const RcIconLock = makeThemeIconFromCC(RcIconLockCC, {
  onLight: ThemeColorsTurbo.light['brand-disable'],
  onDark: ThemeColorsTurbo.dark['brand-disable'],
});
