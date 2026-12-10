import RNFS from '@rabby-wallet/react-native-fs';

import { isNonPublicProductionEnv } from '@/constant';
import { getRabbyAppDbName, getRabbyAppDbPath } from '@/databases/constant';
import { APP_DOCUMENT_LIKE_PATH, MMKV_ROOT_PATH } from '@/core/utils/appFS';
import { shareLocalFile } from '@/utils/shareLocalFile';
import { ALL_KNOWN_MMKV_INSTANCES, keyringMMKV } from './mmkvInstances';
import { MMKV_FILE_NAMES } from './mmkvConstants';

const ARCHIVE_ROOT_DIR_NAME = 'rabby-local-storage-export';
const ARCHIVE_MIME_TYPE = 'application/zip';
const KEYRING_STARTUP_DIAGNOSTICS_PATH = `${APP_DOCUMENT_LIKE_PATH}/keyring-startup-diagnostics`;

type ArchiveEntry = {
  sourcePath: string;
  archivePath: string;
};

type RawMMKVDumpEntry =
  | { type: 'string'; value: string }
  | { type: 'number'; value: number }
  | { type: 'boolean'; value: boolean }
  | { type: 'buffer'; value: number[] }
  | { type: 'unreadable'; errors: string[] };

type RawMMKVDump = {
  schemaVersion: 1;
  generatedAt: string;
  storageId: string;
  encoding: 'native-mmkv-raw-values';
  keyCount: number;
  entries: Record<string, RawMMKVDumpEntry>;
  error?: string;
};

function isSafeArchiveFileName(fileName: string) {
  const backupName = MMKV_FILE_NAMES.KEYRING_KDF_BACKUP;
  return (
    fileName !== backupName &&
    !fileName.startsWith(`${backupName}.`) &&
    /^[a-zA-Z0-9._-]+$/.test(fileName)
  );
}

function getArchiveTempDir() {
  return `${
    RNFS.TemporaryDirectoryPath || RNFS.CachesDirectoryPath
  }/${ARCHIVE_ROOT_DIR_NAME}`;
}

async function collectMMKVArchiveEntries(): Promise<ArchiveEntry[]> {
  if (!(await RNFS.exists(MMKV_ROOT_PATH))) {
    return [];
  }

  const files = await RNFS.readDir(MMKV_ROOT_PATH);

  return files.flatMap(file => {
    if (!file.isFile() || !isSafeArchiveFileName(file.name)) {
      return [];
    }

    return [
      {
        sourcePath: file.path,
        archivePath: `mmkv/${file.name}`,
      },
    ];
  });
}

async function collectSQLiteArchiveEntries(): Promise<ArchiveEntry[]> {
  const dbPath = getRabbyAppDbPath();
  const dbName = getRabbyAppDbName();
  const candidates = [
    { path: dbPath, archiveName: dbName },
    { path: `${dbPath}-shm`, archiveName: `${dbName}-shm` },
    { path: `${dbPath}-wal`, archiveName: `${dbName}-wal` },
  ];

  const existing = await Promise.all(
    candidates.map(async candidate => ({
      ...candidate,
      exists: await RNFS.exists(candidate.path),
    })),
  );

  return existing.flatMap(candidate =>
    candidate.exists
      ? [
          {
            sourcePath: candidate.path,
            archivePath: `sqlite/${candidate.archiveName}`,
          },
        ]
      : [],
  );
}

async function collectArchiveEntriesRecursively({
  sourceDir,
  archiveDir,
}: {
  sourceDir: string;
  archiveDir: string;
}): Promise<ArchiveEntry[]> {
  if (!(await RNFS.exists(sourceDir))) {
    return [];
  }

  const files = await RNFS.readDir(sourceDir);
  const entries: ArchiveEntry[] = [];

  for (const file of files) {
    if (!isSafeArchiveFileName(file.name)) {
      continue;
    }

    const archivePath = `${archiveDir}/${file.name}`;
    if (file.isFile()) {
      entries.push({ sourcePath: file.path, archivePath });
    } else if (file.isDirectory()) {
      entries.push(
        ...(await collectArchiveEntriesRecursively({
          sourceDir: file.path,
          archiveDir: archivePath,
        })),
      );
    }
  }

  return entries;
}

async function collectKeyringStartupDiagnosticArchiveEntries() {
  return collectArchiveEntriesRecursively({
    sourceDir: KEYRING_STARTUP_DIAGNOSTICS_PATH,
    archiveDir: 'keyring-startup-diagnostics',
  });
}

function isNativeZipArchiveAvailable() {
  try {
    return RNFS.isNativeZipArchiveAvailable();
  } catch {
    return false;
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function cleanupExistingPaths(paths: string[]) {
  await Promise.allSettled(
    paths.map(async path => {
      if (await RNFS.exists(path)) {
        await RNFS.unlink(path);
      }
    }),
  );
}

function readRawMMKVEntry(
  storage: typeof keyringMMKV,
  key: string,
): RawMMKVDumpEntry {
  const errors: string[] = [];

  try {
    const value = storage.getString(key);
    if (value !== undefined) {
      return { type: 'string', value };
    }
  } catch (error) {
    errors.push(`string: ${getErrorMessage(error)}`);
  }

  try {
    const value = storage.getNumber(key);
    if (value !== undefined) {
      return { type: 'number', value };
    }
  } catch (error) {
    errors.push(`number: ${getErrorMessage(error)}`);
  }

  try {
    const value = storage.getBoolean(key);
    if (value !== undefined) {
      return { type: 'boolean', value };
    }
  } catch (error) {
    errors.push(`boolean: ${getErrorMessage(error)}`);
  }

  try {
    const value = storage.getBuffer(key);
    if (value !== undefined) {
      return { type: 'buffer', value: Array.from(new Uint8Array(value)) };
    }
  } catch (error) {
    errors.push(`buffer: ${getErrorMessage(error)}`);
  }

  return { type: 'unreadable', errors };
}

function createRawMMKVDump(
  storageId: string,
  storage: typeof keyringMMKV,
): RawMMKVDump {
  try {
    const keys = storage.getAllKeys().slice().sort();

    return {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      storageId,
      encoding: 'native-mmkv-raw-values',
      keyCount: keys.length,
      entries: Object.fromEntries(
        keys.map(key => [key, readRawMMKVEntry(storage, key)]),
      ),
    };
  } catch (error) {
    return {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      storageId,
      encoding: 'native-mmkv-raw-values',
      keyCount: 0,
      entries: {},
      error: getErrorMessage(error),
    };
  }
}

async function writeRawMMKVDumps({
  archiveDir,
  timestamp,
}: {
  archiveDir: string;
  timestamp: number;
}) {
  const entries: ArchiveEntry[] = [];
  const cleanupPaths: string[] = [];
  let totalKeyCount = 0;

  try {
    for (const [storageId, storage] of Object.entries(
      ALL_KNOWN_MMKV_INSTANCES,
    ).sort(([firstId], [secondId]) => firstId.localeCompare(secondId))) {
      const name = `rabby-mmkv-${storageId}-${timestamp}.json`;
      const path = `${archiveDir}/${name}`;
      const dump = createRawMMKVDump(storageId, storage);

      // A rejected write may still leave a partial file on disk.
      cleanupPaths.push(path);
      await RNFS.writeFile(path, JSON.stringify(dump, null, 2), 'utf8');

      entries.push({
        sourcePath: path,
        archivePath: `mmkv-json/${storageId}.json`,
      });
      totalKeyCount += dump.keyCount;
    }
  } catch (error) {
    await cleanupExistingPaths(cleanupPaths);
    throw error;
  }

  return {
    entries,
    cleanupPaths,
    storageCount: entries.length,
    totalKeyCount,
  };
}

export type LocalStorageArchiveShareResult = {
  dismissed: boolean;
  fileCount: number;
  mmkvDumpCount: number;
  mmkvDumpKeyCount: number;
  keyringStartupDiagnosticFileCount: number;
};

/**
 * Non-production, user-confirmed export of the raw MMKV and SQLite files.
 * The archive includes SQLite WAL companions and MMKV diagnostics. Historical
 * KDF backup files and their raw records are never included.
 */
export async function shareCurrentLocalStorageArchive(): Promise<LocalStorageArchiveShareResult> {
  if (!isNonPublicProductionEnv) {
    throw new Error(
      'Local storage export is unavailable in production builds.',
    );
  }

  if (!isNativeZipArchiveAvailable()) {
    throw new Error('Native ZIP export is unavailable in this build.');
  }

  const [mmkvEntries, sqliteEntries, keyringStartupDiagnosticEntries] =
    await Promise.all([
      collectMMKVArchiveEntries(),
      collectSQLiteArchiveEntries(),
      collectKeyringStartupDiagnosticArchiveEntries(),
    ]);
  const entries = [
    ...mmkvEntries,
    ...sqliteEntries,
    ...keyringStartupDiagnosticEntries,
  ];

  if (entries.length === 0) {
    throw new Error('No local MMKV or SQLite files are available to export.');
  }

  const archiveDir = getArchiveTempDir();
  const timestamp = Date.now();
  const fileName = `rabby-local-storage-${timestamp}.zip`;
  const archivePath = `${archiveDir}/${fileName}`;
  let rawMMKVDumpPaths: string[] = [];

  await RNFS.mkdir(archiveDir, {
    NSURLIsExcludedFromBackupKey: true,
  });

  try {
    const rawMMKVDumps = await writeRawMMKVDumps({ archiveDir, timestamp });
    rawMMKVDumpPaths = rawMMKVDumps.cleanupPaths;
    const archiveEntries = [...entries, ...rawMMKVDumps.entries];
    await RNFS.createZipArchive(archivePath, archiveEntries);

    const archiveResult = await shareLocalFile({
      path: archivePath,
      name: fileName,
      mimeType: ARCHIVE_MIME_TYPE,
      title: 'Share local storage archive',
      subject: fileName,
      message: 'Rabby local MMKV and SQLite diagnostic archive',
      cleanupPaths: [archivePath, ...rawMMKVDumpPaths],
    });

    return {
      ...archiveResult,
      fileCount: archiveEntries.length,
      mmkvDumpCount: rawMMKVDumps.storageCount,
      mmkvDumpKeyCount: rawMMKVDumps.totalKeyCount,
      keyringStartupDiagnosticFileCount: keyringStartupDiagnosticEntries.length,
    };
  } catch (error) {
    await cleanupExistingPaths([archivePath, ...rawMMKVDumpPaths]);

    throw error;
  }
}
