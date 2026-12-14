import { default as RcIconSendCC } from './send-cc.svg';
import { default as RcIconSwapCC } from './swap-cc.svg';
import { default as RcIconReceiveCC } from './receive-cc.svg';
import { default as RcIconOldReceiveCC } from './old-receive.svg';
import { default as RcIconMoreCC } from './more-cc.svg';
import { default as RcIconApprovalCC } from './approvals-cc.svg';
import { default as RcIconBridgeCC } from './bridge-cc.svg';
import { default as RcIconQueueCC } from './queue-cc.svg';
import { default as RcIconBuyCC } from './buy-cc.svg';
import { default as RcIconImportCC } from './import.svg';

import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { ThemeColorsOld, ThemeColorsTurbo } from '@/constant/theme';

export const RcIconSend = makeThemeIconFromCC(RcIconSendCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconSwap = makeThemeIconFromCC(RcIconSwapCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconReceive = makeThemeIconFromCC(RcIconReceiveCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconOldReceive = makeThemeIconFromCC(RcIconOldReceiveCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});

export const RcIconMore = makeThemeIconFromCC(RcIconMoreCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconApproval = makeThemeIconFromCC(RcIconApprovalCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconBridge = makeThemeIconFromCC(RcIconBridgeCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconQueue = makeThemeIconFromCC(RcIconQueueCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconBuy = makeThemeIconFromCC(RcIconBuyCC, {
  onLight: ThemeColorsTurbo.light['brand-default-icon'],
  onDark: ThemeColorsTurbo.dark['brand-default-icon'],
});

export const RcIconImport = makeThemeIconFromCC(RcIconImportCC, {
  onLight: ThemeColorsOld.light['neutral-body'],
  onDark: ThemeColorsOld.dark['neutral-body'],
});
