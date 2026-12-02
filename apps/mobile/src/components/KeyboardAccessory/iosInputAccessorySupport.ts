import { Platform } from 'react-native';

/**
 * `InputAccessoryView` on iOS is still implemented per renderer, and the two
 * implementations do not share semantics. Detect the active renderer at
 * runtime instead of the build channel.
 */
export const isFabricInputAccessorySupported = () =>
  Platform.OS === 'ios' &&
  (globalThis as typeof globalThis & { nativeFabricUIManager?: unknown })
    .nativeFabricUIManager != null;
