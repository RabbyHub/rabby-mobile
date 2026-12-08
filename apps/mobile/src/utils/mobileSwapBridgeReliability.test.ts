import {
  BRIDGE_QUOTE_MAX_AGE_MS,
  EIP1967_BEACON_SLOT,
  EIP1967_IMPLEMENTATION_SLOT,
  isBridgeQuoteExpired,
  resolveEip7702UnwrapAccessList,
  shouldPreserveExactInternalGas,
} from './eip7702Unwrap';
import { convert1559ToLegacy, convertLegacyTo1559 } from './transactionGas';

describe('rabby-mobile Swap & Bridge reliability guards', () => {
  const userAddr = '0x1111111111111111111111111111111111111111';
  const wethAddr = '0x4200000000000000000000000000000000000006';
  const delegateAddr = '0x7702cb554e6bfb442cb743a7df23154544a7176c';
  const implAddr = '0x69007702764179f14f51cdce752f4f775d74e139';
  const withdrawData =
    '0x2e1a7d4d0000000000000000000000000000000000000000000000000de0b6b3a7640000';

  it('builds EIP-7702 unwrap accessList and preserves it across legacy/1559 conversions', async () => {
    const requestETHRpc = jest.fn(async (req: { method: string; params: any[] }) => {
      if (req.method === 'eth_getCode') {
        return `0xef0100${delegateAddr.slice(2)}`;
      }
      if (
        req.method === 'eth_getStorageAt' &&
        req.params[1] === EIP1967_IMPLEMENTATION_SLOT
      ) {
        return `0x000000000000000000000000${implAddr.slice(2)}`;
      }
      return '0x0';
    });

    const accessList = await resolveEip7702UnwrapAccessList({
      from: userAddr,
      to: wethAddr,
      data: withdrawData,
      chainServerId: 'base',
      wrapTokenAddress: wethAddr,
      requestETHRpc,
    });

    expect(accessList).toEqual([
      {
        address: userAddr,
        storageKeys: [EIP1967_IMPLEMENTATION_SLOT, EIP1967_BEACON_SLOT],
      },
      {
        address: delegateAddr,
        storageKeys: [],
      },
      {
        address: implAddr,
        storageKeys: [],
      },
    ]);

    const tx1559 = convertLegacyTo1559({
      chainId: 8453,
      from: userAddr,
      to: wethAddr,
      data: withdrawData,
      value: '0x0',
      gas: '0x15f90',
      gasPrice: '0x3b9aca00',
      nonce: '0x1',
      accessList,
    } as any);
    expect((tx1559 as any).accessList).toEqual(accessList);

    const txLegacy = convert1559ToLegacy(tx1559 as any);
    expect((txLegacy as any).accessList).toEqual(accessList);
  });

  it('forces internal Swap/Bridge contract calls through calcGasLimit safety ratio instead of raw 1.0x tx.gas', () => {
    expect(
      shouldPreserveExactInternalGas({
        tx: {
          gas: '0x30d40',
          data: '0x12345678',
          isBridge: true,
        },
      }),
    ).toBe(false);

    expect(
      shouldPreserveExactInternalGas({
        tx: {
          gas: '0x30d40',
          data: '0x12345678',
          isSwap: true,
        },
      }),
    ).toBe(false);

    expect(
      shouldPreserveExactInternalGas({
        tx: {
          gas: '0x5208',
          data: '0x',
        },
        isSend: true,
      }),
    ).toBe(true);
  });

  it('enforces 30s Bridge quote expiry gate', () => {
    const now = 1_700_000_000_000;
    expect(BRIDGE_QUOTE_MAX_AGE_MS).toBe(30_000);
    expect(isBridgeQuoteExpired({ fetchedAt: now - 29_999, now })).toBe(false);
    expect(isBridgeQuoteExpired({ fetchedAt: now - 30_001, now })).toBe(true);
    expect(isBridgeQuoteExpired({ fetchedAt: undefined, now })).toBe(true);
  });
});
