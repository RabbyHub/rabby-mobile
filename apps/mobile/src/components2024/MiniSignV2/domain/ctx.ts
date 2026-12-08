import type { WithAccessList } from '@/utils/unwrapAccessList';
import type { GasLevel, Tx } from '@rabby-wallet/rabby-api/dist/types';
import type {
  CalcItem,
  GasAccountCheckResult,
  SecurityResult,
  PreparedContext,
} from './types';
import type { OpenApiService } from '@rabby-wallet/rabby-api';
import BigNumber from 'bignumber.js';

export type SignerCtx = {
  fingerprint: string;
  open: boolean;
  mode: 'ui' | 'direct';
  txs: Tx[];
  chainId: number;
  is1559: boolean;
  gasList: GasLevel[];
  selectedGas: GasLevel | null;
  txsCalc: CalcItem[];
  nativeTokenPrice?: number;
  nativeTokenBalance?: string;
  checkErrors?: {
    code: number;
    msg: string;
    level?: 'warn' | 'danger' | 'forbidden';
  }[];
  gasless?: Awaited<ReturnType<OpenApiService['gasLessTxsCheck']>>;
  gasAccount?: GasAccountCheckResult;
  engineResults?: SecurityResult;
  gasMethod?: 'native' | 'gasAccount';
  manualGasMethod?: 'native' | 'gasAccount';
  useGasless?: boolean;
  noCustomRPC?: boolean;
  supportedAddrType?: boolean;
  error?: string;
  isGasNotEnough?: boolean;
  signInfo?: {
    currentTxIndex: number;
    totalTxs: number;
    status: 'pending' | 'signing' | 'signed' | 'failed';
  };
  selectedGasCost?: {
    gasCostUsd: BigNumber;
    gasCostAmount: BigNumber;
    maxGasCostAmount: BigNumber;
    gasCostRawAmount: BigNumber;
    maxGasCostRawAmount: BigNumber;
  };
  gasFeeTooHigh?: boolean;
  disabledProcess?: boolean;
  gasPaymentPending?: boolean;
  // tx from/to hit the blocked-address list; signing must be refused
  isBlocked?: boolean;
} & PreparedContext;

export const buildFingerprint = (txs: Tx[]) =>
  txs
    .map(
      t =>
        // calldata is not lowercased: that copies it, and a case-only mismatch only re-prefetches
        `${t.chainId}|${(t.from || '').toLowerCase()}|${(
          t.to || ''
        ).toLowerCase()}|${t.value || ''}|${t.data || ''}|${JSON.stringify(
          (t as WithAccessList<Tx>).accessList || [],
        )}`,
    )
    .join(';');
