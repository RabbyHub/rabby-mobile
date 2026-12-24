import React from 'react';
import { act, render } from '@testing-library/react-native';
import { eventBus, EVENTS } from '@/utils/events';
import { TrezorHardwareWaiting } from './TrezorHardwareWaiting';

const mockRejectApproval = jest.fn();

jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/components2024/Toast', () => ({
  toast: { success: jest.fn() },
}));
jest.mock('@/core/serviceApi/notification', () => ({
  notificationServiceApi: { callCurrentRequestDeferFn: jest.fn() },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {},
}));
jest.mock('@/hooks/useApproval', () => ({
  useApproval: () => [
    async () => ({ id: 'approval', data: { approvalType: 'SignTypedData' } }),
    jest.fn(),
    mockRejectApproval,
  ],
}));
jest.mock('@/utils/events', () => ({
  eventBus: new (require('events').EventEmitter)(),
  EVENTS: {
    COMMON_HARDWARE: { REJECTED: 'rejected' },
    TX_SUBMITTING: 'submitting',
    SIGN_FINISHED: 'finished',
  },
  APPROVAL_STATUS_MAP: {
    WAITING: 3,
    SUBMITTED: 4,
    REJECTED: 5,
    FAILED: 6,
    SUBMITTING: 7,
  },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../Popup/ApprovalPopupContainer', () => ({
  ApprovalPopupContainer: () => null,
}));
jest.mock('@/hooks/useCommonPopupView', () => ({
  useCommonPopupView: () => ({ setVisible: jest.fn(), closePopup: jest.fn() }),
}));
jest.mock('@/assets/icons/wallet/trezor.svg', () => () => null);
jest.mock('@/hooks/theme', () => ({
  useThemeColors: () => ({}),
  useTheme2024: () => ({ classicalColors: {} }),
}));
jest.mock('@/utils/gnosis', () => ({ adjustV: jest.fn() }));
jest.mock('@/core/apis/safe', () => ({ apisSafe: {} }));
jest.mock('@/core/utils/signEvent', () => ({
  emitSignComponentAmounted: jest.fn(),
  cancelSignComponentAmounted: jest.fn(),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

const SIGNING_OPERATION_ID = 'signing-operation';

const renderWaiting = async () => {
  const view = render(
    <TrezorHardwareWaiting
      params={{ address: '0x1', signingOperationId: SIGNING_OPERATION_ID }}
      account={{} as any}
    />,
  );
  await act(async () => {});
  return view;
};

beforeEach(() => {
  mockRejectApproval.mockClear();
});

it('rejects the approval when its popup is dismissed while waiting', async () => {
  const view = await renderWaiting();
  view.unmount();
  expect(mockRejectApproval).toHaveBeenCalledWith('user cancel');
});

it('leaves a signed approval to be resolved', async () => {
  const view = await renderWaiting();
  await act(async () => {
    eventBus.emit(EVENTS.SIGN_FINISHED, {
      success: true,
      data: '0xsignature',
      signingOperationId: SIGNING_OPERATION_ID,
    });
  });
  view.unmount();
  expect(mockRejectApproval).not.toHaveBeenCalled();
});
