import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import RNHelpers from '@/core/native/RNHelpers';
import {
  recordSharedGestureResidue,
  resetSharedGestureResidueRecords,
} from '@/devtools/gestureResidueStore';
import {
  FloatingGestureResiduePanel,
  toggleShowGestureResiduePanel,
} from './FloatingGestureResiduePanel';

const mockAppStateListeners = new Set<(state: string) => void>();
jest.mock('@/constant', () => ({ isNonPublicProductionEnv: true }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/core/native/RNHelpers', () => ({
  __esModule: true,
  default: {
    getGestureResidueSnapshot: jest.fn(),
    setGestureResidueProbeEnabled: jest.fn(),
  },
}));
jest.mock('@/core/storage/mmkv', () => {
  const { create } = require('zustand');
  return {
    zustandByMMKV: (_key: string, initialState: object) =>
      create(() => ({ ...initialState })),
  };
});

const nativeSnapshot = () => ({
  enabled: true,
  residues: [
    {
      id: 1,
      event: 'native-residue',
      viewClass: 'RCTView',
      reactTag: 10,
      staleHandlerTags: [3],
      leakedHandlerTags: [3],
      newHandlerTag: 4,
      message: 'native',
      at: 100,
    },
  ],
});

const flushPromises = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetSharedGestureResidueRecords();
  mockAppStateListeners.clear();
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, listener) => {
      const onChange = listener as (state: AppStateStatus) => void;
      mockAppStateListeners.add(onChange);
      return {
        remove: jest.fn(() => {
          mockAppStateListeners.delete(onChange);
        }),
      } as any;
    });
  toggleShowGestureResiduePanel(true);
  jest.mocked(RNHelpers.setGestureResidueProbeEnabled).mockClear();
  jest
    .mocked(RNHelpers.getGestureResidueSnapshot)
    .mockResolvedValue({ enabled: true, residues: [] });
});

afterEach(() => {
  toggleShowGestureResiduePanel(false);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('does not republish unchanged snapshots and pauses polling in background', async () => {
  jest
    .mocked(RNHelpers.getGestureResidueSnapshot)
    .mockImplementation(async () => nativeSnapshot());
  let renders = 0;
  const view = render(
    <React.Profiler
      id="gesture-residue-panel"
      onRender={() => {
        renders++;
      }}>
      <FloatingGestureResiduePanel />
    </React.Profiler>,
  );

  await flushPromises();
  expect(view.getByText(/native-residue/)).toBeTruthy();
  const getSnapshot = jest.mocked(RNHelpers.getGestureResidueSnapshot);
  expect(getSnapshot).toHaveBeenCalledTimes(1);
  const rendersAfterFirstSnapshot = renders;

  await advance(700);
  await flushPromises();
  await advance(700);
  await flushPromises();

  expect(getSnapshot).toHaveBeenCalledTimes(3);
  expect(renders).toBe(rendersAfterFirstSnapshot);

  act(() => {
    mockAppStateListeners.forEach(listener => listener('background'));
  });
  await flushPromises();
  expect(RNHelpers.setGestureResidueProbeEnabled).toHaveBeenLastCalledWith(
    false,
  );
  const callsWhenBackgrounded = getSnapshot.mock.calls.length;

  await advance(2100);
  await flushPromises();
  expect(getSnapshot.mock.calls.length).toBe(callsWhenBackgrounded);

  act(() => {
    mockAppStateListeners.forEach(listener => listener('active'));
  });
  await flushPromises();
  expect(getSnapshot.mock.calls.length).toBe(callsWhenBackgrounded + 1);
  expect(RNHelpers.setGestureResidueProbeEnabled).toHaveBeenLastCalledWith(
    true,
  );
  expect(view.getByText(/native-residue/)).toBeTruthy();
});

test('shows shared-gesture guard records merged with the native snapshot', async () => {
  recordSharedGestureResidue('shared gesture detected', {
    handlerName: 'PanGesture',
    firstTag: 11,
    reattachTag: 22,
  });

  const view = render(<FloatingGestureResiduePanel />);
  await flushPromises();

  expect(view.getByText(/shared-gesture PanGesture/)).toBeTruthy();
  expect(view.getByText(/stale=#11 leaked=#22 new=#22/)).toBeTruthy();
});

test('dismissing the panel disables the probe and stops polling', async () => {
  jest
    .mocked(RNHelpers.getGestureResidueSnapshot)
    .mockResolvedValue(nativeSnapshot());
  const view = render(<FloatingGestureResiduePanel />);
  await flushPromises();

  expect(view.getByText(/native-residue/)).toBeTruthy();
  const getSnapshot = jest.mocked(RNHelpers.getGestureResidueSnapshot);
  const callsBeforeDismiss = getSnapshot.mock.calls.length;

  fireEvent.press(view.getByLabelText('Close gesture residue panel'));
  await flushPromises();

  expect(view.queryByText(/native-residue/)).toBeNull();
  expect(RNHelpers.setGestureResidueProbeEnabled).toHaveBeenLastCalledWith(
    false,
  );

  await advance(2100);
  await flushPromises();
  expect(getSnapshot.mock.calls.length).toBe(callsBeforeDismiss);
});
