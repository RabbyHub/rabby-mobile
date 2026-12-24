import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { notificationServiceApi } from '@/core/serviceApi/notification';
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
