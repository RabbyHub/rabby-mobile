import type {
  CreateParams,
  MODAL_ID,
  RemoveParams,
} from '@/components/GlobalBottomSheetModal/types';
import {
  EVENT_NAMES,
  MODAL_NAMES,
} from '@/components/GlobalBottomSheetModal/types';
import { uniqueId } from 'lodash';

import { sleep } from '@/utils/async';
import { globalSheetModalEvents } from '@/components/GlobalBottomSheetModal/event';
import { makeGlobalBottomSheetSingletonRegistry } from '@/core/utils/globalBottomSheetSingleton';

const globalBottomSheetSingletonRegistry =
  makeGlobalBottomSheetSingletonRegistry<MODAL_ID>();

globalSheetModalEvents.on(EVENT_NAMES.REMOVE, id => {
  globalBottomSheetSingletonRegistry.releaseId(id);
});

globalSheetModalEvents.on(EVENT_NAMES.DISMISS, id => {
  globalBottomSheetSingletonRegistry.releaseId(id);
});

globalSheetModalEvents.on(EVENT_NAMES.CLOSING, id => {
  // Release the singleton as soon as the close animation starts. Keeping the
  // id bound until the native onDismiss means a quick follow-up tap reuses a
  // sheet that is already closing, and the PRESENT is dropped by the host.
  globalBottomSheetSingletonRegistry.releaseId(id);
});

const createGlobalBottomSheetModalTurbo = <T extends MODAL_NAMES = MODAL_NAMES>(
  params: CreateParams<T>,
) => {
  const nextParams = {
    ...params,
    name: params.name ?? MODAL_NAMES.APPROVAL,
  };
  const activeId = globalBottomSheetSingletonRegistry.getActiveId(nextParams);
  if (activeId) {
    globalSheetModalEvents.emit(EVENT_NAMES.PRESENT, activeId);
    return activeId;
  }

  const id = `${nextParams.name}_${uniqueId('gBm_')}` as MODAL_ID;
  globalBottomSheetSingletonRegistry.bindActiveId(id, nextParams);
  globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, nextParams);

  return id as MODAL_ID;
};

async function removeGlobalBottomSheetModalTurbo(
  id?: MODAL_ID | null,
  params?: RemoveParams & {
    waitMaxtime?: number;
  },
) {
  if (typeof id !== 'string') {
    return;
  }
  const { waitMaxtime, ...removeParams } = params ?? {};
  const promise = new Promise<string | null>(resolve => {
    const handler = (closedId: string) => {
      if (closedId === id) {
        globalSheetModalEvents.off(EVENT_NAMES.CLOSED, handler);
        resolve(id);
      }
    };
    // Other sheets may finish closing first. Retain this listener until the
    // requested sheet closes, and register before REMOVE can close it inline.
    globalSheetModalEvents.on(EVENT_NAMES.CLOSED, handler);
  });
  globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id, removeParams);

  return waitMaxtime ? Promise.all([promise, sleep(waitMaxtime)]) : promise;
}

const globalBottomSheetModalAddListenerTurbo = (
  eventName: EVENT_NAMES.DISMISS /*  | EVENT_NAMES.CLOSED */,
  callback: (key: string) => void,
  once?: boolean,
) => {
  if (once) {
    globalSheetModalEvents.once(eventName, callback);
    return;
  }
  globalSheetModalEvents.on(eventName, callback);
};

const presentGlobalBottomSheetModalTurbo = (key: MODAL_ID) => {
  globalSheetModalEvents.emit(EVENT_NAMES.PRESENT, key);
};

let removeAllFn: ((params?: RemoveParams) => void) | null = null;

const removeAllGlobalBottomSheetModalsTurbo = (
  params?: RemoveParams & {
    waitMaxtime?: number;
  },
) => {
  if (!removeAllFn) {
    removeAllFn =
      require('@/components/GlobalBottomSheetModal/GlobalBottomSheetModalTurbo').removeAllGlobalBottomSheetModalsTurbo;
  }

  if (removeAllFn) {
    const { waitMaxtime, ...removeParams } = params || {};
    removeAllFn(removeParams);
    globalBottomSheetSingletonRegistry.clear();
  }
};

export const apisAppWinTurbo = {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
  removeAllGlobalBottomSheetModalsTurbo,
  globalBottomSheetModalAddListenerTurbo,
  presentGlobalBottomSheetModalTurbo,
};
