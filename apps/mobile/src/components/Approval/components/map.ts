import { APPROVAL_MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { ApprovalComponentType } from '.';

export const WaitingSignComponent: Record<string, ApprovalComponentType> = {
  [KEYRING_CLASS.MNEMONIC]: 'PrivatekeyWaiting',
  [KEYRING_CLASS.PRIVATE_KEY]: 'PrivatekeyWaiting',
  [KEYRING_CLASS.HARDWARE.LEDGER]: 'LedgerHardwareWaiting',
  [KEYRING_CLASS.HARDWARE.ONEKEY]: 'OneKeyHardwareWaiting',
  [KEYRING_CLASS.HARDWARE.KEYSTONE]: 'KeystoneHardwareWaiting',
  [KEYRING_CLASS.HARDWARE.TREZOR]: 'TrezorHardwareWaiting',
  [KEYRING_CLASS.PRIVATE_KEY]: 'PrivatekeyWaiting',
  [KEYRING_CLASS.MNEMONIC]: 'PrivatekeyWaiting',
};

// Keep in sync with ApprovalComponent in components/Approval/components/index.tsx.
// Approval components without an implementation fall back to Unknown, and the
// sheet should follow the layout of the component that is actually rendered.
export const SUPPORTED_APPROVAL_COMPONENTS: APPROVAL_MODAL_NAMES[] = [
  APPROVAL_MODAL_NAMES.Connect,
  APPROVAL_MODAL_NAMES.SignText,
  APPROVAL_MODAL_NAMES.SignTypedData,
  APPROVAL_MODAL_NAMES.SignTx,
  APPROVAL_MODAL_NAMES.LedgerHardwareWaiting,
  APPROVAL_MODAL_NAMES.OneKeyHardwareWaiting,
  APPROVAL_MODAL_NAMES.TrezorHardwareWaiting,
  APPROVAL_MODAL_NAMES.KeystoneHardwareWaiting,
  APPROVAL_MODAL_NAMES.PrivatekeyWaiting,
  APPROVAL_MODAL_NAMES.ETHSign,
  APPROVAL_MODAL_NAMES.Unknown,
  APPROVAL_MODAL_NAMES.AddChain,
  APPROVAL_MODAL_NAMES.AddAsset,
];

export const resolveApprovalComponent = (
  component?: string | null,
): APPROVAL_MODAL_NAMES => {
  if (
    component &&
    SUPPORTED_APPROVAL_COMPONENTS.includes(component as APPROVAL_MODAL_NAMES)
  ) {
    return component as APPROVAL_MODAL_NAMES;
  }
  return APPROVAL_MODAL_NAMES.Unknown;
};

export const APPROVAL_SNAP_POINTS: Record<
  APPROVAL_MODAL_NAMES,
  (string | number)[]
> = {
  [APPROVAL_MODAL_NAMES.Connect]: ['100%'],
  [APPROVAL_MODAL_NAMES.SignText]: ['100%'],
  [APPROVAL_MODAL_NAMES.SignTypedData]: ['100%'],
  [APPROVAL_MODAL_NAMES.SignTx]: ['100%'],
  [APPROVAL_MODAL_NAMES.WatchAddressWaiting]: [360, 400],
  [APPROVAL_MODAL_NAMES.LedgerHardwareWaiting]: [400, 285],
  [APPROVAL_MODAL_NAMES.KeystoneHardwareWaiting]: [440, 455],
  [APPROVAL_MODAL_NAMES.OneKeyHardwareWaiting]: [400, 285],
  [APPROVAL_MODAL_NAMES.PrivatekeyWaiting]: [200, 285],
  [APPROVAL_MODAL_NAMES.TrezorHardwareWaiting]: [200, 255],
  [APPROVAL_MODAL_NAMES.ETHSign]: [300],
  [APPROVAL_MODAL_NAMES.Unknown]: [300],
  [APPROVAL_MODAL_NAMES.AddChain]: ['90%'],
  [APPROVAL_MODAL_NAMES.AddAsset]: ['90%'],
};

// Percentage snap points are re-measured on rotation, so '100%' + topInset
// keeps the sheet a fixed distance from the top of the screen.
export const APPROVAL_TOP_INSETS: Partial<
  Record<APPROVAL_MODAL_NAMES, number>
> = {
  [APPROVAL_MODAL_NAMES.Connect]: 120,
};
