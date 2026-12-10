import type {
  ExplainTxResponse,
  TokenItem,
  TransactionAction,
} from '@rabby-wallet/rabby-api/dist/types';
import { fetchActionRequiredData } from '@rabby-wallet/rabby-action';
import { prepareSignTxActions } from './prepareSignTxActions';

jest.mock('@rabby-wallet/rabby-action', () => ({
  ...jest.requireActual('@rabby-wallet/rabby-action'),
  fetchActionRequiredData: jest.fn(async () => ({})),
}));
jest.mock('@/constant/gas', () => ({ ALIAS_ADDRESS: {} }));
jest.mock('@/core/apis/keyring', () => ({}));
jest.mock('@/core/apis/provider', () => ({}));
jest.mock('@/core/request', () => ({ openapi: {}, testOpenapi: {} }));
jest.mock('@/core/serviceApi/keyring', () => ({}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({}));
jest.mock('@/core/serviceApi/whitelist', () => ({}));
jest.mock('@/hooks/useCexSupportList', () => ({ getCexInfo: jest.fn() }));
jest.mock('@/utils/chain', () => ({ isTestnet: () => false }));
jest.mock('@/utils/time', () => ({}));

const tx = {
  chainId: 1,
  from: '0x1111111111111111111111111111111111111111',
  to: '0x2222222222222222222222222222222222222222',
  gas: '0x0',
  nonce: '0x1',
  value: '0x0',
  data: '0x',
};
const token = {
  id: '0x3333333333333333333333333333333333333333',
  amount: 10,
  price: 1,
} as TokenItem;
const swap: TransactionAction = {
  type: 'swap_token',
  data: {
    pay_token: token,
    receive_token: { ...token, min_amount: 4, min_raw_amount: '4' },
    receiver: tx.from,
  },
};
const revoke: TransactionAction = {
  type: 'revoke_token',
  data: { token, spender: tx.to },
};

function inputs(action: TransactionAction, gasUsed: number, received: number) {
  return {
    address: tx.from,
    chainServerId: 'eth',
    parsedTx: { action, log_id: 'parse' },
    tx,
    simulation: {
      pre_exec_version: 'v2',
      gas: { gas_used: gasUsed },
      balance_change: {
        success: received > 0,
        receive_token_list: [
          { ...token, amount: received, raw_amount: String(received) },
        ],
      },
    } as ExplainTxResponse,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('a successful swap simulation updates the receipt and its slippage check together', async () => {
  const previous = await prepareSignTxActions(inputs(swap, 0, 0));
  expect(previous.actions[0]?.ctx.swap?.slippageTolerance).toBeNull();

  const refreshed = await prepareSignTxActions({
    ...inputs(swap, 51000, 8),
    previous,
  });
  expect(refreshed.actions[0]?.data.swap?.receiveToken.amount).toBe(8);
  expect(refreshed.actions[0]?.ctx.swap).toMatchObject({
    slippageTolerance: 0.5,
    usdValuePercentage: -0.2,
  });

  const unchanged = await prepareSignTxActions({
    ...inputs(swap, 52000, 8),
    previous: refreshed,
  });
  expect(unchanged).toBe(refreshed);
  expect(fetchActionRequiredData).toHaveBeenCalledTimes(2);
});

test('reuses the unaffected action in a batch and rebuilds the revoke gas check', async () => {
  const batch = { type: 'multi_actions', data: [swap, revoke] };
  const previous = await prepareSignTxActions(inputs(batch, 21000, 8));
  const refreshed = await prepareSignTxActions({
    ...inputs(batch, 80000, 8),
    previous,
  });
  expect(refreshed.type).toBe('multi');
  expect(refreshed.actions[0]).toBe(previous.actions[0]);
  expect(refreshed.actions[1]?.ctx.revokeApprove?.gasUsed).toBe(80000);
  expect(fetchActionRequiredData).toHaveBeenCalledTimes(3);
});
