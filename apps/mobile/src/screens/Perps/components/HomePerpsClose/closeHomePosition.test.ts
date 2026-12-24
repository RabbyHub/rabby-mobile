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
const mockGetRemoteState = jest.fn();
const mockSdk: {
  exchange?: object;
  info: object;
  initAccount: jest.Mock;
  isWebSocketConnected: boolean;
} = {
  info: { getClearingHouseState: mockGetRemoteState },
  initAccount: jest.fn(() => {
    mockSdk.exchange = {};
  }),
  isWebSocketConnected: true,
};
const mockStateOf = (szi: string) => ({
  assetPositions: szi ? [{ position: { coin: 'BTC', szi } }] : [],
});
/** The position the Home stream last reported. */
let mockHomeSize = '';

jest.mock('@/core/apis/perps', () => ({
  apisPerps: { getPerpsSDK: () => mockSdk },
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  fetchSpotStateHttp: jest.fn(async () => true),
  getDexByCoin: () => '',
  perpsStore: { getState: () => mockState },
  refreshHomePositionsHttp: jest.fn(async () => undefined),
  seedClearinghouseStateFromHome: jest.fn(() => {
    mockState.currentClearinghouseState = mockStateOf(mockHomeSize);
  }),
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
  defaultClosePositionDependencies: {},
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
  mockHomeSize = '-1';
  mockSdk.exchange = {};
  mockSdk.isWebSocketConnected = true;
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
    expect.anything(),
    { refreshFillInBackground: true },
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
  mockHomeSize = '-2';
  await expect(close()).resolves.toEqual({ kind: 'changed' });
  expect(ensurePerpsActionApproval).not.toHaveBeenCalled();

  mockHomeSize = '-1';
  jest.mocked(ensurePerpsActionApproval).mockImplementationOnce(async () => {
    mockState.currentClearinghouseState = mockStateOf('');
  });
  await expect(close()).resolves.toEqual({ kind: 'changed' });
  expect(mockExecute).not.toHaveBeenCalled();
});

it('asks the exchange for the position only while the stream is down', async () => {
  await close();
  expect(mockGetRemoteState).not.toHaveBeenCalled();

  mockSdk.isWebSocketConnected = false;
  mockGetRemoteState.mockResolvedValueOnce(mockStateOf('-1'));
  await expect(close()).resolves.toMatchObject({ kind: 'closed' });
  expect(mockGetRemoteState).toHaveBeenCalledTimes(1);

  mockExecute.mockClear();
  mockGetRemoteState.mockResolvedValueOnce(mockStateOf('-2'));
  await expect(close()).resolves.toEqual({ kind: 'changed' });
  mockGetRemoteState.mockRejectedValueOnce(new Error('Request timeout'));
  await expect(close()).resolves.toMatchObject({ kind: 'failed' });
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
  // How the approval sheet of a Trezor or Keystone rejects.
  jest
    .mocked(ensurePerpsActionApproval)
    .mockRejectedValueOnce(
      Object.assign(new Error('user cancel'), { code: 4001 }),
    );
  await expect(close()).resolves.toEqual({ kind: 'cancelled' });
  mockExecute.mockResolvedValueOnce({ kind: 'unknownOutcome' });
  await expect(close()).resolves.toMatchObject({ kind: 'unknown' });
  mockExecute.mockResolvedValueOnce({ error: 'rejected', kind: 'failed' });
  await expect(close()).resolves.toMatchObject({
    error: 'rejected',
    kind: 'failed',
  });
});
