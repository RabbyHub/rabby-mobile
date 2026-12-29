import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import {
  notificationServiceApi,
  retireNotificationWindowSync,
} from '@/core/serviceApi/notification';
import { removeGlobalBottomSheetModal2024 } from '@/components2024/GlobalBottomSheetModal';
import { eventBus, EVENT_ACTIVE_WINDOW } from '@/utils/events';
import { useApproval } from './useApproval';

const mockCloseAllPopups = jest.fn<Promise<void>, []>();
let mockApprovalCount = 0;
let mockWindowId: string | null = 'approval-window';

jest.mock('@/core/serviceApi/notification', () => ({
  notificationServiceApi: {
    getApproval: jest.fn(),
    resolveApproval: jest.fn(),
    rejectApproval: jest.fn(),
  },
  getNotificationWindowIdSnapshot: () => mockWindowId,
  getNotificationApprovalCountSnapshot: () => mockApprovalCount,
  retireNotificationWindowSync: jest.fn((windowId?: string | null) => {
    if (!windowId || mockWindowId === windowId) {
      mockWindowId = null;
    }
  }),
}));
jest.mock('./useApprovalPopup', () => ({
  useApprovalPopup: () => ({
    enablePopup: () => false,
    showPopup: jest.fn(),
    closePopup: jest.fn(),
    closeAllPopups: mockCloseAllPopups,
  }),
}));
jest.mock('./useDeviceConnect', () => ({ useDeviceConnect: () => () => true }));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  eventBus: { emit: jest.fn() },
  EVENT_ACTIVE_WINDOW: 'EVENT_ACTIVE_WINDOW',
}));

const approval = {
  id: 'resolved',
  data: { approvalComponent: 'SignTx' },
};

const flushTimers = async () => {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 10));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCloseAllPopups.mockReset();
  mockCloseAllPopups.mockResolvedValue(undefined);
  jest.mocked(removeGlobalBottomSheetModal2024).mockReset();
  mockApprovalCount = 0;
  mockWindowId = 'approval-window';
  jest
    .mocked(notificationServiceApi.getApproval)
    .mockResolvedValue(approval as never);
  jest
    .mocked(notificationServiceApi.resolveApproval)
    .mockResolvedValue(undefined as never);
});

test('dismisses the approval window when the queue stays empty', async () => {
  mockCloseAllPopups.mockResolvedValue(undefined);
  const { result } = renderHook(() => useApproval());

  await act(async () => {
    await result.current[1]({}, false);
  });
  await flushTimers();

  expect(mockCloseAllPopups).toHaveBeenCalledTimes(1);
  expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    'approval-window',
    { waitForDismiss: true },
  );
});

test('keeps the window when a new approval arrives while popups are dismissing', async () => {
  let finishClosing!: () => void;
  mockCloseAllPopups.mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finishClosing = resolve;
      }),
  );
  const { result } = renderHook(() => useApproval());

  await act(async () => {
    await result.current[1]({}, false);
  });
  await flushTimers();
  expect(mockCloseAllPopups).toHaveBeenCalledTimes(1);

  // NotificationService.requestApproval reuses the current window id.
  mockApprovalCount = 1;
  mockWindowId = 'approval-window';
  await act(async () => {
    finishClosing();
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(removeGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(eventBus.emit).toHaveBeenCalledWith(
    EVENT_ACTIVE_WINDOW,
    'approval-window',
  );
});

test('retires the window before animated dismissal so a new request cannot be rejected', async () => {
  let finishDismiss!: () => void;
  jest.mocked(removeGlobalBottomSheetModal2024).mockImplementation(
    () =>
      new Promise<void>(resolve => {
        finishDismiss = resolve;
      }),
  );
  const { result } = renderHook(() => useApproval());

  await act(async () => {
    await result.current[1]({}, false);
  });
  await flushTimers();

  // The owner is cleared before the native dismissal starts, so a request
  // arriving during the close animation creates a fresh window.
  expect(retireNotificationWindowSync).toHaveBeenCalledWith('approval-window');
  expect(mockWindowId).toBeNull();
  expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    'approval-window',
    { waitForDismiss: true },
  );

  // A new approval arrives after dismissal starts, before native onDismiss.
  mockWindowId = 'next-approval-window';
  mockApprovalCount = 1;
  await act(async () => {
    finishDismiss();
    await Promise.resolve();
    await Promise.resolve();
  });

  // The old sheet's DISMISS must not refresh/reject the request that now owns
  // the fresh window.
  expect(eventBus.emit).not.toHaveBeenCalled();
});
