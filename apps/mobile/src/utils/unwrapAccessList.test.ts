import { assertSignedAccessList } from './unwrapAccessList';
import {
  ERC1967_IMPLEMENTATION_SLOT as slot,
  prepareUnwrapAccessList,
} from './unwrapAccessList';

const user = '0x1111111111111111111111111111111111111111';
const implementation = '0x000100abaad02f1cfc8bbe32bd5a564817339e72';
const tx = {
  from: user,
  to: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2',
  data: `0x2e1a7d4d${'1'.padStart(64, '0')}`,
  value: '0x0',
};
const rpc = (code = '0xef01007702cb554e6bfb442cb743a7df23154544a7176c') =>
  jest.fn(async (method: string) => {
    if (method === 'eth_blockNumber') return '0x100';
    if (method === 'eth_getCode') return code;
    if (method === 'eth_getStorageAt')
      return `0x${implementation.slice(2).padStart(64, '0')}`;
    throw new Error('Unexpected RPC');
  });

test('warms both the proxy slot and current implementation at one block', async () => {
  const request = rpc();
  const result = await prepareUnwrapAccessList(tx, 'eth', request);
  expect(result).toEqual({
    ...tx,
    accessList: [
      { address: user, storageKeys: [slot] },
      { address: implementation, storageKeys: [] },
    ],
  });
  expect(request.mock.calls).toEqual([
    ['eth_blockNumber', []],
    ['eth_getCode', [user, '0x100']],
    ['eth_getStorageAt', [user, slot, '0x100']],
  ]);
});

test.each(['0x', '0xef01002222222222222222222222222222222222222222'])(
  'does not assume an ERC-1967 layout for %s',
  async code => {
    const request = rpc(code);
    expect(await prepareUnwrapAccessList(tx, 'eth', request)).toBe(tx);
    expect(request).toHaveBeenCalledTimes(2);
  },
);

test.each([
  { ...tx, data: '0xd0e30db0' },
  { ...tx, to: user },
  { ...tx, value: '0x1' },
])('does not query state for unrelated transactions', async input => {
  const request = rpc();
  expect(await prepareUnwrapAccessList(input, 'eth', request)).toBe(input);
  expect(request).not.toHaveBeenCalled();
});

test('merges without mutating or duplicating existing access entries', async () => {
  const input = { ...tx, accessList: [{ address: user, storageKeys: [slot] }] };
  const result = await prepareUnwrapAccessList(input, 'eth', rpc());
  expect(input.accessList).toHaveLength(1);
  expect(result.accessList).toHaveLength(2);
  expect(result.accessList?.[0].storageKeys).toEqual([slot]);
});

test('does not silently proceed when the known proxy implementation cannot be read', async () => {
  const request = rpc();
  request.mockImplementation(async method => {
    if (method === 'eth_getStorageAt') throw new Error('unavailable');
    return rpc()(method);
  });
  await expect(prepareUnwrapAccessList(tx, 'eth', request)).rejects.toThrow(
    'unavailable',
  );
});

test('bounds stalled custom RPC lookups with a fast timeout', async () => {
  const stalledRequest = jest.fn(
    () => new Promise<string>(() => {}),
  );
  await expect(
    prepareUnwrapAccessList(tx, 'eth', stalledRequest, 25),
  ).rejects.toThrow('timed out after 25ms');
});

describe('signed access list integrity', () => {
  const accessList = [{ address: '0xABC', storageKeys: ['0xDEF'] }];
  it('accepts identical lists regardless of hex case', () => {
    expect(() =>
      assertSignedAccessList(
        { accessList },
        {
          toJSON: () => ({
            accessList: [{ address: '0xabc', storageKeys: ['0xdef'] }],
          }),
        },
      ),
    ).not.toThrow();
  });
  it('refuses missing or modified access lists before broadcasting', () => {
    expect(() => assertSignedAccessList({ accessList }, {})).toThrow();
    expect(() =>
      assertSignedAccessList(
        { accessList },
        {
          toJSON: () => ({
            accessList: [{ address: '0xabc', storageKeys: [] }],
          }),
        },
      ),
    ).toThrow();
  });
  it('does not impose an access list on ordinary transactions', () => {
    expect(() => assertSignedAccessList({}, {})).not.toThrow();
  });
});

it('refuses a device signature over different bytes even if the adapter restores the list', () => {
  const accessList = [{ address: '0xabc', storageKeys: [] }];
  expect(() =>
    assertSignedAccessList(
      { from: '0xabc', accessList },
      {
        toJSON: () => ({ accessList }),
        getSenderAddress: () => ({ toString: () => '0xdef' }),
      },
    ),
  ).toThrow('different transaction');
});
