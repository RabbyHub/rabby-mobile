import type { ReactNode } from 'react';

export type KeyboardAccessoryBarProps = {
  /**
   * iOS only. Must equal the addressed `TextInput.inputAccessoryViewID` and be
   * unique per input: Fabric binds the host once, when it enters the window.
   */
  nativeID?: string;
  /** Scene-specific content on the left; the Done button stays on the right. */
  leftSlot?: ReactNode;
  /** Called after the keyboard is dismissed. */
  onDone?: () => void;
  width: number;
  testIDPrefix?: string;
};
