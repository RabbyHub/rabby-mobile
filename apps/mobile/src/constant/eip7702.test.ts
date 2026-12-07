import { CHAINS_ENUM } from '@/types/chain';

import { getEIP7702RevokeSupportedChains } from './eip7702';

describe('getEIP7702RevokeSupportedChains', () => {
  it('filters candidates from the current chain list on every call', () => {
    expect(
      getEIP7702RevokeSupportedChains([{ enum: CHAINS_ENUM.ETH }]),
    ).toEqual([CHAINS_ENUM.ETH]);
    expect(
      getEIP7702RevokeSupportedChains([{ enum: CHAINS_ENUM.BSC }]),
    ).toEqual([CHAINS_ENUM.BSC]);
  });
});
