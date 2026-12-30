import type { GestureResidueRecord } from '@/core/native/specs/NativeRNHelpers';

const MAX_SHARED_GESTURE_RECORDS = 50;
const SHARED_RECORD_ID_BASE = 1_000_000;

export type SharedGestureDetails = {
  handlerName?: string;
  firstTag?: number;
  reattachTag?: number;
  stack?: string;
};

let nextSharedRecordId = SHARED_RECORD_ID_BASE;
const sharedGestureRecords: GestureResidueRecord[] = [];

export function recordSharedGestureResidue(
  message: string,
  details?: SharedGestureDetails,
): GestureResidueRecord {
  const firstTag =
    typeof details?.firstTag === 'number' ? details.firstTag : undefined;
  const reattachTag =
    typeof details?.reattachTag === 'number' ? details.reattachTag : undefined;
  const record: GestureResidueRecord = {
    id: nextSharedRecordId++,
    event: 'shared-gesture',
    viewClass: details?.handlerName || 'Gesture',
    staleHandlerTags: firstTag === undefined ? [] : [firstTag],
    leakedHandlerTags: reattachTag === undefined ? [] : [reattachTag],
    newHandlerTag: reattachTag,
    message,
    at: Date.now(),
  };

  sharedGestureRecords.push(record);
  if (sharedGestureRecords.length > MAX_SHARED_GESTURE_RECORDS) {
    sharedGestureRecords.splice(
      0,
      sharedGestureRecords.length - MAX_SHARED_GESTURE_RECORDS,
    );
  }

  return record;
}

export function getSharedGestureResidueRecords() {
  return sharedGestureRecords;
}

export function mergeGestureResidueRecords(
  nativeRecords?: readonly GestureResidueRecord[],
  sharedRecords: readonly GestureResidueRecord[] = sharedGestureRecords,
): GestureResidueRecord[] {
  return [...(nativeRecords ?? []), ...sharedRecords]
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.id - b.id)
    .slice(-MAX_SHARED_GESTURE_RECORDS);
}

export function resetSharedGestureResidueRecords() {
  sharedGestureRecords.length = 0;
  nextSharedRecordId = SHARED_RECORD_ID_BASE;
}
