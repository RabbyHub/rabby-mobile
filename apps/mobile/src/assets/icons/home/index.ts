import { default as RcIconHeaderSettingsCC } from './header-settings-cc.svg';
import { default as RcIconHistoryCC } from './header-history-cc.svg';
import { default as RcIconHeaderAddAccountCC } from './header-add-account-cc.svg';
import { default as RcIconHeaderRightArrowCC } from './header-right-cc.svg';
import { default as RcIconSendCC } from './send-cc.svg';
import { default as RcIconSwapCC } from './swap-cc.svg';
import { default as RcIconReceiveCC } from './receive-cc.svg';
import { default as RcIconMoreCC } from './more-cc.svg';
import { default as RcIconApprovalCC } from './approvals-cc.svg';
import { default as RcIconHeaderEyeCC } from './header-eye-cc.svg';
import { default as RcIconHeaderEyeCloseCC } from './header-eye-close-cc.svg';
import { default as RcIconQueueCC } from './queue-cc.svg';
import { default as RcIconBridgeCC } from './bridge-cc.svg';

import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { ThemeColorsOld } from '@/constant/theme';

export const RcIconHeaderSettings = makeThemeIconFromCC(
  RcIconHeaderSettingsCC,
  {
    onLight: ThemeColorsOld.light['neutral-foot'],
    onDark: ThemeColorsOld.dark['neutral-foot'],
  },
);

export const RcIconHistory = makeThemeIconFromCC(RcIconHistoryCC, {
  onLight: ThemeColorsOld.light['neutral-foot'],
  onDark: ThemeColorsOld.dark['neutral-foot'],
});

export const RcIconHeaderAddAccount = makeThemeIconFromCC(
  RcIconHeaderAddAccountCC,
  {
    onLight: ThemeColorsOld.light['blue-default'],
    onDark: ThemeColorsOld.dark['blue-default'],
  },
);

export const RcIconButtonAddAccount = makeThemeIconFromCC(
  RcIconHeaderAddAccountCC,
  {
    onLight: ThemeColorsOld.light['blue-default'],
    onDark: ThemeColorsOld.dark['blue-default'],
  },
);

export const RcIconHeaderRightArrow = makeThemeIconFromCC(
  RcIconHeaderRightArrowCC,
  {
    onLight: ThemeColorsOld.light['neutral-foot'],
    onDark: ThemeColorsOld.dark['neutral-foot'],
  },
);

export const RcIconSend = makeThemeIconFromCC(RcIconSendCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconSwap = makeThemeIconFromCC(RcIconSwapCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconReceive = makeThemeIconFromCC(RcIconReceiveCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconQueue = makeThemeIconFromCC(RcIconQueueCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconMore = makeThemeIconFromCC(RcIconMoreCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconApproval = makeThemeIconFromCC(RcIconApprovalCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconHeaderEye = makeThemeIconFromCC(RcIconHeaderEyeCC, {
  onLight: ThemeColorsOld.light['neutral-title-2'],
  onDark: ThemeColorsOld.dark['neutral-title-2'],
});
export const RcIconHeaderEyeClose = makeThemeIconFromCC(
  RcIconHeaderEyeCloseCC,
  {
    onLight: ThemeColorsOld.light['neutral-title-2'],
    onDark: ThemeColorsOld.dark['neutral-title-2'],
  },
);

export const RcIconBridge = makeThemeIconFromCC(RcIconBridgeCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});
