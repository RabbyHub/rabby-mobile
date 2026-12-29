import { apisAppWin2024 } from '@/core/serviceApi/appWin';
import { NotificationService } from './notification';

jest.mock('@/core/serviceApi/appWin', () => ({
  apisAppWin2024: {
    globalBottomSheetModalAddListener: jest.fn(),
    createGlobalBottomSheetModal: jest.fn(),
    removeGlobalBottomSheetModal: jest.fn(),
    presentGlobalBottomSheetModal: jest.fn(),
  },
}));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));

const createService = () =>
  new NotificationService({
    preferenceService: {},
    transactionHistoryService: {
      removeSigningTx: jest.fn(),
      removeAllSigningTx: jest.fn(),
    },
  } as any);

const getDismissListener = () => {
  const call = jest
    .mocked(apisAppWin2024.globalBottomSheetModalAddListener)
    .mock.calls.find(([eventName]) => eventName === 'DISMISS');
  return call?.[1] as (windowId: string) => void;
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('retiring the current window prevents its dismissal from rejecting a later request', () => {
  const service = createService();
  const dismiss = getDismissListener();
  const nextApproval = {
    id: 'next-approval',
    data: { params: {} },
    reject: jest.fn(),
  } as any;

  service.notifyWindowId = 'approval-window-old' as any;
  service.approvals = [nextApproval];
  service.currentApproval = nextApproval;

  service.retireNotificationWindow('approval-window-old' as any);

  expect(service.notifyWindowId).toBeNull();

  // The next request gets a fresh window while the old sheet is still
  // animating out. Its late DISMISS belongs to the retired window only.
  service.notifyWindowId = 'approval-window-new' as any;
  dismiss('approval-window-old');

  expect(nextApproval.reject).not.toHaveBeenCalled();
  expect(service.approvals).toEqual([nextApproval]);
  expect(service.currentApproval).toBe(nextApproval);
  expect(service.notifyWindowId).toBe('approval-window-new');
});

test('retiring a different window keeps the active notification window', () => {
  const service = createService();

  service.notifyWindowId = 'approval-window-active' as any;
  service.retireNotificationWindow('approval-window-other' as any);

  expect(service.notifyWindowId).toBe('approval-window-active');
});
