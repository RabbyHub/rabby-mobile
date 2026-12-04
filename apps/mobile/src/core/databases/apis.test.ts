import { Platform } from 'react-native';

import { getSQLiteInfo } from './apis';
import { SQLite } from './exports';

// Unit coverage for diagnostic result handling, not the native SQLite bridge.
jest.mock('./exports', () => ({
  SQLite: { openDatabase: jest.fn() },
}));

const executeSql = jest.fn();
const database = {
  executeSql,
  getDb: () => ({ getDbPath: () => '/mock/library/LocalDatabase/test.db' }),
};

const rowResult = (row: Record<string, unknown>) => ({
  rows: { item: (index: number) => (index === 0 ? row : undefined) },
});

describe('SQLite diagnostics with the op-sqlite adapter', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    executeSql.mockReset();
    jest.mocked(SQLite.openDatabase).mockResolvedValue(database as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [0, 'DEFAULT'],
    [2, 'MEMORY'],
  ])('reads direct result objects with temp_store=%s', async (value, label) => {
    executeSql
      .mockResolvedValueOnce(
        rowResult({
          version: '3.46.0',
          source_id: 'test-source',
          thread_safe: 1,
          omit_deprecated: 0,
          temp_store_2: 1,
          temp_store_3: 0,
        }),
      )
      .mockResolvedValueOnce(rowResult({ temp_store: value }));

    await expect(getSQLiteInfo()).resolves.toEqual({
      version: '3.46.0',
      source_id: 'test-source',
      thread_safe: true,
      temp_store: value,
      temp_store_label: label,
      compile_options: {
        omit_deprecated: false,
        temp_store_2: true,
        temp_store_3: false,
      },
      test_db_path: '/mock/library/LocalDatabase/test.db',
      runtime_policy: null,
      android_disk_probe: null,
    });
    expect(executeSql).toHaveBeenCalledTimes(2);
    expect(executeSql).toHaveBeenLastCalledWith('PRAGMA temp_store;', []);
  });

  it('preserves query failures', async () => {
    const error = new Error('SQLite query failed');
    executeSql.mockRejectedValueOnce(error);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(getSQLiteInfo()).rejects.toBe(error);
  });
});
