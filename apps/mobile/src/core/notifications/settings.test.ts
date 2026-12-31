import {
  loadDeviceSettings,
  enableDeviceNotifications,
  setNotificationCategory,
  syncDeviceActiveStatus,
  switchNotificationHost,
} from './settings';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockSave = jest.fn();
let mockEnabled = true;
let mockHost = 'https://api.rabby.io';
const mockPrefs = {
  restore: null,
  alternateRestore: null,
  productionSettings: null,
  alphaSettings: null,
};
jest.mock('./preferences', () => ({
  notificationPreferences: {
    getState: () => mockPrefs,
    setState: (s: unknown) => Object.assign(mockPrefs, s),
  },
}));
jest.mock('@/constant', () => ({
  INITIAL_OPENAPI_URL: 'https://api.rabby.io',
  APP_FEATURE_SWITCH: { transactionNotification: true },
  APP_VERSIONS: { fromJs: 'test' },
}));
jest.mock('../serviceApi/preference', () => ({
  setPreferenceByKey: (...args: unknown[]) => mockSave(...args),
}));
jest.mock('./switch', () => ({
  checkIfEnabledNotificationWithPermission: async () => ({
    enabled: mockEnabled,
    appEnabled: true,
    hasPermission: mockEnabled,
  }),
}));
jest.mock('../apis/device', () => ({
  makeDeviceUUID: () => ({ deviceUUID: 'test-device' }),
}));
jest.mock('../request', () => ({}));
jest.mock('../storage/openapiStore', () => ({}));
jest.mock('@/utils/openapiRequestDiagnostics', () => ({
  instrumentOpenApiRequestDiagnostics: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-api', () => ({
  OpenApiService: class {
    initSync() {}
    getHost() {
      return mockHost;
    }
    setHostSync(host: string) {
      mockHost = host;
    }
    request = {
      get: (...args: unknown[]) => mockGet(...args),
      post: (...args: unknown[]) => mockPost(...args),
    };
  },
}));

const data = {
  success: true,
  device_id: 'test-device',
  is_active: true,
  notification_settings: { perps: false, market: false },
};
const path = '/v1/notification/device/active';

beforeEach(() => {
  jest.resetAllMocks();
  mockEnabled = true;
  mockPrefs.restore = null;
  mockPrefs.alternateRestore = null;
  mockPrefs.productionSettings = null;
  mockPrefs.alphaSettings = null;
  mockHost = 'https://api.rabby.io';
});

it('keeps the master enabled with both categories off without writing', async () => {
  mockGet.mockResolvedValue({ data });
  await expect(loadDeviceSettings()).resolves.toEqual(data);
  expect(mockGet).toHaveBeenCalledWith(path, {
    params: { device_id: data.device_id },
    timeout: 10000,
  });
  expect(mockPost).not.toHaveBeenCalled();
});

it('reconciles a restored permission with a disabled device', async () => {
  mockGet.mockResolvedValue({ data: { ...data, is_active: false } });
  mockPost.mockResolvedValue({ data });
  await expect(loadDeviceSettings()).resolves.toEqual(data);
  expect(mockPost).toHaveBeenCalledWith(
    path,
    {
      device_id: data.device_id,
      is_active: true,
    },
    { timeout: 10000 },
  );
});

it('waits for activation before sending only the edited category', async () => {
  let complete!: () => void;
  mockPost
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          complete = () => resolve({ data });
        }),
    )
    .mockResolvedValue({ data });
  const activation = enableDeviceNotifications();
  const category = setNotificationCategory('market', false);
  await Promise.resolve();
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockSave).not.toHaveBeenCalled();
  complete();
  await Promise.all([activation, category]);
  expect(mockSave).toHaveBeenCalledWith('enabledTransactionNofification', true);
  expect(mockPost).toHaveBeenLastCalledWith(
    path,
    {
      device_id: data.device_id,
      notification_settings: { market: false },
    },
    { timeout: 10000 },
  );
});

it('does not save rejected changes or block a later sync after permission loss', async () => {
  mockPost.mockResolvedValueOnce({ data: { ...data, success: false } });
  await expect(enableDeviceNotifications()).rejects.toThrow();
  expect(mockSave).not.toHaveBeenCalled();
  mockEnabled = false;
  mockGet.mockResolvedValue({ data });
  mockPost.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  await syncDeviceActiveStatus();
  expect(mockPost).toHaveBeenLastCalledWith(
    path,
    {
      device_id: data.device_id,
      is_active: false,
    },
    { timeout: 10000 },
  );
});

it('rejects a stale category response', async () => {
  mockPost.mockResolvedValue({ data });
  await expect(setNotificationCategory('perps', true)).rejects.toThrow();
});

it('retains both choices across permission loss and a failed restore', async () => {
  mockEnabled = false;
  mockGet.mockResolvedValue({ data });
  mockPost.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  await syncDeviceActiveStatus();
  expect(mockPrefs.restore).toEqual(data.notification_settings);

  mockEnabled = true;
  mockGet.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  mockPost
    .mockResolvedValueOnce({ data })
    .mockRejectedValueOnce(new Error('offline'));
  await expect(loadDeviceSettings()).rejects.toThrow('offline');
  expect(mockPrefs.restore).toEqual(data.notification_settings);

  mockPost.mockResolvedValueOnce({ data });
  await loadDeviceSettings();
  expect(mockPost).toHaveBeenLastCalledWith(
    path,
    {
      device_id: data.device_id,
      notification_settings: data.notification_settings,
    },
    { timeout: 10000 },
  );
  expect(mockPrefs.restore).toBeNull();
});

it('saves both categories independently and reloads each combination', async () => {
  const device = {
    ...data,
    notification_settings: { market: true, perps: true },
  };
  mockGet.mockImplementation(async () => ({ data: device }));
  mockPost.mockImplementation(async (_path, body) => {
    expect(body).not.toHaveProperty('is_active');
    expect(Object.keys(body.notification_settings)).toHaveLength(1);
    Object.assign(device.notification_settings, body.notification_settings);
    return { data: device };
  });
  for (const [category, enabled, market, perps] of [
    ['market', false, false, true],
    ['perps', false, false, false],
    ['market', true, true, false],
    ['perps', true, true, true],
  ] as const) {
    await setNotificationCategory(category, enabled);
    await expect(loadDeviceSettings()).resolves.toMatchObject({
      is_active: true,
      notification_settings: { market, perps },
    });
  }
  expect(mockSave).not.toHaveBeenCalled();
});

it('merges an edit with a failed restore and preserves both choices on reload', async () => {
  mockEnabled = false;
  mockGet.mockResolvedValueOnce({ data });
  mockPost.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  await syncDeviceActiveStatus();

  mockEnabled = true;
  const device = {
    ...data,
    notification_settings: { market: true, perps: true },
  };
  mockGet
    .mockResolvedValueOnce({ data: { ...data, is_active: false } })
    .mockResolvedValue({ data: device });
  mockPost
    .mockResolvedValueOnce({ data: device })
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(async (_path, body) => {
      Object.assign(device.notification_settings, body.notification_settings);
      return { data: device };
    });
  await expect(loadDeviceSettings()).rejects.toThrow('offline');

  await setNotificationCategory('market', true);
  expect(mockPrefs.restore).toBeNull();
  await expect(loadDeviceSettings()).resolves.toMatchObject({
    notification_settings: { market: true, perps: false },
  });
});

it('keeps pending preferences on their own backend across host changes', async () => {
  mockEnabled = false;
  mockGet.mockResolvedValue({ data });
  mockPost.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  await syncDeviceActiveStatus();
  expect(mockPrefs.restore).toEqual(data.notification_settings);

  mockEnabled = true;
  expect(await switchNotificationHost('https://alpha.rabby.io/')).toBe(true);
  expect(mockHost).toBe('https://alpha.rabby.io');
  await loadDeviceSettings();
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPrefs.restore).toEqual(data.notification_settings);

  expect(await switchNotificationHost('https://api.rabby.io')).toBe(true);
  mockPost.mockResolvedValueOnce({ data });
  await loadDeviceSettings();
  expect(mockPost).toHaveBeenCalledTimes(2);
  expect(mockPrefs.restore).toBeNull();
});

it.each([
  'https://api.rabby.io',
  'https://alpha.rabby.io.example.com',
  'https://alpha.rabby.io@evil.example',
  'http://alpha.rabby.io',
  'https://custom.example',
])('never sends notifications to an arbitrary main host %s', async host => {
  expect(await switchNotificationHost(host)).toBe(false);
  expect(mockHost).toBe('https://api.rabby.io');
});

it('caches only validated reads and writes, separately for each host', async () => {
  mockGet.mockResolvedValueOnce({ data });
  await loadDeviceSettings();
  expect(mockPrefs.productionSettings).toEqual(data.notification_settings);
  const changed = { market: true, perps: false };
  mockPost.mockResolvedValueOnce({
    data: { ...data, notification_settings: changed },
  });
  await setNotificationCategory('market', true);
  expect(mockPrefs.productionSettings).toEqual(changed);
  mockPost.mockResolvedValueOnce({
    data: { ...data, notification_settings: { market: false } },
  });
  await expect(setNotificationCategory('market', false)).rejects.toThrow();
  expect(mockPrefs.productionSettings).toEqual(changed);
  await switchNotificationHost('https://alpha.rabby.io');
  mockGet.mockResolvedValueOnce({ data });
  await loadDeviceSettings();
  expect(mockPrefs.alphaSettings).toEqual(data.notification_settings);
  expect(mockPrefs.productionSettings).toEqual(changed);
});
