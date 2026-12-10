import { CHAINS_ENUM } from '@/types/chain';
import { getSwapGasReserveGasLimit } from './utils';

jest.mock('@rabby-wallet/rabby-swap', () => ({ isSwapWrapToken: jest.fn() }));
jest.mock('@/utils/chain', () => ({ findChainByEnum: jest.fn() }));

describe('getSwapGasReserveGasLimit', () => {
  it('reserves 1M gas on Ethereum and 2M elsewhere', () => {
    expect(getSwapGasReserveGasLimit(CHAINS_ENUM.ETH)).toBe(1000000);
    expect(getSwapGasReserveGasLimit(CHAINS_ENUM.BSC)).toBe(2000000);
  });
});
