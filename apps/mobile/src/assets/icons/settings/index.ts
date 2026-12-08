import {
  makeThemeIcon2024FromCC,
  makeThemeIconFromCC,
} from '@/hooks/makeThemeIcon';

import { default as RcClearPendingCC } from './clean-pending-cc.svg';
export const RcClearPending = makeThemeIcon2024FromCC(
  RcClearPendingCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
  { allowColorProp: true },
);

import { default as RcFeedbackCC } from './feedback-cc.svg';
export const RcFeedback = makeThemeIcon2024FromCC(RcFeedbackCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcFollowUsCC } from './follow-us-cc.svg';
export const RcFollowUs = makeThemeIcon2024FromCC(RcFollowUsCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcInfoCC } from './info-cc.svg';
export const RcInfo = makeThemeIcon2024FromCC(RcInfoCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcPrivacyPolicyCC } from './privacy-policy-cc.svg';
export const RcPrivacyPolicy = makeThemeIcon2024FromCC(
  RcPrivacyPolicyCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcFaceIdCC } from './face-id-cc.svg';
export const RcFaceId = makeThemeIcon2024FromCC(RcFaceIdCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcFingerprintCC } from './finger-print-cc.svg';
export const RcFingerprint = makeThemeIcon2024FromCC(RcFingerprintCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

// icon-notification-cc.svg
import { default as RcNotificationCC } from './icon-notification-cc.svg';
export const RcNotification = makeThemeIcon2024FromCC(
  RcNotificationCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcTermsOfUseCC } from './terms-of-use-cc.svg';
export const RcTermsOfUse = makeThemeIcon2024FromCC(RcTermsOfUseCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcLockCC } from './lock-cc.svg';
import { default as RcNewLockCC } from './new-lock-wallet-cc.svg';

export const RcLock = makeThemeIcon2024FromCC(RcLockCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

export const RcNewLock = makeThemeIcon2024FromCC(RcNewLockCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcAutolockCC } from './autolock.svg';
export const RcAutolock = makeThemeIcon2024FromCC(RcAutolockCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcCountdownCC } from './countdown-cc.svg';
export const RcCountdown = makeThemeIconFromCC(RcCountdownCC, 'neutral-body');

import { default as RcManageAddressCC } from './manage-address-cc.svg';
export const RcManageAddress = makeThemeIconFromCC(
  RcManageAddressCC,
  'neutral-body',
);

import { default as RcSupportChainsCC } from './support-chains-cc.svg';
export const RcSupportChains = makeThemeIconFromCC(
  RcSupportChainsCC,
  'neutral-body',
);

import { default as RcThemeModeCC } from './theme-mode-cc.svg';
export const RcThemeMode = makeThemeIcon2024FromCC(RcThemeModeCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcWhitelistCC } from './whitelist-cc.svg';
export const RcWhitelist = makeThemeIconFromCC(RcWhitelistCC, 'neutral-body');

import { default as RcRPCCC } from './rpc-cc.svg';
export const RcRPC = makeThemeIcon2024FromCC(RcRPCCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcEarthCC } from './earth-cc.svg';
export const RcEarth = makeThemeIconFromCC(RcEarthCC, 'neutral-body');

import { default as RcConnectedDappCC } from './connected-dapp-cc.svg';
export const RcConnectedDapp = makeThemeIconFromCC(
  RcConnectedDappCC,
  'neutral-body',
);

import { default as RcSignatureRecordCC } from './connected-dapp-cc.svg';
export const RcSignatureRecord = makeThemeIconFromCC(
  RcSignatureRecordCC,
  'neutral-body',
);

import { default as RcLockWalletCC } from './lock-wallet-cc.svg';
export const RcLockWallet = makeThemeIconFromCC(RcLockWalletCC, 'neutral-body');

import { default as RcAutoLockTimeCC } from './auto-lock-time-cc.svg';
export const RcAutoLockTime = makeThemeIcon2024FromCC(
  RcAutoLockTimeCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcManagePasswordCC } from './manage-password-cc.svg';
export const RcManagePassword = makeThemeIconFromCC(
  RcManagePasswordCC,
  'neutral-body',
);

import { default as RcScreenshotCC } from './screenshot-cc.svg';
export const RcScreenshot = makeThemeIconFromCC(
  RcScreenshotCC,
  'neutral-body',
  { allowColorProp: true },
);

import { default as RcScreenRecordCC } from './screenrecord-cc.svg';
export const RcScreenRecord = makeThemeIconFromCC(
  RcScreenRecordCC,
  'neutral-body',
  { allowColorProp: true },
);

import { default as RcAddCustomNetworkCC } from './add-custom-network-cc.svg';
export const RcAddCustomNetwork = makeThemeIcon2024FromCC(
  RcAddCustomNetworkCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcGoogleDriveCC } from './google-drive-cc.svg';
export const RcGoogleDrive = makeThemeIconFromCC(
  RcGoogleDriveCC,
  'neutral-body',
  { allowColorProp: true },
);

import { default as RcGoogleSignoutCC } from './google-signout-cc.svg';
export const RcGoogleSignout = makeThemeIconFromCC(
  RcGoogleSignoutCC,
  'neutral-body',
  { allowColorProp: true },
);

import { default as RcCodeCC } from './code-cc.svg';
export const RcCode = makeThemeIconFromCC(RcCodeCC, 'neutral-body');

// i18n-cc.svg
import { default as RcI18nCC } from './i18n-cc.svg';
export const RcI18n = makeThemeIcon2024FromCC(RcI18nCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcScreenshotReportCC } from './screenshot-report-cc.svg';
export const RcScreenshotReport = makeThemeIcon2024FromCC(
  RcScreenshotReportCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcBugReportCC } from '../feedback/chat-cc.svg';
export const RcBugReport = makeThemeIcon2024FromCC(RcBugReportCC, ctx => ({
  onLight: ctx.colorsTurbo['brand-default'],
  onDark: ctx.colorsTurbo['brand-default'],
}));

import { default as RcIconCurrencyCC } from './icon-currency-cc.svg';
export const RcIconCurrency = makeThemeIcon2024FromCC(
  RcIconCurrencyCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcScanToConnectCC } from './icon-scan-cc.svg';
export const RcScanToConnect = makeThemeIcon2024FromCC(
  RcScanToConnectCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcManageWalletCC } from './icon-manage-wallet-cc.svg';
export const RcManageWallet = makeThemeIcon2024FromCC(
  RcManageWalletCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);

import { default as RcDataAnalysisCC } from './data-analysis-cc.svg';
export const RcDataAnalysis = makeThemeIcon2024FromCC(
  RcDataAnalysisCC,
  ctx => ({
    onLight: ctx.colorsTurbo['brand-default'],
    onDark: ctx.colorsTurbo['brand-default'],
  }),
);
