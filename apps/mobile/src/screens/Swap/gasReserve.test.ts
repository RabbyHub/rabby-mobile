import { CHAINS_ENUM } from '@/types/chain';
import {
  getSwapGasReserveFallbackGasLimit,
  getSwapGasReserveGasLimit,
} from './utils';

jest.mock('@rabby-wallet/rabby-swap', () => ({ isSwapWrapToken: jest.fn() }));
jest.mock('@/utils/chain', () => ({ findChainByEnum: jest.fn() }));

describe('getSwapGasReserveGasLimit', () => {
  it('reserves 1M gas on Ethereum and 2M elsewhere', () => {
    expect(getSwapGasReserveGasLimit(CHAINS_ENUM.ETH)).toBe(1000000);
    expect(getSwapGasReserveGasLimit(CHAINS_ENUM.BSC)).toBe(2000000);
  });

  it('reserves 5M gas for a Tempo fee token', () => {
    // a 0x76 approve + bridge/swap batch is signed with up to ~3.5M gas
    expect(getSwapGasReserveGasLimit('TEMPO', { isTempoFeeToken: true })).toBe(
      5000000,
    );
    expect(getSwapGasReserveGasLimit('TEMPO')).toBe(2000000);
  });
});

describe('getSwapGasReserveFallbackGasLimit', () => {
  it('falls back to the default reserve only for a Tempo fee token', () => {
    expect(
      getSwapGasReserveFallbackGasLimit('TEMPO', { isTempoFeeToken: true }),
    ).toBe(2000000);
    expect(getSwapGasReserveFallbackGasLimit(CHAINS_ENUM.ETH)).toBeUndefined();
  });
});
