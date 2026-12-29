import { ethers } from 'ethers';
import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import { isQueuedSafeTransaction, matchesSafeCalldata } from './safeProposal';

describe('isQueuedSafeTransaction', () => {
  it('only treats explicit internal queue requests as read-only proposals', () => {
    expect(isQueuedSafeTransaction(INTERNAL_REQUEST_ORIGIN, true)).toBe(true);
    expect(isQueuedSafeTransaction(INTERNAL_REQUEST_ORIGIN, undefined)).toBe(
      false,
    );
    expect(isQueuedSafeTransaction(INTERNAL_REQUEST_ORIGIN, 'true')).toBe(
      false,
    );
    expect(isQueuedSafeTransaction('https://example.com', true)).toBe(false);
    expect(isQueuedSafeTransaction(undefined, true)).toBe(false);
  });
});

describe('matchesSafeCalldata', () => {
  const token = new ethers.utils.Interface([
    'function approve(address,uint256)',
  ]);
  const spender = '0x1111111111111111111111111111111111111111';
  const approve = (amount: ethers.BigNumberish) =>
    token.encodeFunctionData('approve', [spender, amount]);
  const unlimited = approve(ethers.constants.MaxUint256);

  it('rejects a reduced preview when the proposal still approves unlimited', () => {
    expect(matchesSafeCalldata(approve(1), unlimited)).toBe(false);
    expect(matchesSafeCalldata(unlimited, approve(1))).toBe(false);
  });

  it('compares bytes, including empty calldata and leading zeros', () => {
    expect(matchesSafeCalldata(unlimited, unlimited)).toBe(true);
    expect(matchesSafeCalldata('0xAaBb', '0xaabb')).toBe(true);
    expect(matchesSafeCalldata('0x', '0x')).toBe(true);
    expect(matchesSafeCalldata('0x', '0x00')).toBe(false);
    expect(matchesSafeCalldata('0x0001', '0x01')).toBe(false);
  });

  it.each([undefined, null, 0, '', '0x1', '0xgg'])(
    'rejects missing or malformed calldata (%p) on either side',
    invalid => {
      expect(matchesSafeCalldata(invalid, '0x')).toBe(false);
      expect(matchesSafeCalldata('0x', invalid)).toBe(false);
      expect(matchesSafeCalldata(invalid, invalid)).toBe(false);
    },
  );
});
