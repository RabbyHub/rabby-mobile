import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { v4 as uuid } from 'uuid';
import type { KeyringPasswordOrigin } from '@rabby-wallet/service-keyring';
import {
  getPayloadKdfVersion,
  KDF_VERSION_ORIGINAL,
  KDF_VERSION_PBKDF2_600000,
} from '../utils/keyringKdf';
import {
  ensureKeyringMMKVGuard,
  flushAndReloadStorage,
  parseKeyringStateRecord,
  type KeyringStateStorage,
  type PersistedKeyringState,
} from './keyringStateMigration';

const CONFIRMED_BACKUP_ID = 'confirmedBackupId';
const ATTEMPT_KEY = /^(snapshot|candidate|aborted):(.*)$/;
const BACKUP_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const CIPHERTEXT_FIELDS = ['vault', 'booted'] as const;

export type KeyringKdfBackupStorage = KeyringStateStorage & {
  getAllKeys(): string[];
};

type ReadableBackupStorage = Pick<
  KeyringKdfBackupStorage,
  'getAllKeys' | 'getString' | 'contains'
>;

export type KeyringKdfBackupOrigin = KeyringPasswordOrigin | 'unknown';

type AttemptEvidence = {
  id: string;
  sourceDigest: string;
  candidateDigest: string;
};

export type KeyringKdfBackupSnapshot = AttemptEvidence & {
  version: 1;
  targetKdfVersion: typeof KDF_VERSION_PBKDF2_600000;
  createdAt: number;
  passwordOrigin: KeyringKdfBackupOrigin;
  rawState: string;
};

export type KeyringKdfBackupAttempt = {
  snapshot: KeyringKdfBackupSnapshot;
  candidate: PersistedKeyringState;
  candidateRaw: string;
  abortable: boolean;
};

type InspectedAttempt = {
  attempt?: KeyringKdfBackupAttempt;
  hasAbortMarker: boolean;
  provenAborted: boolean;
};

function isBackupId(value: unknown): value is string {
  return typeof value === 'string' && BACKUP_ID.test(value);
}

function isDigest(value: unknown): value is string {
  return typeof value === 'string' && SHA256_HEX.test(value);
}

function digest(raw: string) {
  return bytesToHex(sha256(utf8ToBytes(raw)));
}

function readJson(
  raw: string | null | undefined,
): Record<string, unknown> | undefined {
  if (!raw) return undefined;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // An invalid artifact is retained unless an abort marker proves it safe to remove.
  }
}

function getStateKdfVersions(state: PersistedKeyringState) {
  const ciphertext = CIPHERTEXT_FIELDS.flatMap(field => {
    const value = state[field];
    return typeof value === 'string' ? [value] : [];
  });
  return ciphertext.map(getPayloadKdfVersion);
}

export function is600kKeyringState(state: PersistedKeyringState) {
  try {
    const versions = getStateKdfVersions(state);
    return (
      versions.length > 0 &&
      versions.every(version => version === KDF_VERSION_PBKDF2_600000)
    );
  } catch {
    return false;
  }
}

function is5kBackupSource(state: PersistedKeyringState | undefined) {
  if (!state || state.kdfBackupId !== undefined) return false;

  try {
    return getStateKdfVersions(state).includes(KDF_VERSION_ORIGINAL);
  } catch {
    return false;
  }
}

function parseEvidence(
  evidence: Record<string, unknown> | undefined,
  id: string,
) {
  if (
    evidence?.id !== id ||
    !isDigest(evidence.sourceDigest) ||
    !isDigest(evidence.candidateDigest)
  ) {
    return undefined;
  }
  return {
    id,
    sourceDigest: evidence.sourceDigest,
    candidateDigest: evidence.candidateDigest,
  };
}

function matchesAttemptDigests(a: AttemptEvidence, b: AttemptEvidence) {
  return (
    a.sourceDigest === b.sourceDigest && a.candidateDigest === b.candidateDigest
  );
}

function readSnapshot(storage: ReadableBackupStorage, id: string) {
  const snapshot = readJson(storage.getString(`snapshot:${id}`));
  const evidence = parseEvidence(snapshot, id);
  if (
    !evidence ||
    !snapshot ||
    snapshot.version !== 1 ||
    snapshot.targetKdfVersion !== KDF_VERSION_PBKDF2_600000 ||
    typeof snapshot.createdAt !== 'number' ||
    !Number.isSafeInteger(snapshot.createdAt) ||
    snapshot.createdAt < 0 ||
    (snapshot.passwordOrigin !== 'built-in' &&
      snapshot.passwordOrigin !== 'auto-generated' &&
      snapshot.passwordOrigin !== 'user' &&
      snapshot.passwordOrigin !== 'unknown') ||
    typeof snapshot.rawState !== 'string' ||
    digest(snapshot.rawState) !== evidence.sourceDigest ||
    !is5kBackupSource(parseKeyringStateRecord(snapshot.rawState))
  ) {
    return undefined;
  }

  return {
    ...evidence,
    version: 1,
    targetKdfVersion: KDF_VERSION_PBKDF2_600000,
    createdAt: snapshot.createdAt,
    passwordOrigin: snapshot.passwordOrigin,
    rawState: snapshot.rawState,
  } satisfies KeyringKdfBackupSnapshot;
}

function getAttemptIds(storage: ReadableBackupStorage) {
  const ids = new Set<string>();
  let invalid = false;
  for (const key of storage.getAllKeys()) {
    const [, , id] = key.match(ATTEMPT_KEY) || [];
    if (id === undefined) continue;
    if (isBackupId(id)) {
      ids.add(id);
    } else {
      invalid = true;
    }
  }
  return { ids, invalid };
}

function readConfirmedId(storage: ReadableBackupStorage) {
  const id = storage.getString(CONFIRMED_BACKUP_ID);
  if (isBackupId(id)) return { id, present: true };
  return { id: undefined, present: storage.contains(CONFIRMED_BACKUP_ID) };
}

export function readKdfBackupSnapshots(storage: ReadableBackupStorage) {
  const snapshots: KeyringKdfBackupSnapshot[] = [];
  try {
    const { ids, invalid: invalidKeys } = getAttemptIds(storage);
    const { id: confirmedBackupId, present } = readConfirmedId(storage);
    let invalid = invalidKeys || (present && !confirmedBackupId);
    if (confirmedBackupId) ids.add(confirmedBackupId);

    for (const id of ids) {
      const snapshot = readSnapshot(storage, id);
      const abortKey = `aborted:${id}`;
      if (storage.contains(abortKey)) {
        const abortMarker = parseEvidence(
          readJson(storage.getString(abortKey)),
          id,
        );
        if (
          abortMarker &&
          (!snapshot || matchesAttemptDigests(abortMarker, snapshot))
        ) {
          invalid ||= id === confirmedBackupId;
          continue;
        }
        // An uncertain marker prevents committing, but a complete snapshot
        // can still be independently authenticated for read-only rescue.
        invalid = true;
      }
      if (snapshot) snapshots.push(snapshot);
      else invalid = true;
    }
    return { confirmedBackupId, snapshots, invalid };
  } catch {
    return { confirmedBackupId: undefined, snapshots: [], invalid: true };
  }
}

function inspectAttempt(
  storage: ReadableBackupStorage,
  id: string,
): InspectedAttempt {
  const snapshot = readSnapshot(storage, id);
  const candidateRaw = storage.getString(`candidate:${id}`) || undefined;
  const candidate = candidateRaw
    ? parseKeyringStateRecord(candidateRaw)
    : undefined;
  const candidateDigest = candidateRaw ? digest(candidateRaw) : undefined;
  const hasAbortMarker = storage.contains(`aborted:${id}`);
  const abortMarker = parseEvidence(
    readJson(storage.getString(`aborted:${id}`)),
    id,
  );
  const provenAborted =
    !!abortMarker &&
    (!snapshot || matchesAttemptDigests(abortMarker, snapshot));

  return {
    ...(snapshot &&
    candidate &&
    candidateRaw &&
    candidate.kdfBackupId === id &&
    candidateDigest === snapshot.candidateDigest &&
    is600kKeyringState(candidate)
      ? {
          attempt: {
            snapshot,
            candidate,
            candidateRaw,
            abortable: provenAborted,
          },
        }
      : {}),
    hasAbortMarker,
    provenAborted,
  };
}

export function inspectKdfBackupAttempts(
  storage: KeyringKdfBackupStorage,
  sourceRaw: string,
) {
  const confirmed = readConfirmedId(storage);
  const { ids, invalid } = getAttemptIds(storage);
  const abortedIds: string[] = [];
  let resumable: KeyringKdfBackupAttempt | undefined;

  if (confirmed.present || invalid) return { blocked: true, abortedIds };

  for (const id of ids) {
    const { attempt, hasAbortMarker, provenAborted } = inspectAttempt(
      storage,
      id,
    );
    if (
      attempt?.snapshot.rawState === sourceRaw &&
      (!hasAbortMarker || provenAborted) &&
      !resumable
    ) {
      resumable = attempt;
    } else if (provenAborted) {
      abortedIds.push(id);
    } else {
      return { blocked: true, abortedIds };
    }
  }
  return { blocked: false, abortedIds, resumable };
}

function makeCandidate(
  source: PersistedKeyringState,
  verified: PersistedKeyringState,
  id: string,
) {
  const candidate = { ...source, kdfBackupId: id };
  for (const field of CIPHERTEXT_FIELDS) {
    if (
      typeof source[field] === 'string' &&
      typeof verified[field] === 'string'
    ) {
      candidate[field] = verified[field];
    }
  }
  return candidate;
}

function writeAndVerify(
  storage: KeyringKdfBackupStorage,
  key: string,
  value: string,
) {
  if (storage.contains(key)) throw new Error('KDF backup key already exists.');
  ensureKeyringMMKVGuard(storage, true);
  storage.set(key, value);
  flushAndReloadStorage(storage, true);
  if (storage.getString(key) !== value) {
    throw new Error('KDF backup readback failed.');
  }
}

function deleteAndVerify(storage: KeyringKdfBackupStorage, key: string) {
  if (!storage.contains(key)) return;
  storage.delete(key);
  flushAndReloadStorage(storage, true);
  if (storage.contains(key)) throw new Error('KDF backup cleanup failed.');
}

export function prepareKdfBackupAttempt({
  storage,
  source,
  sourceRaw,
  verified,
  passwordOrigin,
}: {
  storage: KeyringKdfBackupStorage;
  source: PersistedKeyringState;
  sourceRaw: string;
  verified: PersistedKeyringState;
  passwordOrigin: KeyringKdfBackupOrigin;
}): { attempt: KeyringKdfBackupAttempt; stage: () => void } | undefined {
  if (!is5kBackupSource(source)) return undefined;

  const { blocked, resumable, abortedIds } = inspectKdfBackupAttempts(
    storage,
    sourceRaw,
  );
  if (blocked) return undefined;

  const id = resumable?.snapshot.id ?? uuid();
  const candidate = makeCandidate(source, verified, id);
  if (!is600kKeyringState(candidate)) return undefined;

  const candidateRaw = JSON.stringify(candidate);
  if (resumable && resumable.candidateRaw !== candidateRaw) return undefined;

  const snapshot: KeyringKdfBackupSnapshot = resumable?.snapshot ?? {
    id,
    version: 1,
    targetKdfVersion: KDF_VERSION_PBKDF2_600000,
    createdAt: Date.now(),
    passwordOrigin,
    sourceDigest: digest(sourceRaw),
    candidateDigest: digest(candidateRaw),
    rawState: sourceRaw,
  };

  return {
    attempt: {
      snapshot,
      candidate,
      candidateRaw,
      abortable: resumable?.abortable ?? true,
    },
    stage() {
      for (const abortedId of abortedIds) {
        deleteAndVerify(storage, `candidate:${abortedId}`);
        deleteAndVerify(storage, `snapshot:${abortedId}`);
        deleteAndVerify(storage, `aborted:${abortedId}`);
      }
      if (resumable) {
        deleteAndVerify(storage, `aborted:${id}`);
      } else {
        writeAndVerify(storage, `snapshot:${id}`, JSON.stringify(snapshot));
        writeAndVerify(storage, `candidate:${id}`, candidateRaw);
      }
      const staged = inspectAttempt(storage, id);
      if (
        staged.hasAbortMarker ||
        staged.attempt?.snapshot.rawState !== sourceRaw ||
        staged.attempt.candidateRaw !== candidateRaw
      ) {
        throw new Error('KDF backup staging verification failed.');
      }
    },
  };
}

export function recordKdfBackupAbort(
  storage: KeyringKdfBackupStorage,
  { id, sourceDigest, candidateDigest }: KeyringKdfBackupSnapshot,
) {
  if (
    !storage.contains(`snapshot:${id}`) &&
    !storage.contains(`candidate:${id}`)
  ) {
    return;
  }
  writeAndVerify(
    storage,
    `aborted:${id}`,
    JSON.stringify({ id, sourceDigest, candidateDigest }),
  );
}

export function confirmKdfBackup(
  storage: KeyringKdfBackupStorage,
  primary: PersistedKeyringState,
) {
  const id = primary.kdfBackupId;
  if (!isBackupId(id) || !is600kKeyringState(primary)) return;

  const confirmed = readConfirmedId(storage);
  if (confirmed.present && confirmed.id !== id) return;
  const snapshot = readSnapshot(storage, id);
  if (!snapshot || storage.contains(`aborted:${id}`)) return;

  if (!confirmed.present) writeAndVerify(storage, CONFIRMED_BACKUP_ID, id);
  deleteAndVerify(storage, `candidate:${id}`);
}
