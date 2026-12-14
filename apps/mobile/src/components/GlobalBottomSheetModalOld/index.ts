import { EVENT_NAMES } from './types';
import { globalSheetModalEvents } from './event';
import { apisAppWinOld } from '@/core/serviceApi/appWin';
import { bindKeyringEventAfterRegistration } from '@/core/serviceApi/keyring';
import { uiRefreshTimeout } from '@/core/apis/autoLock';

class IdSet<T = any> extends Set<T> {
  add(id: T) {
    uiRefreshTimeout();
    return super.add(id);
  }
  delete(id: T) {
    uiRefreshTimeout();
    return super.delete(id);
  }
}
const allIds = new IdSet<string>();
globalSheetModalEvents.on(EVENT_NAMES.CREATE, id => {
  allIds.add(id);
});
globalSheetModalEvents.on(EVENT_NAMES.REMOVE, (id, params) => {
  if (!params?.waitForDismiss) {
    allIds.delete(id);
  }
});
globalSheetModalEvents.on(EVENT_NAMES.CLOSED, id => {
  if (allIds.has(id)) {
    allIds.delete(id);
  }
});
bindKeyringEventAfterRegistration('lock', () => {
  allIds.forEach(id => {
    apisAppWinOld.removeGlobalBottomSheetModalOld(id, { waitMaxtime: 0 });
  });
});

export const createGlobalBottomSheetModalOld =
  apisAppWinOld.createGlobalBottomSheetModalOld;
export const removeGlobalBottomSheetModalOld =
  apisAppWinOld.removeGlobalBottomSheetModalOld;
export const globalBottomSheetModalAddListenerOld =
  apisAppWinOld.globalBottomSheetModalAddListenerOld;
export const presentGlobalBottomSheetModalOld =
  apisAppWinOld.presentGlobalBottomSheetModalOld;

export const snapToIndexGlobalBottomSheetModalOld = (
  key: string,
  index: number,
) => {
  globalSheetModalEvents.emit(EVENT_NAMES.SNAP_TO_INDEX, key, index);
};
