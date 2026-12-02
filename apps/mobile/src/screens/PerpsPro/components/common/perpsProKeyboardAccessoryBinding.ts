import { isFabricInputAccessorySupported } from '@/components/KeyboardAccessory/iosInputAccessorySupport';
import { Platform } from 'react-native';
import { PERPS_PRO_KEYBOARD_ACCESSORY_ID } from './perpsProKeyboardSession';

export const getPerpsProKeyboardAccessoryID = (inputId: string) =>
  Platform.OS !== 'ios'
    ? undefined
    : isFabricInputAccessorySupported()
    ? `${PERPS_PRO_KEYBOARD_ACCESSORY_ID}-${inputId}`
    : PERPS_PRO_KEYBOARD_ACCESSORY_ID;
