import { default as RcIconSendCC } from './send-cc.svg';
import { default as RcIconSwapCC } from './swap-cc.svg';
import { default as RcIconBridgeCC } from './bridge-cc.svg';

import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { ThemeColors2024 } from '@/constant/theme';

export const RcIconSend = makeThemeIconFromCC(RcIconSendCC, {
  onLight: ThemeColors2024.light['brand-default-icon'],
  onDark: ThemeColors2024.dark['brand-default-icon'],
});

export const RcIconSwap = makeThemeIconFromCC(RcIconSwapCC, {
  onLight: ThemeColors2024.light['brand-default-icon'],
  onDark: ThemeColors2024.dark['brand-default-icon'],
});

export const RcIconBridge = makeThemeIconFromCC(RcIconBridgeCC, {
  onLight: ThemeColors2024.light['brand-default-icon'],
  onDark: ThemeColors2024.dark['brand-default-icon'],
});
