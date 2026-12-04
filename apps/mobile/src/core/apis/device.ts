import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { v4 as uuidv4 } from 'uuid';
import { appJsonStore } from '../storage/mmkv';

export function ensureDeviceUUID(): string {
  let devUUID = appJsonStore.getItem('rabbymobile_uuid', null);
  if (!devUUID) {
    devUUID = uuidv4();
    appJsonStore.setItem('rabbymobile_uuid', devUUID);
  }
  return devUUID;
}

export function makeDeviceUUID() {
  const uniqId = DeviceInfo.getUniqueIdSync();
  const deviceUUID = `${ensureDeviceUUID()}-${Platform.OS}-${uniqId}`;
  return {
    uniqId,
    deviceUUID,
  };
}
