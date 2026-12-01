import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import type { SignerCtx } from '../domain/ctx';
import { signatureService } from '../services/SignatureService';
import { SignatureManager } from './SignatureManager';
import type { SignatureRequest } from './types';

// Only process boundaries are replaced: the signing service (network and
// keyring), hardware transports and the transaction history store.
jest.mock('../services/SignatureService', () => ({
  signatureService: {
    fingerprint: (txs: unknown) => JSON.stringify(txs),
    prepare: jest.fn(),
    send: jest.fn(),
  },
}));
jest.mock('@/core/apis', () => ({ apiLedger: {}, apiOneKey: {} }));
jest.mock('@/hooks/ledger/useLedgerStatus', () => ({
  callConnectLedgerModal: jest.fn(),
  setLedgerStatus: jest.fn(),
}));
jest.mock('@/hooks/onekey/useOneKeyStatus', () => ({
  callConnectOneKeyModal: jest.fn(),
  setOneKeyStatus: jest.fn(),
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    removeSigningTx: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('./MiniSignGasPanelController', () => ({
  getMiniSignGasPanelController: () => ({ reset: jest.fn() }),
}));
jest.mock('./blockedAddressDialog', () => ({
  showBlockedAddressDialog: jest.fn(),
}));
jest.mock('@/utils/chain', () => ({ findChain: jest.fn() }));

const prepare = signatureService.prepare as jest.Mock;
const send = signatureService.send as jest.Mock;

const txs = [{ chainId: 56, from: '0x1', to: '0x2' }];
const account = { type: 'SimpleKeyring', address: '0x1' };

const preparedCtx = {
  mode: 'ui',
  txs,
  chainId: 56,
  txsCalc: [{ preExecResult: { pre_exec: { success: true } } }],
  gasMethod: 'native',
  checkErrors: [],
} as unknown as SignerCtx;

const requestWithGa = (ga: Record<string, unknown>) =>
  ({ txs, config: { account, ga } } as unknown as SignatureRequest);

beforeEach(() => {
  prepare.mockReset().mockResolvedValue(preparedCtx);
  send.mockReset().mockResolvedValue([{ txHash: '0xabc' }]);
});

describe('SignatureManager prefetch reuse', () => {
  it('pre-execs with the prefetch config even when openDirect passes another', async () => {
    const prefetchGa = { preExecScope: PRE_EXEC_SCOPE.Lending };
    const submitGa = {
      preExecScope: PRE_EXEC_SCOPE.Lending,
      customActionTitleType: 'LENDING_SUPPLY',
    };
    const manager = new SignatureManager();

    await manager.prefetch(requestWithGa(prefetchGa));
    await expect(manager.openDirect(requestWithGa(submitGa))).resolves.toEqual([
      '0xabc',
    ]);

    // The same txs reuse the prefetched pre-exec, so its pending-tx scope is
    // the one the prefetch resolved: a prefetch must carry the feature's ga.
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.calls[0][0].config.ga).toEqual(prefetchGa);
    // The history tags still come from the submit.
    expect(send.mock.calls[0][0].config.ga).toEqual(submitGa);
  });
});
