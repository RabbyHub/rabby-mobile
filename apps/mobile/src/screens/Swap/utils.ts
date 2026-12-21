import { CHAINS_ENUM } from '@/types/chain';
import { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { isSwapWrapToken as matchSwapWrapToken } from '@rabby-wallet/rabby-swap';
import BigNumber from 'bignumber.js';
import { findChainByEnum } from '@/utils/chain';
import { TEMPO_MAX_AMOUNT_RESERVE_GAS_LIMIT } from '@/constant/tempo';

export const tokenAmountBn = (token: TokenItem) => {
  return new BigNumber(token?.raw_amount_hex_str || 0, 16).div(
    10 ** token.decimals,
  );
};

export function getSwapNativeTokenAddress(chain: CHAINS_ENUM) {
  return findChainByEnum(chain)!.nativeTokenAddress;
}

export function getSwapChainId(chain: CHAINS_ENUM) {
  return findChainByEnum(chain)!.id;
}

export function isSwapWrapToken(
  payTokenId: string,
  receiveId: string,
  chain: CHAINS_ENUM,
) {
  return matchSwapWrapToken(
    payTokenId,
    receiveId,
    chain,
    getSwapNativeTokenAddress(chain),
  );
}

/** gasLimit reserved for paying gas when spending the gas token ("Max") */
export const getSwapGasReserveGasLimit = (
  chain: CHAINS_ENUM | string | undefined,
  options?: { isTempoFeeToken?: boolean },
) => {
  if (options?.isTempoFeeToken) {
    return TEMPO_MAX_AMOUNT_RESERVE_GAS_LIMIT;
  }
  return chain === CHAINS_ENUM.ETH ? 1000000 : 2000000;
};

/**
 * Smaller gas limit to fall back on when the balance cannot cover
 * `getSwapGasReserveGasLimit`, so Max never reserves less than before.
 */
export const getSwapGasReserveFallbackGasLimit = (
  chain: CHAINS_ENUM | string | undefined,
  options?: { isTempoFeeToken?: boolean },
) => (options?.isTempoFeeToken ? getSwapGasReserveGasLimit(chain) : undefined);
