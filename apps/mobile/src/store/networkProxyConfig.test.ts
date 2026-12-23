import {
  createDefaultNetworkProxyConfig,
  isValidNetworkProxyDomainPattern,
  isValidNetworkProxyHost,
  matchNetworkProxyDomain,
  normalizeStoredNetworkProxyConfig,
  parsePersistedNetworkProxyConfig,
  resolveNetworkProxyRoute,
  serializeNetworkProxyConfig,
  validateNetworkProxyConfig,
  type NetworkProxyConfig,
} from './networkProxyConfig';

function makeConfig(
  overrides: Partial<NetworkProxyConfig> = {},
): NetworkProxyConfig {
  return {
    ...createDefaultNetworkProxyConfig(),
    enabled: true,
    ...overrides,
  };
}

describe('networkProxyConfig', () => {
  it('uses the documented default endpoint and routing', () => {
    expect(createDefaultNetworkProxyConfig()).toEqual({
      enabled: false,
      defaultUseProxy: true,
      protocol: 'http',
      host: '127.0.0.1',
      port: 7890,
      rules: [],
    });
  });

  it('validates hosts and rejects IPv6', () => {
    expect(isValidNetworkProxyHost('127.0.0.1')).toBe(true);
    expect(isValidNetworkProxyHost('127.0.0.1.')).toBe(true);
    expect(isValidNetworkProxyHost('proxy.example.com')).toBe(true);
    expect(isValidNetworkProxyHost('localhost')).toBe(true);
    expect(isValidNetworkProxyHost('2001:db8::1')).toBe(false);
    expect(isValidNetworkProxyHost('999.1.1.1')).toBe(false);
    expect(isValidNetworkProxyHost('bad host')).toBe(false);
    expect(isValidNetworkProxyHost('https://proxy.example.com')).toBe(false);
  });

  it('validates exact domains and wildcard suffixes', () => {
    expect(isValidNetworkProxyDomainPattern('rabby.io')).toBe(true);
    expect(isValidNetworkProxyDomainPattern('*.rabby.io')).toBe(true);
    expect(isValidNetworkProxyDomainPattern('*.127.0.0.1')).toBe(false);
    expect(isValidNetworkProxyDomainPattern('*')).toBe(false);
    expect(isValidNetworkProxyDomainPattern('foo.*.rabby.io')).toBe(false);
  });

  it('matches exact and wildcard domains case-insensitively', () => {
    expect(matchNetworkProxyDomain('Rabby.IO', 'rabby.io')).toBe(true);
    expect(matchNetworkProxyDomain('*.rabby.io', 'api.rabby.io')).toBe(true);
    expect(matchNetworkProxyDomain('*.rabby.io', 'a.b.rabby.io')).toBe(true);
    expect(matchNetworkProxyDomain('*.rabby.io', 'rabby.io')).toBe(false);
    expect(matchNetworkProxyDomain('*.rabby.io', 'evilrabby.io')).toBe(false);
  });

  it('resolves disabled, default, and first-match-wins routes', () => {
    const disabled = makeConfig({ enabled: false });
    expect(
      resolveNetworkProxyRoute(disabled, {
        linkType: 'https',
        host: 'api.rabby.io',
      }),
    ).toBe('disabled');

    const config = makeConfig({
      defaultUseProxy: false,
      rules: [
        {
          id: 'wildcard-direct',
          domain: '*.rabby.io',
          linkTypes: ['http', 'https'],
          useProxy: false,
        },
        {
          id: 'exact-proxy',
          domain: 'api.rabby.io',
          linkTypes: ['https'],
          useProxy: true,
        },
        {
          id: 'ws-proxy',
          domain: 'socket.rabby.io',
          linkTypes: ['wss'],
          useProxy: true,
        },
      ],
    });

    // First matching rule wins, even though a later exact rule would proxy it.
    expect(
      resolveNetworkProxyRoute(config, {
        linkType: 'https',
        host: 'api.rabby.io',
      }),
    ).toBe('direct');
    expect(
      resolveNetworkProxyRoute(config, {
        linkType: 'wss',
        host: 'socket.rabby.io',
      }),
    ).toBe('proxy');
    expect(
      resolveNetworkProxyRoute(config, {
        linkType: 'https',
        host: 'socket.rabby.io',
      }),
    ).toBe('direct');
    expect(
      resolveNetworkProxyRoute(config, {
        linkType: 'https',
        host: 'new-domain.example',
      }),
    ).toBe('direct');
  });

  it('validates the whole config and normalizes values', () => {
    const result = validateNetworkProxyConfig({
      enabled: true,
      defaultUseProxy: true,
      protocol: 'socks5',
      host: ' Proxy.Example.COM. ',
      port: '7890',
      rules: [
        {
          id: 'a',
          domain: ' *.Rabby.IO ',
          linkTypes: ['wss', 'http', 'wss'],
          useProxy: false,
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.config).toEqual({
      enabled: true,
      defaultUseProxy: true,
      protocol: 'socks5',
      host: 'proxy.example.com',
      port: 7890,
      rules: [
        {
          id: 'a',
          domain: '*.rabby.io',
          linkTypes: ['http', 'wss'],
          useProxy: false,
        },
      ],
    });
  });

  it('reports invalid endpoint, IPv6, port, domain, and link types', () => {
    const result = validateNetworkProxyConfig({
      enabled: true,
      defaultUseProxy: true,
      protocol: 'http',
      host: '2001:db8::1',
      port: 70000,
      rules: [
        {
          id: 'bad-domain',
          domain: 'foo.*.rabby.io',
          linkTypes: [],
          useProxy: 'yes',
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.join('\n')).toContain(
      'IPv6 addresses are not supported yet.',
    );
    expect(result.errors.join('\n')).toContain(
      'Port must be an integer between 1 and 65535.',
    );
    expect(result.errors.join('\n')).toContain(
      'Rule 1: enter an exact domain or wildcard',
    );
    expect(result.errors.join('\n')).toContain(
      'Rule 1: select at least one valid link type.',
    );
    expect(result.errors.join('\n')).toContain(
      'Rule 1: choose whether this rule uses the proxy.',
    );
  });

  it('parses zustand-persisted and bare JSON configs', () => {
    const config = {
      enabled: true,
      defaultUseProxy: false,
      protocol: 'http',
      host: '127.0.0.1',
      port: 7890,
      rules: [
        {
          id: 'r1',
          domain: '*.example.com',
          linkTypes: ['https'],
          useProxy: true,
        },
      ],
    };

    expect(
      parsePersistedNetworkProxyConfig(
        JSON.stringify({ state: config, version: 0 }),
      ),
    ).toEqual(config);
    expect(parsePersistedNetworkProxyConfig(JSON.stringify(config))).toEqual(
      config,
    );
    expect(parsePersistedNetworkProxyConfig('not json')).toEqual(
      createDefaultNetworkProxyConfig(),
    );
  });

  it('drops invalid persisted rules and falls back invalid defaults', () => {
    expect(
      normalizeStoredNetworkProxyConfig({
        enabled: 'yes',
        defaultUseProxy: false,
        protocol: 'ftp',
        host: 'bad host',
        port: 0,
        rules: [
          { domain: '*.example.com', linkTypes: ['https'], useProxy: true },
          { domain: 'bad..domain', linkTypes: ['http'], useProxy: true },
          { domain: 'ok.example.com', linkTypes: [], useProxy: true },
        ],
      }),
    ).toEqual({
      enabled: false,
      defaultUseProxy: false,
      protocol: 'http',
      host: '127.0.0.1',
      port: 7890,
      rules: [
        {
          id: 'rule-1',
          domain: '*.example.com',
          linkTypes: ['https'],
          useProxy: true,
        },
      ],
    });
  });

  it('serializes the native config without the zustand wrapper', () => {
    const config = makeConfig({
      rules: [
        {
          id: 'r1',
          domain: 'api.rabby.io',
          linkTypes: ['http', 'ws'],
          useProxy: true,
        },
      ],
    });
    expect(JSON.parse(serializeNetworkProxyConfig(config))).toEqual(config);
  });
});
