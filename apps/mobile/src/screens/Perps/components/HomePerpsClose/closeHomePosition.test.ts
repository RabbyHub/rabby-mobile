import type { Account } from '@/core/startupServices/preference';
import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';

const mockState: {
  currentPerpsAccount: unknown;
  currentClearinghouseState: unknown;
  marketDataMap: Record<string, object>;
} = {
  currentClearinghouseState: null,
  currentPerpsAccount: null,
  marketDataMap: {},
};
const mockCalls: string[] = [];
const mockSdk: { exchange?: object; initAccount: jest.Mock } = {
  initAccount: jest.fn(() => {
    mockSdk.exchange = {};
  }),
};
/** The position the exchange reports on each refresh, last one repeated. */
let mockRemoteSizes: string[] = [];

jest.mock('@/core/apis/perps', () => ({
  apisPerps: { getPerpsSDK: () => mockSdk },
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  fetchAllDexsClearinghouseStateHttp: jest.fn(async () => undefined),
  fetchClearinghouseStateHttp: jest.fn(async () => {
    const szi =
      mockRemoteSizes.length > 1 ? mockRemoteSizes.shift() : mockRemoteSizes[0];
    mockState.currentClearinghouseState = {
      assetPositions: szi ? [{ position: { coin: 'BTC', szi } }] : [],
    };
    return true;
  }),
  fetchSpotStateHttp: jest.fn(async () => true),
  fetchUserAbstraction: jest.fn(async () => undefined),
  getDexByCoin: () => '',
  perpsStore: { getState: () => mockState },
  switchPerpsAccountBeforeNavigate: jest.fn((account: unknown) => {
    mockCalls.push('switch');
    mockState.currentPerpsAccount = account;
  }),
}));
jest.mock('@/hooks/perps/actions/perpsActionApproval', () => ({
  ensurePerpsActionApproval: jest.fn(async () => {
    mockCalls.push('approve');
  }),
}));
jest.mock('@/hooks/perps/actions/closePosition', () => ({
  buildPerpsClosePositionCommand: (command: object) => command,
  executePerpsClosePosition: jest.fn(async () => {
    mockCalls.push('order');
    return {
      confirmed: { acceptance: 'filled', price: '101', size: '0.5' },
      kind: 'filled',
    };
  }),
  isPerpsCloseMinimumNotionalError: () => false,
}));
jest.mock('@/hooks/perps/actions/actionError', () => ({
  isPerpsActionUserCancelled: (error: unknown) => error === 'Canceled',
}));
jest.mock('@/screens/PerpsMarketDetail/components/account/model', () => ({
  closeQuantitySummary: (size: string, percent: number) => ({
    quantity: String((Number(size) * percent) / 100),
  }),
}));

import { executePerpsClosePosition } from '@/hooks/perps/actions/closePosition';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import { switchPerpsAccountBeforeNavigate } from '@/hooks/perps/usePerpsStore';
import { closeHomePosition } from './closeHomePosition';

const account = { address: '0xAbC', type: 'Simple Key Pair' } as Account;
const other = { address: '0xdef', type: 'Simple Key Pair' } as Account;
const position = {
  coin: 'BTC',
  leverage: { type: 'isolated', value: 40 },
  szi: '-1',
} as AssetPosition['position'];
const close = () => closeHomePosition({ account, closePercent: 50, position });
const mockExecute = jest.mocked(executePerpsClosePosition);

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockRemoteSizes = ['-1'];
  mockSdk.exchange = {};
  mockState.currentClearinghouseState = null;
  mockState.currentPerpsAccount = other;
  mockState.marketDataMap = {
    BTC: { midPx: '100', pxDecimals: 1, szDecimals: 3 },
  };
});

it("switches to the position's account before approving and ordering", async () => {
  await expect(close()).resolves.toEqual({
    fill: { acceptance: 'filled', price: '101', size: '0.5' },
    kind: 'closed',
  });
  expect(mockCalls).toEqual(['switch', 'approve', 'order']);
  expect(mockExecute).toHaveBeenCalledWith(
    expect.objectContaining({
      account,
      direction: 'short',
      expectedPositionSize: '1',
      orderType: 'market',
      size: '0.5',
    }),
  );
});

it('keeps the current account, whatever the case of its address', async () => {
  mockState.currentPerpsAccount = { ...account, address: '0xabc' };
  await close();
  expect(switchPerpsAccountBeforeNavigate).not.toHaveBeenCalled();
  expect(mockCalls).toEqual(['approve', 'order']);
});

it('creates the exchange client when no Perps screen has opened yet', async () => {
  mockSdk.exchange = undefined;
  await close();
  expect(mockSdk.initAccount).toHaveBeenCalledWith(account.address);
});

it('orders nothing once the position changed, before or during approval', async () => {
  mockRemoteSizes = ['-2'];
  await expect(close()).resolves.toEqual({ kind: 'changed' });
  expect(ensurePerpsActionApproval).not.toHaveBeenCalled();

  mockRemoteSizes = ['-1', ''];
  await expect(close()).resolves.toEqual({ kind: 'changed' });
  expect(mockExecute).not.toHaveBeenCalled();
});

it('reports a fill as closed even if the account changed meanwhile', async () => {
  const confirmed = {
    acceptance: 'filled' as const,
    price: '101',
    size: '1',
  };
  mockExecute.mockResolvedValueOnce({ confirmed, kind: 'staleContext' });
  await expect(close()).resolves.toEqual({ fill: confirmed, kind: 'closed' });
});

it('tells a cancelled signature and an unknown outcome from a failure', async () => {
  jest.mocked(ensurePerpsActionApproval).mockRejectedValueOnce('Canceled');
  await expect(close()).resolves.toEqual({ kind: 'cancelled' });
  mockExecute.mockResolvedValueOnce({ kind: 'unknownOutcome' });
  await expect(close()).resolves.toMatchObject({ kind: 'unknown' });
  mockExecute.mockResolvedValueOnce({ error: 'rejected', kind: 'failed' });
  await expect(close()).resolves.toMatchObject({
    error: 'rejected',
    kind: 'failed',
  });
});
