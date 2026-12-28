import {
  loadDeviceSettings,
  enableDeviceNotifications,
  setNotificationCategory,
  syncDeviceActiveStatus,
} from './settings';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockSave = jest.fn();
let mockEnabled = true;
const mockPrefs = { restore: null };
jest.mock('./preferences', () => ({
  notificationPreferences: {
    getState: () => mockPrefs,
    setState: (s: unknown) => Object.assign(mockPrefs, s),
  },
}));
jest.mock('@/constant', () => ({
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
});

it('keeps the master enabled with both categories off without writing', async () => {
  mockGet.mockResolvedValue({ data });
  await expect(loadDeviceSettings()).resolves.toEqual(data);
  expect(mockGet).toHaveBeenCalledWith(path, {
    params: { device_id: data.device_id },
  });
  expect(mockPost).not.toHaveBeenCalled();
});

it('reconciles a restored permission with a disabled device', async () => {
  mockGet.mockResolvedValue({ data: { ...data, is_active: false } });
  mockPost.mockResolvedValue({ data });
  await expect(loadDeviceSettings()).resolves.toEqual(data);
  expect(mockPost).toHaveBeenCalledWith(path, {
    device_id: data.device_id,
    is_active: true,
  });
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
  expect(mockPost).toHaveBeenLastCalledWith(path, {
    device_id: data.device_id,
    notification_settings: { market: false },
  });
});

it('does not save rejected changes or block a later sync after permission loss', async () => {
  mockPost.mockResolvedValueOnce({ data: { ...data, success: false } });
  await expect(enableDeviceNotifications()).rejects.toThrow();
  expect(mockSave).not.toHaveBeenCalled();
  mockEnabled = false;
  mockGet.mockResolvedValue({ data });
  mockPost.mockResolvedValueOnce({ data: { ...data, is_active: false } });
  await syncDeviceActiveStatus();
  expect(mockPost).toHaveBeenLastCalledWith(path, {
    device_id: data.device_id,
    is_active: false,
  });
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
  expect(mockPost).toHaveBeenLastCalledWith(path, {
    device_id: data.device_id,
    notification_settings: data.notification_settings,
  });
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
