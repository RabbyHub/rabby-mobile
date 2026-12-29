import { isHexString } from 'ethereumjs-util';
import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';

// Only the internal Safe queue has already built a transaction to sign.
export function isQueuedSafeTransaction(
  origin: string | undefined,
  requestedViewGnosisSafe: unknown,
) {
  return origin === INTERNAL_REQUEST_ORIGIN && requestedViewGnosisSafe === true;
}

export function matchesSafeCalldata(preview: unknown, proposal: unknown) {
  return (
    typeof preview === 'string' &&
    typeof proposal === 'string' &&
    preview.length % 2 === 0 &&
    isHexString(preview) &&
    isHexString(proposal) &&
    preview.toLowerCase() === proposal.toLowerCase()
  );
}
