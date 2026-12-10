import { CHAINS_ENUM } from '@/constant/chains';

export const SAFE_GAS_LIMIT_RATIO = {
  '1284': 2,
  '1285': 2,
  '1287': 2,
};

export const SAFE_GAS_LIMIT_BUFFER = {
  '996': 0.86,
  '49088': 0.86,
  '3068': 0.86,
};

export const DEFAULT_GAS_LIMIT_BUFFER = 0.95;

export const GAS_TOP_UP_ADDRESS = '0x7559e1bbe06e94aeed8000d5671ed424397d25b5';
export const GAS_TOP_UP_PAY_ADDRESS =
  '0x1f1f2bf8942861e6194fda1c0a9f13921c0cf117';
export const FREE_GAS_ADDRESS = '0x76dd65529dc6c073c1e0af2a5ecc78434bdbf7d9';

export const DEFAULT_GAS_LIMIT_RATIO = 1.5;

export const MINIMUM_GAS_LIMIT = 21000;

// non-opstack L2 chains
export const L2_ENUMS = [
  CHAINS_ENUM.ARBITRUM,
  CHAINS_ENUM.AURORA,
  CHAINS_ENUM.NOVA,
  CHAINS_ENUM.BOBA,
  CHAINS_ENUM.MANTLE,
  CHAINS_ENUM.LINEA,
  CHAINS_ENUM.MANTA,
  CHAINS_ENUM.SCRL,
  CHAINS_ENUM.ERA,
  CHAINS_ENUM.PZE,
  CHAINS_ENUM.MANTA,
  CHAINS_ENUM.OP,
  CHAINS_ENUM.BASE,
  CHAINS_ENUM.ZORA,
  CHAINS_ENUM.OPBNB,
  CHAINS_ENUM.BLAST,
  CHAINS_ENUM.MODE,
  'DBK',
  'MINT',
  'CYBER',
  'KATANA',
  'WORLD',
  'INK',
  'SONEIUM',
];

// opstack L2 chains
export const OP_STACK_ENUMS = [
  CHAINS_ENUM.OP,
  CHAINS_ENUM.BASE,
  CHAINS_ENUM.ZORA,
  CHAINS_ENUM.OPBNB,
  CHAINS_ENUM.BLAST,
  CHAINS_ENUM.MODE,
  'DBK',
  'MINT',
  'CYBER',
  'KATANA',
  'WORLD',
  'INK',
  'SONEIUM',
];

export const CAN_NOT_SPECIFY_INTRINSIC_GAS_CHAINS = [...L2_ENUMS];

const MORPH = 'MORPH' as CHAINS_ENUM;

// scroll-style chains charge an l1 data fee on top of `gas * price + value`,
// read from a `getL1Fee(bytes)` oracle predeploy whose address differs per chain
export const SCROLL_STYLE_L1_GAS_ORACLE: Record<string, string> = {
  [CHAINS_ENUM.SCRL]: '0x5300000000000000000000000000000000000002',
  [MORPH]: '0x530000000000000000000000000000000000000f',
};

const ARB_LIKE_L2_CHAINS = [CHAINS_ENUM.ARBITRUM, CHAINS_ENUM.AURORA];

export const CAN_ESTIMATE_L1_FEE_CHAINS = [
  ...OP_STACK_ENUMS,
  ...Object.keys(SCROLL_STYLE_L1_GAS_ORACLE),
  ...ARB_LIKE_L2_CHAINS,
  CHAINS_ENUM.PZE,
  CHAINS_ENUM.ERA,
  CHAINS_ENUM.LINEA,
  'CITREA',
];

export const ALIAS_ADDRESS = {
  [GAS_TOP_UP_ADDRESS]: 'Gas Top Up',
  [GAS_TOP_UP_PAY_ADDRESS]: 'Gas Top Up',
  [FREE_GAS_ADDRESS]: 'Free Gas',
};
