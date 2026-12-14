import type { BridgeRecord, BridgeServiceStore } from './bridge';

function loadBridgeServiceModule() {
  jest.resetModules();

  class MockStoreServiceBase {
    store: BridgeServiceStore;

    constructor(_name: string, template: BridgeServiceStore) {
      this.store = { ...template };
    }

    protected mutateStore(recipe: (draft: BridgeServiceStore) => void) {
      recipe(this.store);
      return this.store;
    }
  }

  jest.doMock('@rabby-wallet/persist-store', () => ({
    StoreServiceBase: MockStoreServiceBase,
  }));
  jest.doMock('@/core/storage/storeConstant', () => ({
    APP_STORE_NAMES: { bridge: 'bridge' },
  }));
  const mockPostBridgeHistory = jest.fn().mockResolvedValue({ success: true });
  jest.doMock('../request', () => ({
    openapi: {
      postBridgeHistory: (...args: unknown[]) => mockPostBridgeHistory(...args),
    },
  }));
  jest.doMock('@/utils/tempoTx', () => ({
    getTxMatchData: jest.fn(() => '0xdata'),
  }));

  const { BridgeService } = require('./bridge') as typeof import('./bridge');
  return { BridgeService, mockPostBridgeHistory };
}

describe('core/services/bridge', () => {
  afterEach(() => {
    jest.resetModules();
  });

  const tx = { from: '0x9bba7ebC9c69db92950def377d732b91bb22d02f' };
  const info: BridgeRecord = {
    aggregator_id: 'lifi',
    bridge_id: 'stargate',
    from_chain_id: 'eth',
    from_token_id: 'eth',
    from_token_amount: '1',
    to_chain_id: 'arb',
    to_token_id: 'arb',
    to_token_amount: '0.99',
    tx,
    rabby_fee: 0.1,
    fee_rate: 0.0025,
    slippage: 0.005,
    duration: 60,
    tag: 'meme_coin',
  };

  it('posts the bridge history with the scenario tag, once', async () => {
    const { BridgeService, mockPostBridgeHistory } = loadBridgeServiceModule();
    const service = new BridgeService();

    service.addTx('ETH' as never, '0xdata', info);
    await service.postBridge('ETH' as never, '0xhash', tx as never);
    await service.postBridge('ETH' as never, '0xhash', tx as never);

    expect(mockPostBridgeHistory).toHaveBeenCalledTimes(1);
    expect(mockPostBridgeHistory).toHaveBeenCalledWith({
      ...info,
      tx,
      tx_id: '0xhash',
    });
    expect(mockPostBridgeHistory.mock.calls[0][0].tag).toBe('meme_coin');
  });
});
