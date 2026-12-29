type SentryModule = typeof import('./sentry');
type SentryEvent = Parameters<SentryModule['shouldDropSentryEvent']>[0];
type SentryEventHint = NonNullable<
  Parameters<SentryModule['shouldDropSentryEvent']>[1]
>;

function mockNativeHelpers() {
  jest.doMock('react-native-haptic-feedback', () => ({
    trigger: jest.fn(),
  }));
  jest.doMock('@/core/native/RNHelpers', () => ({
    __esModule: true,
    default: {
      iosExcludeFileFromBackup: jest.fn(() => Promise.resolve(true)),
    },
  }));
}

function mockSentryConstants(version = '1.0.0-test') {
  jest.doMock('@/constant', () => ({
    APP_VERSIONS: {
      forSentry: version,
    },
  }));
  jest.doMock('@/constant/env', () => ({
    SENTRY_DEBUG: false,
    getSentryEnv: () => 'test',
  }));
}

const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;

function loadSentryModule(
  preference: Record<string, unknown>,
  options: { dev?: boolean } = {},
) {
  jest.resetModules();
  mockNativeHelpers();
  mockSentryConstants();
  (globalThis as { __DEV__?: boolean }).__DEV__ = options.dev ?? false;

  const { appStorage } =
    require('@/core/storage/mmkv') as typeof import('@/core/storage/mmkv');
  const { APP_STORE_NAMES } =
    require('@/core/storage/storeConstant') as typeof import('@/core/storage/storeConstant');

  appStorage.clearAll();
  appStorage.setItem(APP_STORE_NAMES.preference, preference);

  const sentry =
    require('@sentry/react-native') as typeof import('@sentry/react-native');
  const sentryModule = require('./sentry') as SentryModule;

  return {
    sentry,
    sentryModule,
  };
}

function loadSentryFilterModule() {
  jest.resetModules();
  mockNativeHelpers();
  mockSentryConstants('0.0.0-test');
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;

  return require('./sentry') as SentryModule;
}

function makeEvent(message: string): SentryEvent {
  return {
    message,
  };
}

describe('core/sentry', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
    jest.dontMock('@/core/native/RNHelpers');
    jest.dontMock('react-native-haptic-feedback');
    jest.dontMock('@/constant');
    jest.dontMock('@/constant/env');
  });

  it('does not initialize while opted out', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: true,
    });

    sentryModule.initSentry();

    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('does not initialize in dev builds', () => {
    const { sentry, sentryModule } = loadSentryModule(
      {
        userBehaviorTrackingOptOut: false,
      },
      { dev: true },
    );

    sentryModule.initSentry();

    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('initializes enabled and keeps events when tracking is allowed', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });

    sentryModule.initSentry();

    const options = (sentry.init as jest.Mock).mock.calls[0][0];
    const event = { event_id: 'event-id' };

    expect(options.enabled).toBe(true);
    expect(options.enableAutoSessionTracking).toBe(true);
    expect(options.beforeBreadcrumb(event)).toBe(event);
    expect(options.beforeSend(event)).toBe(event);
    expect(options.beforeSendTransaction(event)).toBe(event);
  });

  it.each([
    [
      'android-keychain-failure',
      {
        keychain_failure_reason: 'auth_required',
        keychain_storage: 'KeystoreAESGCM',
        keychain_retry_failure: 'verification_failed',
        keychain_flow: 'set_password_guide',
      },
    ],
    [
      'android-keychain-read-recovered',
      {
        keychain_flow: 'unlock',
        keychain_request_result: 'cancelled',
        keychain_retry_outcome: 'recovered',
        keychain_retry_stage: 'decrypt_second',
      },
    ],
    [
      'android-keychain-read-recovered',
      {
        keychain_request_result: 'prompt_incomplete',
        keychain_retry_reason: 'unsupported',
      },
    ],
    [
      'android-biometric-prompt-recovered',
      { keychain_flow: 'unlock', fallback_succeeded: 'true' },
    ],
    [
      'android-keychain-recovered-write-verification',
      { keychain_request_result: 'verification_failed' },
    ],
    [
      'android-set-password-guide-result',
      { guide_outcome: 'credential_refresh_failed', guide_cohort: 'expanded' },
    ],
  ] as const)(
    'retains bounded %s tags through the production filter',
    (scene, tags) => {
      const { sentry, sentryModule } = loadSentryModule({
        userBehaviorTrackingOptOut: false,
      });
      sentryModule.initSentry();
      const options = (sentry.init as jest.Mock).mock.calls[0][0];
      const event = {
        message: scene,
        tags: { scene, ...tags },
        extra: { readRetry: { callbackToFailureMs: 2 } },
      };
      expect(options.beforeSend(event)).toEqual(event);
    },
  );

  it('drops filtered errors through beforeSend while tracking is allowed', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });

    sentryModule.initSentry();

    const options = (sentry.init as jest.Mock).mock.calls[0][0];

    expect(options.beforeSend(makeEvent('Network Error'))).toBeNull();
  });

  it.each([undefined, 'perps_deposit', 'gas_account_deposit'] as const)(
    'keeps only the source tag distinct in the bridge report for %s',
    source => {
      const { sentry, sentryModule } = loadSentryModule({
        userBehaviorTrackingOptOut: false,
      });
      const { BridgeError, BRIDGE_ERRORS } =
        require('@rabby-wallet/rabby-bridge') as typeof import('@rabby-wallet/rabby-bridge');
      const { reportBridgeSdkError } =
        require('./bridgeSdkReport') as typeof import('./bridgeSdkReport');
      sentryModule.initSentry();

      const report = new BridgeError(BRIDGE_ERRORS.FROM_AMOUNT_MISMATCH, {
        aggregatorId: 'relay',
      }).toJSON();
      reportBridgeSdkError(report, source);

      const [event, hint] = (sentry.captureEvent as jest.Mock).mock.calls[0];
      const options = (sentry.init as jest.Mock).mock.calls[0][0];
      const outgoingEvent = options.beforeSend(event, hint);
      expect(outgoingEvent.message).toBe('bridge SDK validation failed');
      expect(outgoingEvent.tags.bridge_source).toBe(source);
      expect(outgoingEvent.fingerprint).toEqual([
        'bridge-sdk-validation',
        report.error_code,
        'relay',
        'unknown',
      ]);
    },
  );

  it('initializes on sync when tracking becomes allowed', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });

    sentryModule.syncSentryUserBehaviorTrackingEnabled();

    expect(sentry.init).toHaveBeenCalledTimes(1);
  });

  it('syncs an initialized client enabled state from preference', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: true,
    });
    const options = { enabled: true, enableAutoSessionTracking: true };
    const close = jest.fn(() => Promise.resolve());

    (sentry.getClient as jest.Mock).mockReturnValue({
      getOptions: () => options,
    });
    (sentry as typeof sentry & { close: typeof close }).close = close;

    sentryModule.syncSentryUserBehaviorTrackingEnabled();

    expect(options.enabled).toBe(false);
    expect(options.enableAutoSessionTracking).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('sentry filtering', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
    jest.dontMock('@/core/native/RNHelpers');
    jest.dontMock('react-native-haptic-feedback');
    jest.dontMock('@/constant');
    jest.dontMock('@/constant/env');
  });

  it.each([
    'device is inactive, please activate it first',
    'device not found',
    'Network request failed',
    'Network Error',
    'Network request timed out',
    'Request timeout',
    'Request timed out',
    'Request failed with status code 503',
    'timeout exceeded',
    'AxiosError: timeout exceeded',
    'Failed to connect',
    '[connectFeService] Empty push token, cannot connect to push server',
    "You've already added this chain",
    'Billing is unavailable. This may be a problem with your device, or the Play Store may be down.',
    'Stop loss cancel errorerror: {}',
  ])('drops known noisy exception: %s', message => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();

    expect(shouldDropSentryEvent(makeEvent(message))).toBe(true);
  });

  it('drops known noisy exception values', () => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();

    expect(
      shouldDropSentryEvent({
        exception: {
          values: [
            {
              type: 'AxiosError',
              value: 'Network Error',
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('drops errors with http protocol text', () => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();

    expect(
      shouldDropSentryEvent(
        makeEvent('Request failed for https://api.rabby.io/v1/test'),
      ),
    ).toBe(true);

    expect(
      shouldDropSentryEvent({
        exception: {
          values: [
            {
              type: 'Error',
              value: 'Request timeout',
              stacktrace: {
                frames: [
                  {
                    filename:
                      '@rabby-wallet/hyperliquid-sdk/dist/client/http-client',
                  },
                ],
              },
            },
          ],
        },
      }),
    ).toBe(true);
  });

  it('drops synthetic event objects captured as exceptions', () => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();
    const hint: SentryEventHint = {
      originalException: {
        _bubbles: true,
        _cancelable: true,
        _composed: true,
      },
    };

    expect(
      shouldDropSentryEvent(
        {
          exception: {
            values: [
              {
                type: 'apply',
                value:
                  'Object captured as exception with keys: _bubbles, _cancelable, _composed',
              },
            ],
          },
        },
        hint,
      ),
    ).toBe(true);
  });

  it('keeps unrelated errors', () => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();

    expect(
      shouldDropSentryEvent(makeEvent('Unexpected database failure')),
    ).toBe(false);
  });

  it('drops a wrapped error whose cause is not an Error but is network noise', () => {
    const { shouldDropSentryEvent } = loadSentryFilterModule();
    const wrapped = (cause: unknown) => new Error('postSwap failed', { cause });
    const event: SentryEvent = {
      exception: { values: [{ type: 'Error', value: 'postSwap failed' }] },
    };

    expect(
      shouldDropSentryEvent(event, {
        originalException: wrapped({ message: 'Network Error' }),
      }),
    ).toBe(true);
    expect(
      shouldDropSentryEvent(event, {
        originalException: wrapped(wrapped('Request timed out')),
      }),
    ).toBe(true);
    expect(
      shouldDropSentryEvent(event, {
        originalException: wrapped({ message: 'bad quote' }),
      }),
    ).toBe(false);
  });

  // Shape of the postSwap report in SwapService: a fixed title, the failure as
  // its cause, the quote in extra. Runs through a real Sentry client so linked
  // errors, inbound filters and beforeSend all apply as in the app.
  it('filters wrapped errors by their cause and keeps quote token ids', async () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });
    sentryModule.initSentry();
    const options = (sentry.init as jest.Mock).mock.calls[0][0];
    const core = jest.requireActual(
      '@sentry/core',
    ) as typeof import('@sentry/core');
    const events: Array<Record<string, any>> = [];
    const client = new core.ServerRuntimeClient({
      dsn: 'https://public@o0.ingest.sentry.io/0',
      integrations: [
        core.inboundFiltersIntegration(),
        core.linkedErrorsIntegration(),
      ],
      ignoreErrors: options.ignoreErrors,
      beforeSend: (event, hint) => {
        const kept = options.beforeSend(event, hint);
        if (kept) {
          events.push(kept);
        }
        return kept;
      },
      stackParser: core.createStackParser(core.nodeStackLineParser()),
      transport: transportOptions =>
        core.createTransport(transportOptions, () =>
          Promise.resolve({ statusCode: 200 }),
        ),
    });
    client.init();
    const scope = new core.Scope();
    scope.setClient(client);

    const quote = {
      pay_token_id: USDC,
      pay_token_amount: 100,
      receive_token_id: WETH,
      receive_token_amount: 0.03,
      slippage: 0.005,
    };
    const axiosError = Object.assign(
      new Error('Request failed with status code 502'),
      { name: 'AxiosError', code: 'ERR_BAD_RESPONSE' },
    );
    const extra = { quote, dex_id: 'uniswap3', fee_rate: 0.0025 };

    // Network noise, dropped by the ignore list through the cause.
    scope.captureException(
      new Error('postSwap failed', { cause: axiosError }),
      {
        captureContext: { extra },
      },
    );
    scope.captureException(
      new Error('postSwap failed', { cause: new TypeError('bad quote') }),
      { captureContext: { extra } },
    );
    await client.flush(2000);

    expect(events).toHaveLength(1);
    expect(
      events[0].exception.values.map(
        (value: { type: string; value: string }) =>
          `${value.type}: ${value.value}`,
      ),
    ).toEqual(['TypeError: bad quote', 'Error: postSwap failed']);
    expect(events[0].extra).toMatchObject(extra);
    await client.close(2000);
  });
});

const ADDRESS = '0x1234567890abcdef1234567890ABCDEF12345678';
const OTHER_ADDRESS = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
const TX_HASH = `0x${'ab'.repeat(32)}`;
const USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const WETH = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';

describe('sentry scrubbing', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
    jest.dontMock('@/core/native/RNHelpers');
    jest.dontMock('react-native-haptic-feedback');
    jest.dontMock('@/constant');
    jest.dontMock('@/constant/env');
  });

  function loadInitOptions() {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });
    sentryModule.initSentry();
    return {
      options: (sentry.init as jest.Mock).mock.calls[0][0],
      sentryModule,
    };
  }

  it('strips query strings from XHR breadcrumbs without mutating the input', () => {
    const { options, sentryModule } = loadInitOptions();
    const breadcrumb = {
      category: 'xhr',
      type: 'http',
      data: {
        method: 'GET',
        url: `https://api.rabby.io/v1/user/total_balance?id=${ADDRESS}`,
        'http.query': `?id=${ADDRESS}`,
        status_code: 200,
      },
    };

    const scrubbed = options.beforeBreadcrumb(breadcrumb);

    expect(scrubbed).toEqual({
      category: 'xhr',
      type: 'http',
      data: {
        method: 'GET',
        url: 'https://api.rabby.io/v1/user/total_balance',
        status_code: 200,
      },
    });
    expect(breadcrumb.data.url).toContain(ADDRESS);
    expect(breadcrumb.data['http.query']).toBe(`?id=${ADDRESS}`);
    expect(JSON.stringify(scrubbed)).not.toContain(ADDRESS);
    expect(sentryModule.SENTRY_REDACTED_ADDRESS).toBe('0x[redacted]');
  });

  it('redacts addresses in console breadcrumb arguments without touching live objects', () => {
    const { options } = loadInitOptions();
    const account = { address: ADDRESS, type: 'HdKeyring' };
    const breadcrumb = {
      category: 'console',
      message: `load balance ${ADDRESS}`,
      data: { arguments: ['load balance', account], logger: 'console' },
    };

    const scrubbed = options.beforeBreadcrumb(breadcrumb);

    expect(scrubbed.message).toBe('load balance 0x[redacted]');
    expect(scrubbed.data.arguments[1]).toEqual({
      address: '0x[redacted]',
      type: 'HdKeyring',
    });
    expect(account.address).toBe(ADDRESS);
  });

  it('redacts addresses and URL queries across a captured event', () => {
    const { options } = loadInitOptions();
    const extra = {
      scene: 'perps',
      account: { address: ADDRESS },
      balances: { [ADDRESS]: 1, [OTHER_ADDRESS]: 2 },
      error: new Error(`insufficient funds: address ${ADDRESS} have 0`),
      request: `GET https://api.rabby.io/v1/user?id=${ADDRESS} 500`,
    };
    const event = {
      message: `Load balance failed for ${ADDRESS}`,
      exception: {
        values: [{ type: 'Error', value: `Address ${ADDRESS} not found` }],
      },
      tags: { owner: ADDRESS },
      extra,
      breadcrumbs: [
        {
          category: 'xhr',
          data: { url: `https://api.rabby.io/v1/wallet?user_addr=${ADDRESS}` },
        },
      ],
    };

    const scrubbed = options.beforeSend(event);
    const serialized = JSON.stringify(scrubbed);

    expect(serialized).not.toContain(ADDRESS);
    expect(serialized).not.toContain(OTHER_ADDRESS);
    expect(serialized).not.toContain('user_addr');
    expect(scrubbed.message).toBe('Load balance failed for 0x[redacted]');
    expect(scrubbed.extra.request).toBe('GET https://api.rabby.io/v1/user 500');
    expect(scrubbed.exception.values[0].value).toBe(
      'Address 0x[redacted] not found',
    );
    expect(scrubbed.extra.error.message).toBe(
      'insufficient funds: address 0x[redacted] have 0',
    );
    expect(Object.keys(scrubbed.extra.balances)).toEqual([
      '0x[redacted]',
      '0x[redacted]#2',
    ]);
    expect(extra.account.address).toBe(ADDRESS);
  });

  it('strips span URL queries from transactions', () => {
    const { options } = loadInitOptions();
    const transaction = {
      type: 'transaction',
      transaction: 'Home',
      spans: [
        {
          op: 'http.client',
          description: 'GET https://api.rabby.io/v1/user/total_balance',
          data: {
            url: `https://api.rabby.io/v1/user/total_balance?id=${ADDRESS}`,
            'http.url': `https://api.rabby.io/v1/user/total_balance?id=${ADDRESS}`,
            'http.query': `?id=${ADDRESS}`,
          },
        },
      ],
    };

    const scrubbed = options.beforeSendTransaction(transaction);

    expect(scrubbed.spans[0].data).toEqual({
      url: 'https://api.rabby.io/v1/user/total_balance',
      'http.url': 'https://api.rabby.io/v1/user/total_balance',
    });
  });

  it('removes RPC credentials from breadcrumbs and every copy in a trace', () => {
    const { options } = loadInitOptions();
    const host = 'rpc-user:rpc-password@rpc.example';
    const url = `https://${host}/v3/rpc-key?auth=query-token#fragment`;
    const data = {
      method: 'POST',
      status_code: 200,
      url,
      'http.url': url,
      'url.full': url,
      'server.address': host,
      'http.target': '/v3/rpc-key',
      'url.path': '/v3/rpc-key',
      'http.query': 'auth=query-token',
      'url.fragment': 'fragment',
    };
    const breadcrumb = { category: 'xhr', data };
    const scrubbed = options.beforeBreadcrumb(breadcrumb);
    expect(scrubbed.data).toEqual({
      method: 'POST',
      status_code: 200,
      url: '[redacted]',
      'http.url': '[redacted]',
      'url.full': '[redacted]',
    });
    const transaction = options.beforeSendTransaction({
      type: 'transaction',
      spans: [{ op: 'http.client', description: `POST ${url}`, data }],
    });
    expect(transaction.spans[0].description).toBe('POST [redacted]');
    expect(transaction.spans[0].data).toEqual(scrubbed.data);
    expect(options.beforeSendTransaction(transaction)).toEqual(transaction);
    const event = options.beforeSend({
      message: 'request aborted',
      request: { url, query_string: 'auth=query-token' },
      breadcrumbs: [breadcrumb],
      extra: { details: `failed at ${url}` },
    });
    expect(event.extra.details).toBe('failed at [redacted]');
    expect(JSON.stringify(event)).not.toMatch(/rpc-|query-token|fragment/);
    expect(data.url).toBe(url);
  });

  it('only keeps paths for the fixed HTTPS API origin', () => {
    const { options } = loadInitOptions();
    for (const url of [
      'https://api.rabby.io.evil.example/key',
      'https://api.rabby.io@evil.example/key',
      'http://api.rabby.io/key',
      "https://rpc.example/a'/key",
      'wss://rpc.example/key',
      '//rpc.example/key',
      '/v3/key',
    ]) {
      expect(options.beforeBreadcrumb({ data: { url } }).data.url).toBe(
        '[redacted]',
      );
      const transaction = options.beforeSendTransaction({
        type: 'transaction',
        spans: [{ op: 'http.client', description: `POST ${url}` }],
      });
      expect(transaction.spans[0].description).toBe('POST [redacted]');
    }
    const data = { from: 'Home', to: 'Settings?tab=rpc' };
    expect(options.beforeBreadcrumb({ data }).data).toEqual({
      from: 'Home',
      to: 'Settings',
    });
  });

  it('scrubs Gas Account credentials across all three outgoing hooks', () => {
    const { options } = loadInitOptions();
    const marker = 'synthetic-session-value';
    const auth = {
      sig: marker,
      signature: marker,
      gasAccountSig: marker,
      session: { value: marker },
      sessionId: marker,
      access_token: marker,
      refreshToken: marker,
      'X-API-Key': marker,
      'X-Set-API-Key': marker,
      'X-Auth-Token': marker,
      'http.response.header.x-set-api-key': marker,
      'http.request.header.sig': marker,
      Authorization: `Bearer ${marker}`,
      'Set-Cookie': `auth=${marker}`,
    };
    const event = options.beforeSend({
      message: 'transaction failed',
      extra: { __serialized__: auth, tokenId: USDC },
      tags: { keychain_error_signature: 'invalidated' },
    });
    expect(event.extra.__serialized__.sig).toBe('[redacted]');
    expect(event.extra.tokenId).toBe(USDC);
    expect(event.tags.keychain_error_signature).toBe('invalidated');
    const breadcrumb = options.beforeBreadcrumb({ data: auth });
    const transaction = options.beforeSendTransaction({
      type: 'transaction',
      spans: [{ data: auth }],
    });
    expect(JSON.stringify([event, breadcrumb, transaction])).not.toContain(
      marker,
    );
    expect(auth.sig).toBe(marker);
  });

  it('removes credentials in API errors, nested JSON and free text', () => {
    const { options } = loadInitOptions();
    const signature = 'ab'.repeat(65);
    const json = JSON.stringify({ SiG: 'opaque-token' });
    for (const value of [
      `transaction failed: 0x${signature}`,
      `login failed: ${signature}`,
      `rejected: ${json}`,
      JSON.stringify({ error: json }),
      'response: {"access_token":"opaque-token',
      'session=opaque-token',
      'Bearer opaque-token',
      'token rejected: eyJhbGciOiJub25lIn0.eyJpZCI6MX0.dummy',
    ]) {
      const event = options.beforeSend({
        exception: { values: [{ type: 'Error', value }] },
        extra: { serialized: value },
      });
      expect(event.exception.values[0].value).toBe('[redacted]');
      expect(event.extra.serialized).toBe('[redacted]');
    }
  });

  it('never returns an uninspected subtree at the recursion limit', () => {
    const { sentryModule } = loadInitOptions();
    let extra: unknown = { sig: 'deep-secret' };
    for (let i = 0; i < 15; i++) {
      extra = { nested: extra };
    }
    const scrubbed = sentryModule.scrubSentryPayload({ extra });
    expect(JSON.stringify(scrubbed)).not.toContain('deep-secret');
  });

  it('keeps unchanged payloads intact and survives cycles', () => {
    const { sentryModule } = loadInitOptions();
    const clean = {
      message: 'Unexpected database failure while loading tokens',
      extra: { count: 1, hasSeedPhrase: true, passwordAttempts: 2 },
    };
    const cyclic: Record<string, unknown> = { address: ADDRESS };
    cyclic.self = cyclic;

    expect(sentryModule.scrubSentryPayload(clean)).toBe(clean);
    expect(
      (sentryModule.scrubSentryPayload(cyclic) as Record<string, unknown>)
        .address,
    ).toBe('0x[redacted]');
  });

  it('keeps token contract ids in structured fields but not holder addresses', () => {
    const { options } = loadInitOptions();
    const order = {
      fromTokenId: USDC,
      quote: { pay_token_id: USDC, receive_token_id: WETH },
      'to-token-id': WETH,
      TokenAddress: USDC,
      // A loose /token/ match would keep these.
      tokenOwner: ADDRESS,
      token_holder: ADDRESS,
      tokenRecipient: ADDRESS,
      contractAddress: ADDRESS,
      // Only a single, exact address is kept.
      to_token_id: `${USDC},${WETH}`,
      token_address: `0x${'0'.repeat(24)}${USDC.slice(2)}`,
      receiveTokenId: ` ${WETH}`,
      tokenId: 'eth',
    };
    const event = {
      message: `swap failed {"fromTokenId":"${USDC}","owner":"${ADDRESS}"}`,
      exception: {
        values: [{ type: 'Error', value: `tokenId ${USDC} for ${ADDRESS}` }],
      },
      tags: { token_id: USDC, owner: ADDRESS },
      extra: { order },
      breadcrumbs: [{ category: 'swap', data: { payTokenId: USDC } }],
    };

    const scrubbed = options.beforeSend(event);

    expect(scrubbed.tags).toEqual({ token_id: USDC, owner: '0x[redacted]' });
    expect(scrubbed.extra.order).toEqual({
      fromTokenId: USDC,
      quote: { pay_token_id: USDC, receive_token_id: WETH },
      'to-token-id': WETH,
      TokenAddress: USDC,
      tokenOwner: '0x[redacted]',
      token_holder: '0x[redacted]',
      tokenRecipient: '0x[redacted]',
      contractAddress: '0x[redacted]',
      to_token_id: '0x[redacted],0x[redacted]',
      token_address: '[redacted]',
      receiveTokenId: ' 0x[redacted]',
      tokenId: 'eth',
    });
    expect(scrubbed.breadcrumbs[0].data).toEqual({ payTokenId: USDC });
    // Free text can't say which hex is a token, so all of it is redacted.
    expect(scrubbed.message).toBe(
      'swap failed {"fromTokenId":"0x[redacted]","owner":"0x[redacted]"}',
    );
    expect(scrubbed.exception.values[0].value).toBe(
      'tokenId 0x[redacted] for 0x[redacted]',
    );
    expect(JSON.stringify(scrubbed)).not.toContain(ADDRESS);
    expect(order.tokenOwner).toBe(ADDRESS);
  });

  it('keeps a payload that only holds token contract ids intact', () => {
    const { sentryModule } = loadInitOptions();
    const payload = { extra: { tokenId: USDC, quote: { payTokenId: WETH } } };

    expect(sentryModule.scrubSentryPayload(payload)).toBe(payload);
  });

  it('turns off native network breadcrumbs that bypass the JS hooks', () => {
    const { options } = loadInitOptions();

    expect(options.enableNetworkBreadcrumbs).toBe(false);
  });
});

const PRIVATE_KEY =
  '4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318';
const MNEMONIC_WORDS = [
  'legal',
  'winner',
  'thank',
  'year',
  'wave',
  'sausage',
  'worth',
  'useful',
  'legal',
  'winner',
  'thank',
  'yellow',
];
const MNEMONIC = MNEMONIC_WORDS.join(' ');

describe('sentry secret scrubbing', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
    jest.dontMock('@/core/native/RNHelpers');
    jest.dontMock('react-native-haptic-feedback');
    jest.dontMock('@/constant');
    jest.dontMock('@/constant/env');
  });

  function scrub<T>(payload: T) {
    return loadSentryFilterModule().scrubSentryPayload(payload);
  }

  it('redacts 32-byte hex values such as private keys and tx hashes', () => {
    const scrubbed = scrub({
      message: `import failed for ${PRIVATE_KEY}`,
      extra: { key: `0x${PRIVATE_KEY}`, hash: TX_HASH },
    });

    expect(scrubbed).toEqual({
      message: 'import failed for [redacted]',
      extra: { key: '[redacted]', hash: '[redacted]' },
    });
  });

  it('redacts values under secret-looking keys but keeps flags', () => {
    const scrubbed = scrub({
      extra: {
        mnemonic: 'anything at all',
        privateKey: { raw: 'nested' },
        password: '123456',
        vault: 'agent-key',
        seedPhraseBackedUp: true,
        passwordAttempts: 3,
        keyringType: 'HD Key Tree',
      },
    });

    expect(scrubbed.extra).toEqual({
      mnemonic: '[redacted]',
      privateKey: '[redacted]',
      password: '[redacted]',
      vault: '[redacted]',
      seedPhraseBackedUp: true,
      passwordAttempts: 3,
      keyringType: 'HD Key Tree',
    });
  });

  it.each([
    ['space separated', `restore with ${MNEMONIC} failed`],
    ['comma joined', `words: ${String(MNEMONIC_WORDS)}`],
    ['JSON array', `words: ${JSON.stringify(MNEMONIC_WORDS)}`],
    ['capitalized', `restore with ${MNEMONIC.toUpperCase()} failed`],
  ])('redacts a BIP39 mnemonic in text (%s)', (_label, text) => {
    const scrubbed = scrub({ message: text });

    expect(scrubbed.message).toContain('[redacted]');
    MNEMONIC_WORDS.forEach(word => {
      expect(scrubbed.message.toLowerCase()).not.toMatch(
        new RegExp(`\\b${word}\\b`),
      );
    });
  });

  it('redacts a logged word array such as console breadcrumb arguments', () => {
    const breadcrumb = {
      category: 'console',
      message: String(MNEMONIC_WORDS),
      data: { arguments: [MNEMONIC_WORDS], logger: 'console' },
    };

    const scrubbed = scrub(breadcrumb);

    expect(scrubbed.message).toBe('[redacted]');
    expect(scrubbed.data.arguments).toEqual(['[redacted]']);
    expect(breadcrumb.data.arguments[0]).toBe(MNEMONIC_WORDS);
  });

  it('keeps short word runs and ordinary sentences', () => {
    const shortRun = MNEMONIC_WORDS.slice(0, 11).join(' ');
    const sentence =
      'The quick brown fox jumps over the lazy dog while the user waits for the network';
    const payload = { message: shortRun, extra: { note: sentence } };

    expect(scrub(payload)).toBe(payload);
  });

  it('never enables screenshots, view hierarchy, replay or console breadcrumbs', () => {
    const { sentry, sentryModule } = loadSentryModule({
      userBehaviorTrackingOptOut: false,
    });
    sentryModule.initSentry();
    const options = (sentry.init as jest.Mock).mock.calls[0][0];

    expect(options.attachScreenshot).not.toBe(true);
    expect(options.attachViewHierarchy).not.toBe(true);
    expect(options.sendDefaultPii).not.toBe(true);
    expect(options.replaysSessionSampleRate).toBeUndefined();
    expect(options.replaysOnErrorSampleRate).toBeUndefined();
    expect(options._experiments?.replaysSessionSampleRate).toBeUndefined();
    expect(options._experiments?.replaysOnErrorSampleRate).toBeUndefined();
    expect(options.integrations).toEqual([
      { name: 'Breadcrumbs', options: { console: false } },
    ]);
  });
});
