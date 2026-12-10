import type { Chain, CHAINS_ENUM } from '@/types/chain';
import { SupportedChain } from '@rabby-wallet/rabby-api/dist/types';

const intToHex = (n: number) => {
  if (n % 1 !== 0) {
    throw new Error(`${n} is not int`);
  }
  return `0x${n.toString(16)}`;
};

// Chains whose enum is not serverId.toUpperCase(): older names that user
// data still stores
const CHAIN_ENUM_BY_SERVER_ID: Record<string, CHAINS_ENUM> = {
  xdai: 'GNOSIS',
  matic: 'POLYGON',
  arb: 'ARBITRUM',
  mtr: 'METER',
  pls: 'PULSE',
  ron: 'RONIN',
  mnt: 'MANTLE',
};

/**
 * @description the enum a chain gets in the chain list, even before the list
 * has that chain: `serverId.toUpperCase()`, except for the chains in
 * CHAIN_ENUM_BY_SERVER_ID.
 */
export function serverIdToChainEnum(serverId: string): CHAINS_ENUM {
  return CHAIN_ENUM_BY_SERVER_ID[serverId] || serverId.toUpperCase();
}

export function supportedChainToChain(item: SupportedChain): Chain {
  return {
    id: item.community_id,
    enum: serverIdToChainEnum(item.id),
    name: item.name,
    serverId: item.id,
    hex: intToHex(item.community_id),
    network: item.community_id + '',
    nativeTokenSymbol: item.native_token?.symbol,
    nativeTokenLogo: item.native_token?.logo,
    nativeTokenDecimals: item.native_token?.decimals,
    nativeTokenAddress: item.native_token?.id,
    needEstimateGas: item.need_estimate_gas,
    scanLink: `${item.explorer_host}/${
      item.id === 'heco' ? 'transaction' : 'tx'
    }/_s_`,
    logo: item.logo_url,
    whiteLogo: item.white_logo_url,
    eip: {
      '1559': item.eip_1559,
    },
    severity: item.severity,
  };
}
