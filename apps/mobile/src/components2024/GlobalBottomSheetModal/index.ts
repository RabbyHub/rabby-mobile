import type { MODAL_ID } from './types';
import { EVENT_NAMES, type RemoveParams } from './types';
import { globalSheetModalEvents } from './event';
import { apisAppWin2024 } from '@/core/serviceApi/appWin';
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
globalSheetModalEvents.on(
  EVENT_NAMES.REMOVE,
  (id: MODAL_ID, params?: RemoveParams) => {
    if (!params?.waitForDismiss) {
      allIds.delete(id);
    }
  },
);
globalSheetModalEvents.on(EVENT_NAMES.CLOSED, (id: MODAL_ID) => {
  if (allIds.has(id)) {
    allIds.delete(id);
  }
});
bindKeyringEventAfterRegistration('lock', () => {
  allIds.forEach(id => {
    apisAppWin2024.removeGlobalBottomSheetModal(id, { waitMaxtime: 0 });
  });
});

export const createGlobalBottomSheetModal2024 =
  apisAppWin2024.createGlobalBottomSheetModal;
export const removeGlobalBottomSheetModal2024 =
  apisAppWin2024.removeGlobalBottomSheetModal;
export const globalBottomSheetModalAddListener2024 =
  apisAppWin2024.globalBottomSheetModalAddListener;
export const removeAllGlobalBottomSheetModals2024 =
  apisAppWin2024.removeAllGlobalBottomSheetModals;

export const snapToIndexGlobalBottomSheetModal = (
  key: MODAL_ID,
  index: number,
) => {
  globalSheetModalEvents.emit(EVENT_NAMES.SNAP_TO_INDEX, key, index);
};
