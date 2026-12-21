import { Common, Hardfork } from '@ethereumjs/common';
import { TransactionFactory } from '@ethereumjs/tx';
import { bytesToHex } from '@ethereumjs/util';
import buildUnserializedTransaction from './buildUnserializedTransaction';

const base = {
  chainId: 8453,
  from: '0x2739f6e5fcf169b14d4529a35e95242577189560',
  to: '0xe7cd86e13ac4309349f30b3435a9d337750fc82d',
  value: '0x0',
  nonce: '0x1',
  gas: '0x169be',
  data: '0x',
};

describe('buildUnserializedTransaction', () => {
  it('serializes a legacy tx byte-for-byte as the old SpuriousDragon common did', () => {
    const txParams = { ...base, gasPrice: '0x3d4780' };
    const legacyCommon = Common.custom({
      chainId: 8453,
      defaultHardfork: Hardfork.SpuriousDragon,
    });
    const expected = TransactionFactory.fromTxData(
      { ...txParams, gasLimit: txParams.gas },
      { common: legacyCommon },
    ).serialize();

    const tx = buildUnserializedTransaction({ txParams });

    expect(tx.type).toBe(0);
    expect(bytesToHex(tx.serialize())).toBe(bytesToHex(expected));
  });

  // Regression for RangeError: number is not integral (Sentry RABBY-MOBILE-8CZ):
  // callers pass only txParams, so the common used to get chainId NaN.
  it.each([
    ['hex string', '0x2'],
    ['number', 2],
  ])('serializes a dapp 1559 tx with type as %s', (_label, type) => {
    const tx = buildUnserializedTransaction({
      txParams: {
        ...base,
        type,
        maxFeePerGas: '0x3d4780',
        maxPriorityFeePerGas: '0x1',
      },
    });

    expect(tx.type).toBe(2);
    expect(tx.serialize().length).toBeGreaterThan(0);
  });

  it('maps gasPrice into 1559 fee fields when the signing page only tracks gasPrice', () => {
    const tx = buildUnserializedTransaction({
      txParams: { ...base, type: '0x2', gasPrice: '0x3d4780' },
    });

    expect(tx.toJSON()).toMatchObject({
      maxFeePerGas: '0x3d4780',
      maxPriorityFeePerGas: '0x3d4780',
    });
  });

  it('falls back to the meta chainId when txParams has none', () => {
    const { chainId: _omit, ...txParams } = base;
    const tx = buildUnserializedTransaction({
      txParams: { ...txParams, type: '0x2', maxFeePerGas: '0x2' },
      chainId: 10,
    });

    expect(tx.common.chainId()).toBe(BigInt(10));
  });

  it('serializes a pre-sign 7702 tx with tuple authorizations', () => {
    const tx = buildUnserializedTransaction({
      txParams: {
        ...base,
        type: '0x4',
        maxFeePerGas: '0x2',
        maxPriorityFeePerGas: '0x1',
        authorizationList: [
          [8453, '0x0000000000000000000000000000000000000000', 2],
        ],
      },
    });

    expect(tx.type).toBe(4);
    expect(tx.serialize().length).toBeGreaterThan(0);
  });

  it('throws a descriptive error instead of a RangeError when no chainId is known', () => {
    const { chainId: _omit, ...txParams } = base;

    expect(() =>
      buildUnserializedTransaction({
        txParams: { ...txParams, type: '0x2', maxFeePerGas: '0x2' },
      }),
    ).toThrow('buildUnserializedTransaction requires a valid chainId');
  });
});
