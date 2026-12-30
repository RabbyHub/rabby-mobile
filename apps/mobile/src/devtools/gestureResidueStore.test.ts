import { toast } from '@/components2024/Toast';
import type { GestureResidueRecord } from '@/core/native/specs/NativeRNHelpers';
import {
  mergeGestureResidueRecords,
  recordSharedGestureResidue,
  resetSharedGestureResidueRecords,
} from './gestureResidueStore';
import { reportRNGHSharedGesture } from './rnghPatchAssert';

jest.mock('@/components2024/Toast', () => ({
  toast: { show: jest.fn() },
}));
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Native: jest.fn() },
}));

const nativeRecord = (overrides: Partial<GestureResidueRecord> = {}) =>
  ({
    id: 1,
    event: 'native-residue',
    viewClass: 'RCTView',
    reactTag: 10,
    staleHandlerTags: [3],
    leakedHandlerTags: [3],
    newHandlerTag: 4,
    message: 'native',
    at: 100,
    ...overrides,
  } as GestureResidueRecord);

beforeEach(() => {
  resetSharedGestureResidueRecords();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('feeds a shared-gesture guard event into the panel snapshot', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});

  reportRNGHSharedGesture('shared gesture detected', {
    handlerName: 'PanGesture',
    firstTag: 11,
    reattachTag: 22,
  });

  const snapshot = mergeGestureResidueRecords([nativeRecord()]);

  expect(snapshot).toHaveLength(2);
  expect(snapshot[0]).toMatchObject({ event: 'native-residue' });
  expect(snapshot[1]).toMatchObject({
    event: 'shared-gesture',
    viewClass: 'PanGesture',
    staleHandlerTags: [11],
    leakedHandlerTags: [22],
    newHandlerTag: 22,
    message: 'shared gesture detected',
  });
  expect(toast.show).toHaveBeenCalledWith('shared gesture detected');
});

test('keeps the shared-gesture record store bounded and time ordered', () => {
  for (let index = 0; index < 60; index++) {
    recordSharedGestureResidue(`shared-${index}`, {
      handlerName: 'PanGesture',
    });
  }

  const snapshot = mergeGestureResidueRecords();

  expect(snapshot).toHaveLength(50);
  expect(snapshot[0].message).toBe('shared-10');
  expect(snapshot[49].message).toBe('shared-59');
});
