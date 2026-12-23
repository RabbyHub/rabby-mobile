import {
  NETWORK_PROXY_STORAGE_KEY,
  createDefaultNetworkProxyConfig,
  type NetworkProxyConfig,
} from './networkProxyConfig';

const mockApplyConfig = jest.fn();
const mockReloadFromMMKV = jest.fn();

function mockNativeModule() {
  jest.doMock('@/core/native/RabbyNetworkProxy', () => ({
    __esModule: true,
    default: {
      applyConfig: mockApplyConfig,
      reloadFromMMKV: mockReloadFromMMKV,
    },
  }));
}

const persistedConfig: NetworkProxyConfig = {
  enabled: true,
  defaultUseProxy: false,
  protocol: 'socks5',
  host: '10.0.0.2',
  port: 9000,
  rules: [
    {
      id: 'persisted-rule',
      domain: '*.rabby.io',
      linkTypes: ['https', 'wss'],
      useProxy: true,
    },
  ],
};

describe('networkProxy store', () => {
  beforeEach(() => {
    jest.resetModules();
    mockApplyConfig.mockReset();
    mockReloadFromMMKV.mockReset();
    mockNativeModule();
  });

  afterEach(() => {
    jest.dontMock('@/constant');
    jest.dontMock('@/core/native/RabbyNetworkProxy');
  });

  it('hydrates the persisted config and persists validated changes', async () => {
    jest.doMock('@/constant', () => ({
      isNonPublicProductionEnv: true,
    }));
    const mmkv = require('@/core/storage/mmkv');
    mmkv.appMMKVInstance.set(
      NETWORK_PROXY_STORAGE_KEY,
      JSON.stringify({ state: persistedConfig, version: 0 }),
    );
    mockApplyConfig.mockResolvedValue({
      applied: true,
      closedWebSockets: 2,
    });

    const {
      getNetworkProxyConfig,
      saveNetworkProxyConfig,
    } = require('./networkProxy');
    expect(getNetworkProxyConfig()).toEqual(persistedConfig);

    const nextConfig: NetworkProxyConfig = {
      ...persistedConfig,
      enabled: true,
      defaultUseProxy: true,
      host: 'proxy.example.com',
      port: 7890,
      rules: [
        {
          id: 'rule-1',
          domain: 'api.example.com',
          linkTypes: ['http', 'https'],
          useProxy: false,
        },
      ],
    };

    const result = await saveNetworkProxyConfig(nextConfig);
    expect(result).toEqual({
      ok: true,
      config: nextConfig,
      applied: true,
      closedWebSockets: 2,
    });
    expect(getNetworkProxyConfig()).toEqual(nextConfig);
    expect(mockApplyConfig).toHaveBeenCalledWith(JSON.stringify(nextConfig));

    const raw = mmkv.appMMKVInstance.getString(NETWORK_PROXY_STORAGE_KEY);
    expect(JSON.parse(raw).state).toEqual(nextConfig);
  });

  it('rejects invalid configs without persisting or calling native', async () => {
    jest.doMock('@/constant', () => ({
      isNonPublicProductionEnv: true,
    }));
    const {
      getNetworkProxyConfig,
      saveNetworkProxyConfig,
    } = require('./networkProxy');
    const result = await saveNetworkProxyConfig({
      ...createDefaultNetworkProxyConfig(),
      enabled: true,
      host: '2001:db8::1',
      port: 7890,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('IPv6');
    expect(mockApplyConfig).not.toHaveBeenCalled();
    expect(getNetworkProxyConfig()).toEqual(createDefaultNetworkProxyConfig());
  });

  it('keeps proxy disabled in public production builds', async () => {
    jest.doMock('@/constant', () => ({
      isNonPublicProductionEnv: false,
    }));
    const {
      getNetworkProxyConfig,
      reloadNetworkProxyFromMMKV,
      saveNetworkProxyConfig,
    } = require('./networkProxy');

    expect(getNetworkProxyConfig()).toEqual(createDefaultNetworkProxyConfig());

    const saveResult = await saveNetworkProxyConfig(persistedConfig);
    expect(saveResult.ok).toBe(false);
    expect(mockApplyConfig).not.toHaveBeenCalled();

    await expect(reloadNetworkProxyFromMMKV()).resolves.toEqual({
      applied: false,
      closedWebSockets: 0,
    });
    expect(mockReloadFromMMKV).not.toHaveBeenCalled();
  });

  it('reloads native config and surfaces closed WebSocket count', async () => {
    jest.doMock('@/constant', () => ({
      isNonPublicProductionEnv: true,
    }));
    mockReloadFromMMKV.mockResolvedValue({
      applied: true,
      closedWebSockets: 1,
    });
    const { reloadNetworkProxyFromMMKV } = require('./networkProxy');

    await expect(reloadNetworkProxyFromMMKV()).resolves.toEqual({
      applied: true,
      closedWebSockets: 1,
    });
    expect(mockReloadFromMMKV).toHaveBeenCalledTimes(1);
  });
});
