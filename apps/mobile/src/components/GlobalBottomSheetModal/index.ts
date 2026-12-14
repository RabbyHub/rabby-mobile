import type { MODAL_ID } from './types';
import { EVENT_NAMES } from './types';
import { globalSheetModalEvents } from './event';
import { apisAppWinTurbo } from '@/core/serviceApi/appWin';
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
const allIds = new IdSet<MODAL_ID>();
globalSheetModalEvents.on(EVENT_NAMES.CREATE, (id: MODAL_ID) => {
  allIds.add(id);
});
globalSheetModalEvents.on(EVENT_NAMES.REMOVE, (id: MODAL_ID) => {
  allIds.delete(id);
});
bindKeyringEventAfterRegistration('lock', () => {
  allIds.forEach(id => {
    apisAppWinTurbo.removeGlobalBottomSheetModalTurbo(id, { waitMaxtime: 0 });
  });
});

export const createGlobalBottomSheetModalTurbo =
  apisAppWinTurbo.createGlobalBottomSheetModalTurbo;
export const removeGlobalBottomSheetModalTurbo =
  apisAppWinTurbo.removeGlobalBottomSheetModalTurbo;
export const globalBottomSheetModalAddListenerTurbo =
  apisAppWinTurbo.globalBottomSheetModalAddListenerTurbo;
export const presentGlobalBottomSheetModalTurbo =
  apisAppWinTurbo.presentGlobalBottomSheetModalTurbo;
export const removeAllGlobalBottomSheetModalsTurbo =
  apisAppWinTurbo.removeAllGlobalBottomSheetModalsTurbo;

export const snapToIndexGlobalBottomSheetModalTurbo = (
  key: string,
  index: number,
) => {
  globalSheetModalEvents.emit(EVENT_NAMES.SNAP_TO_INDEX, key, index);
};
