import React from 'react';
import { act, render } from '@testing-library/react-native';
import {
  GlobalBottomSheetModal2024,
  removeAllGlobalBottomSheetModals,
} from './GlobalBottomSheetModal';
import { globalSheetModalEvents } from './event';
import { EVENT_NAMES, MODAL_NAMES, type MODAL_ID } from './types';
import { bottomSheetModalSecurityApis } from './security';
import { storeApiScreenshotReport } from '@/components/Screenshot/hooks';

const mockPresent = jest.fn();
const mockClose = jest.fn();
const mockDismiss = jest.fn();
const mockLastBottomSheetProps: { current: any } = { current: null };
const mockRefAttach = { current: true };
const mockGetApproval = jest.fn(async () => undefined);
jest.mock('@/hooks/useApproval', () => ({
  useApproval: () => [mockGetApproval],
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  return {
    AppBottomSheetModal: ReactModule.forwardRef((props: any, ref: any) => {
      mockLastBottomSheetProps.current = props;
      ReactModule.useImperativeHandle(ref, () =>
        mockRefAttach.current
          ? {
              present: mockPresent,
              close: mockClose,
              dismiss: mockDismiss,
            }
          : null,
      );
      return props.children;
    }),
  };
});
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetView: require('react-native').View,
  BottomSheetScrollView: require('react-native').ScrollView,
}));
jest.mock('./utils', () => ({
  MODAL_CONFIGS: {
    WALLETCONNECT_PAIRING: { Component: () => null, snapPoints: [300] },
  },
}));
jest.mock('./utils-help', () => ({ makeBottomSheetProps: () => ({}) }));
jest.mock('@/hooks/useAppGesture', () => ({
  useHandleBackPressClosable: () => undefined,
}));
jest.mock('@/components/AutoLockView', () => ({
  useRefreshAutoLockPanResponder: () => ({ panResponder: { panHandlers: {} } }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {} }),
}));
jest.mock('@/hooks/useAppLayout', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@/components/Approval/components/map', () => ({
  APPROVAL_SNAP_POINTS: {},
}));
jest.mock('./security', () => ({
  bottomSheetModalSecurityApis: {
    removeAtSensitiveModal: jest.fn(),
    markAtSensitiveModal: jest.fn(),
  },
}));
jest.mock('@/components/Screenshot/hooks', () => ({
  storeApiScreenshotReport: { markIsScreenshotReportFree: jest.fn() },
}));
jest.mock('@/core/utils/startupScheduler', () => ({
  runStartupTask: jest.fn(),
}));
jest.mock('@/core/utils/startupTaskManifest', () => ({ STARTUP_TASKS: {} }));
jest.mock('@/core/utils/perf', () => ({ perfEvents: {} }));

it.each([false, true])(
  'presents once after commit without a timer (strict=%s)',
  async strict => {
    mockPresent.mockClear();
    mockClose.mockClear();
    jest.useFakeTimers();
    const presented = jest.fn();
    const id: MODAL_ID = 'WALLETCONNECT_PAIRING_commit-test';
    globalSheetModalEvents.on(EVENT_NAMES.PRESENTED, presented);
    const view = render(
      strict ? (
        <React.StrictMode>
          <GlobalBottomSheetModal2024 />
        </React.StrictMode>
      ) : (
        <GlobalBottomSheetModal2024 />
      ),
    );
    try {
      await act(async () => {
        globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
          name: MODAL_NAMES.WALLETCONNECT_PAIRING,
          preventScreenshotOnModalOpen: true,
        });
        await Promise.resolve();
      });
      // No runAllTimers: availability of the committed ref drives presentation.
      expect(mockPresent).toHaveBeenCalledTimes(1);
      expect(
        (bottomSheetModalSecurityApis.markAtSensitiveModal as jest.Mock).mock
          .invocationCallOrder[0],
      ).toBeLessThan(mockPresent.mock.invocationCallOrder[0]);
      expect(presented).toHaveBeenCalledTimes(1);
      expect(presented).toHaveBeenCalledWith(id);
      act(() => globalSheetModalEvents.emit(EVENT_NAMES.PRESENT, id));
      expect(mockPresent).toHaveBeenCalledTimes(1);
      act(() => globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id));
      act(() => globalSheetModalEvents.emit(EVENT_NAMES.PRESENT, id));
      expect(mockPresent).toHaveBeenCalledTimes(1);
    } finally {
      view.unmount();
      globalSheetModalEvents.off(EVENT_NAMES.PRESENTED, presented);
      jest.useRealTimers();
    }
  },
);

it('emits CLOSING when a close animation starts and keeps the caller onAnimate', async () => {
  mockPresent.mockClear();
  mockClose.mockClear();
  const closing = jest.fn();
  const callerOnAnimate = jest.fn();
  const id: MODAL_ID = 'WALLETCONNECT_PAIRING_closing';
  globalSheetModalEvents.on(EVENT_NAMES.CLOSING, closing);
  const view = render(<GlobalBottomSheetModal2024 />);
  try {
    await act(async () => {
      globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
        name: MODAL_NAMES.WALLETCONNECT_PAIRING,
        bottomSheetModalProps: { onAnimate: callerOnAnimate },
      });
      await Promise.resolve();
    });

    act(() => {
      mockLastBottomSheetProps.current.onAnimate(0, -1, 300, 0);
    });
    expect(closing).toHaveBeenCalledTimes(1);
    expect(closing).toHaveBeenCalledWith(id);
    expect(callerOnAnimate).toHaveBeenCalledWith(0, -1, 300, 0);

    act(() => {
      mockLastBottomSheetProps.current.onAnimate(0, 0, 300, 300);
    });
    expect(closing).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    globalSheetModalEvents.off(EVENT_NAMES.CLOSING, closing);
  }
});

it('settles a wait-for-dismiss sheet synchronously when clear-all runs', async () => {
  mockPresent.mockClear();
  mockClose.mockClear();
  mockDismiss.mockClear();
  const closed = jest.fn();
  const removed = jest.fn();
  const id: MODAL_ID = 'WALLETCONNECT_PAIRING_clear_all';
  globalSheetModalEvents.on(EVENT_NAMES.CLOSED, closed);
  globalSheetModalEvents.on(EVENT_NAMES.REMOVE, removed);
  const view = render(<GlobalBottomSheetModal2024 />);
  try {
    await act(async () => {
      globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
        name: MODAL_NAMES.WALLETCONNECT_PAIRING,
      });
      await Promise.resolve();
    });
    // The opening animation is the host's confirmed-opening signal; until it
    // runs, waitForDismiss removal cancels the pending presentation.
    act(() => {
      mockLastBottomSheetProps.current.onAnimate(-1, 0, 0, 300);
    });

    act(() => {
      globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id, {
        waitForDismiss: true,
      });
    });
    expect(closed).not.toHaveBeenCalled();
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(mockClose).not.toHaveBeenCalled();

    act(() => removeAllGlobalBottomSheetModals());

    expect(closed).toHaveBeenCalledWith(id);
    expect(
      removed.mock.calls.some(
        ([callId, params]) => callId === id && params?.waitForDismiss === false,
      ),
    ).toBe(true);
  } finally {
    view.unmount();
    globalSheetModalEvents.off(EVENT_NAMES.CLOSED, closed);
    globalSheetModalEvents.off(EVENT_NAMES.REMOVE, removed);
  }
});

it('cancels a pending presentation removed before the sheet opens', async () => {
  mockPresent.mockClear();
  mockClose.mockClear();
  mockDismiss.mockClear();
  const closed = jest.fn();
  const id: MODAL_ID = 'WALLETCONNECT_PAIRING_pending-present';
  globalSheetModalEvents.on(EVENT_NAMES.CLOSED, closed);
  const view = render(<GlobalBottomSheetModal2024 />);
  try {
    await act(async () => {
      globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
        name: MODAL_NAMES.WALLETCONNECT_PAIRING,
      });
      await Promise.resolve();
    });
    expect(mockPresent).toHaveBeenCalledTimes(1);
    // The sheet has not reported a confirmed opening yet (its mount frame is
    // still queued), so removal must cancel the presentation instead of
    // calling dismiss() on a sheet gorhom has not mounted.
    act(() => {
      globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id, {
        waitForDismiss: true,
      });
    });
    expect(mockDismiss).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledWith(id);
    act(() => globalSheetModalEvents.emit(EVENT_NAMES.PRESENT, id));
    expect(mockPresent).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    globalSheetModalEvents.off(EVENT_NAMES.CLOSED, closed);
  }
});

it.each(['remove', 'clear-all', 'unmount'] as const)(
  'does not resurrect a pending sheet after %s while approval lookup is resolving',
  async cancellation => {
    mockPresent.mockClear();
    mockClose.mockClear();
    jest.mocked(bottomSheetModalSecurityApis.markAtSensitiveModal).mockClear();
    jest
      .mocked(storeApiScreenshotReport.markIsScreenshotReportFree)
      .mockClear();
    let resolveApproval!: (value: undefined) => void;
    mockGetApproval.mockReturnValueOnce(
      new Promise<undefined>(resolve => {
        resolveApproval = resolve;
      }),
    );
    const presented = jest.fn();
    const id: MODAL_ID = 'WALLETCONNECT_PAIRING_cancel-before-commit';
    globalSheetModalEvents.on(EVENT_NAMES.PRESENTED, presented);
    const view = render(<GlobalBottomSheetModal2024 />);
    try {
      act(() => {
        globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
          name: MODAL_NAMES.WALLETCONNECT_PAIRING,
          preventScreenshotOnModalOpen: true,
          screenshotReportFreeBeforeModalClose: true,
        });
      });
      expect(mockPresent).not.toHaveBeenCalled();
      act(() => {
        if (cancellation === 'remove') {
          globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id);
        } else if (cancellation === 'clear-all') {
          removeAllGlobalBottomSheetModals();
        } else {
          view.unmount();
        }
      });
      await act(async () => {
        resolveApproval(undefined);
        await Promise.resolve();
      });
      expect(mockPresent).not.toHaveBeenCalled();
      expect(presented).not.toHaveBeenCalled();
      expect(
        bottomSheetModalSecurityApis.markAtSensitiveModal,
      ).not.toHaveBeenCalled();
      expect(
        storeApiScreenshotReport.markIsScreenshotReportFree,
      ).not.toHaveBeenCalled();

      if (cancellation !== 'unmount') {
        const nextId: MODAL_ID = 'WALLETCONNECT_PAIRING_after-cancellation';
        await act(async () => {
          globalSheetModalEvents.emit(EVENT_NAMES.CREATE, nextId, {
            name: MODAL_NAMES.WALLETCONNECT_PAIRING,
          });
          await Promise.resolve();
        });
        expect(mockPresent).toHaveBeenCalledTimes(1);
        expect(presented).toHaveBeenCalledWith(nextId);
      }
    } finally {
      view.unmount();
      globalSheetModalEvents.off(EVENT_NAMES.PRESENTED, presented);
      mockGetApproval.mockReset().mockResolvedValue(undefined);
    }
  },
);

it.each([false, true])(
  'keeps a replacement request when a cancelled lookup resolves (oldFirst=%s)',
  async oldFirst => {
    mockPresent.mockClear();
    jest.mocked(bottomSheetModalSecurityApis.markAtSensitiveModal).mockClear();
    const resolvers: Array<(value: undefined) => void> = [];
    for (let i = 0; i < 2; i++) {
      mockGetApproval.mockReturnValueOnce(
        new Promise<undefined>(resolve => resolvers.push(resolve)),
      );
    }
    const id: MODAL_ID = 'WALLETCONNECT_PAIRING_replacement';
    const view = render(<GlobalBottomSheetModal2024 />);
    try {
      act(() => {
        globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
          name: MODAL_NAMES.WALLETCONNECT_PAIRING,
          preventScreenshotOnModalOpen: true,
        });
        globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id);
        globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
          name: MODAL_NAMES.WALLETCONNECT_PAIRING,
        });
      });
      for (const index of oldFirst ? [0, 1] : [1, 0]) {
        await act(async () => {
          resolvers[index](undefined);
          await Promise.resolve();
        });
      }
      expect(mockPresent).toHaveBeenCalledTimes(1);
      expect(
        bottomSheetModalSecurityApis.markAtSensitiveModal,
      ).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      mockGetApproval.mockReset().mockResolvedValue(undefined);
    }
  },
);

it('clears pending present retry timers when the host unmounts with a null ref', async () => {
  jest.useFakeTimers();
  mockPresent.mockClear();
  mockRefAttach.current = false;
  const id: MODAL_ID = 'WALLETCONNECT_PAIRING_null-ref-unmount';
  const view = render(<GlobalBottomSheetModal2024 />);
  try {
    await act(async () => {
      globalSheetModalEvents.emit(EVENT_NAMES.CREATE, id, {
        name: MODAL_NAMES.WALLETCONNECT_PAIRING,
      });
      await Promise.resolve();
    });
    act(() => jest.advanceTimersByTime(100));
    expect(mockPresent).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBeGreaterThan(0);

    view.unmount();
    expect(jest.getTimerCount()).toBe(0);
    act(() => jest.advanceTimersByTime(1000));
    expect(mockPresent).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    mockRefAttach.current = true;
    jest.useRealTimers();
  }
});
