import { bindKeyringEventAfterRegistration } from '@/core/serviceApi/keyring';
import { globalSheetModalEvents } from './event';
import { EVENT_NAMES, type MODAL_ID } from './types';

const mockRemove = jest.fn();
jest.mock('@/core/serviceApi/appWin', () => ({
  apisAppWin2024: {
    createGlobalBottomSheetModal: jest.fn(),
    removeGlobalBottomSheetModal: (...args: unknown[]) => mockRemove(...args),
    removeAllGlobalBottomSheetModals: jest.fn(),
    globalBottomSheetModalAddListener: jest.fn(),
    presentGlobalBottomSheetModal: jest.fn(),
  },
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  bindKeyringEventAfterRegistration: jest.fn(),
}));
jest.mock('@/core/apis/autoLock', () => ({ uiRefreshTimeout: jest.fn() }));

import './index';

it('keeps wait-for-dismiss sheets registered for lock cancellation', () => {
  const lock = jest
    .mocked(bindKeyringEventAfterRegistration)
    .mock.calls.find(([event]) => event === 'lock')?.[1];
  expect(lock).toBeDefined();

  const id: MODAL_ID = 'AUTHENTICATION_lock_registry' as MODAL_ID;
  globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id);
  globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id, {
    waitForDismiss: true,
  });

  (lock as () => void)();
  expect(mockRemove).toHaveBeenCalledWith(id, { waitMaxtime: 0 });

  mockRemove.mockClear();
  globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id);
  (lock as () => void)();
  expect(mockRemove).not.toHaveBeenCalled();

  const closedId: MODAL_ID = 'AUTHENTICATION_closed_registry' as MODAL_ID;
  globalSheetModalEvents.emit(EVENT_NAMES.CREATE, closedId);
  globalSheetModalEvents.emit(EVENT_NAMES.CLOSED, closedId);
  (lock as () => void)();
  expect(mockRemove).not.toHaveBeenCalled();
});
