function loadDeviceModule({
  existingUUID,
  platform = 'android',
}: {
  existingUUID?: string | null;
  platform?: 'android' | 'ios';
} = {}) {
  jest.resetModules();

  let storedUUID = existingUUID ?? null;
  const mockGetItem = jest.fn(() => storedUUID);
  const mockSetItem = jest.fn((_key: string, value: string) => {
    storedUUID = value;
  });
  const mockUuidV4 = jest.fn(() => 'generated-uuid');
  const mockGetUniqueIdSync = jest.fn(() => 'device-unique-id');

  jest.doMock('react-native', () => ({
    Platform: {
      OS: platform,
    },
  }));
  jest.doMock('react-native-device-info', () => ({
    __esModule: true,
    default: {
      getUniqueIdSync: (...args: unknown[]) => mockGetUniqueIdSync(...args),
    },
  }));
  jest.doMock('uuid', () => ({
    v4: (...args: unknown[]) => mockUuidV4(...args),
  }));
  jest.doMock('../storage/mmkv', () => ({
    appJsonStore: {
      getItem: (...args: unknown[]) => mockGetItem(...args),
      setItem: (...args: unknown[]) => mockSetItem(...args),
    },
  }));

  const deviceModule = require('./device') as typeof import('./device');

  return {
    ...deviceModule,
    mocks: {
      mockGetItem,
      mockGetUniqueIdSync,
      mockSetItem,
      mockUuidV4,
    },
  };
}

describe('core/apis/device', () => {
  afterEach(() => {
    jest.resetModules();
  });

  it('returns an existing persisted UUID without generating a new one', () => {
    const { ensureDeviceUUID, mocks } = loadDeviceModule({
      existingUUID: 'persisted-uuid',
    });

    expect(ensureDeviceUUID()).toBe('persisted-uuid');
    expect(mocks.mockGetItem).toHaveBeenCalledWith('rabbymobile_uuid', null);
    expect(mocks.mockUuidV4).not.toHaveBeenCalled();
    expect(mocks.mockSetItem).not.toHaveBeenCalled();
  });

  it('generates and persists a UUID when no device UUID exists', () => {
    const { ensureDeviceUUID, mocks } = loadDeviceModule();

    expect(ensureDeviceUUID()).toBe('generated-uuid');
    expect(mocks.mockSetItem).toHaveBeenCalledWith(
      'rabbymobile_uuid',
      'generated-uuid',
    );
  });

  it('combines persisted app UUID, platform, and hardware unique id', () => {
    const { makeDeviceUUID } = loadDeviceModule({
      existingUUID: 'persisted-uuid',
      platform: 'ios',
    });

    expect(makeDeviceUUID()).toEqual({
      deviceUUID: 'persisted-uuid-ios-device-unique-id',
      uniqId: 'device-unique-id',
    });
  });

});
