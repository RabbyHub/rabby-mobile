import { Platform } from 'react-native';
import RNFS from '@rabby-wallet/react-native-fs';
import { urlUtils } from '@rabby-wallet/base-utils';

export type BizMockSession = {
  schemaVersion: 1;
  token: string;
  expiresAt: number;
};

export type BizMockCapabilityFailure =
  | 'invalid-link'
  | 'missing-session'
  | 'invalid-session'
  | 'expired-session'
  | 'missing-capability'
  | 'capability-mismatch'
  | 'missing-nonce'
  | 'replayed-nonce'
  | 'nonce-capacity-exceeded'
  | 'nonce-store-unavailable';

const usedNonces = new Set<string>();
const MAX_USED_NONCES = 4_096;

type BizMockNonceState = {
  token: string;
  expiresAt: number;
  nonces: Set<string>;
};

let nonceState: BizMockNonceState | null = null;
let nonceLoad: Promise<BizMockNonceState | null> | null = null;

function bizMockBaseDir() {
  return Platform.OS === 'android'
    ? RNFS.ExternalDirectoryPath
    : RNFS.DocumentDirectoryPath;
}

export function parseBizMockSession(
  raw: string,
  now = Date.now(),
): BizMockSession | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.schemaVersion !== 1 ||
      typeof parsed.token !== 'string' ||
      parsed.token.length < 16 ||
      typeof parsed.expiresAt !== 'number' ||
      !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt <= now
    ) {
      return null;
    }
    return parsed as BizMockSession;
  } catch {
    return null;
  }
}

export function consumeBizMockCapability({
  session,
  capability,
  nonce,
  now = Date.now(),
  nonces = usedNonces,
  maxNonces = MAX_USED_NONCES,
}: {
  session: BizMockSession | null;
  capability: string | null;
  nonce: string | null;
  now?: number;
  nonces?: Set<string>;
  maxNonces?: number;
}): { ok: true } | { ok: false; reason: BizMockCapabilityFailure } {
  if (!session) {
    return { ok: false, reason: 'missing-session' };
  }
  if (session.expiresAt <= now) {
    return { ok: false, reason: 'expired-session' };
  }
  if (!capability) {
    return { ok: false, reason: 'missing-capability' };
  }
  if (capability !== session.token) {
    return { ok: false, reason: 'capability-mismatch' };
  }
  if (!nonce) {
    return { ok: false, reason: 'missing-nonce' };
  }
  if (nonces.has(nonce)) {
    return { ok: false, reason: 'replayed-nonce' };
  }

  // Never evict replay protection: a full store fails closed instead of
  // letting an older capability be replayed.
  if (nonces.size >= maxNonces) {
    return { ok: false, reason: 'nonce-capacity-exceeded' };
  }

  nonces.add(nonce);
  return { ok: true };
}

async function readBizMockSession() {
  const base = bizMockBaseDir();
  // Device automation may push the session file directly into Documents via
  // devicectl, which flattens directories. Accept both the canonical
  // `biz-mock/session.json` and the Documents-root fallback.
  for (const path of [
    `${base}/biz-mock/session.json`,
    `${base}/session.json`,
  ]) {
    try {
      const raw = await RNFS.readFile(path, 'utf8');
      const session = parseBizMockSession(raw);
      if (session) {
        return session;
      }
    } catch {
      // Try the next candidate location.
    }
  }
  return null;
}

function nonceStorePath() {
  return `${bizMockBaseDir()}/biz-mock/consumed-nonces.json`;
}

async function loadNonceState(): Promise<BizMockNonceState | null> {
  if (nonceState) {
    return nonceState;
  }
  if (!nonceLoad) {
    nonceLoad = (async () => {
      try {
        const raw = await RNFS.readFile(nonceStorePath(), 'utf8');
        const parsed = JSON.parse(raw);
        if (
          parsed?.schemaVersion === 1 &&
          typeof parsed.token === 'string' &&
          typeof parsed.expiresAt === 'number' &&
          Array.isArray(parsed.nonces)
        ) {
          const nonces = (parsed.nonces as unknown[]).filter(
            (value: unknown): value is string => typeof value === 'string',
          );
          return {
            token: String(parsed.token),
            expiresAt: Number(parsed.expiresAt),
            nonces: new Set<string>(nonces),
          };
        }
      } catch {
        // No durable replay store yet (first run, or a fresh install).
      }
      return null;
    })().finally(() => {
      nonceLoad = null;
    });
  }

  const loaded = await nonceLoad;
  if (loaded && !nonceState) {
    nonceState = loaded;
  }
  return nonceState;
}

async function persistNonceState(state: BizMockNonceState) {
  const dir = `${bizMockBaseDir()}/biz-mock`;
  try {
    await RNFS.mkdir(dir);
  } catch {
    // Already exists.
  }
  await RNFS.writeFile(
    nonceStorePath(),
    JSON.stringify({
      schemaVersion: 1,
      token: state.token,
      expiresAt: state.expiresAt,
      nonces: Array.from(state.nonces),
    }),
    'utf8',
  );
  nonceState = state;
}

export function resetBizMockNonceStoreForTests() {
  nonceState = null;
  nonceLoad = null;
}

export async function validateBizMockLinkCapability(
  appLink: string,
): Promise<{ ok: true } | { ok: false; reason: BizMockCapabilityFailure }> {
  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo) {
    return { ok: false, reason: 'invalid-link' };
  }

  const session = await readBizMockSession();
  const stored = await loadNonceState();
  const nonces =
    stored &&
    session &&
    stored.token === session.token &&
    stored.expiresAt === session.expiresAt
      ? stored.nonces
      : new Set<string>();

  const result = consumeBizMockCapability({
    session,
    capability: urlInfo.searchParams.get('cap'),
    nonce: urlInfo.searchParams.get('nonce'),
    nonces,
  });
  if (!result.ok || !session) {
    return result;
  }

  // Replay protection must survive an app restart while the capability is
  // still valid; a failed write rejects the command instead of accepting an
  // unpersisted nonce.
  try {
    await persistNonceState({
      token: session.token,
      expiresAt: session.expiresAt,
      nonces,
    });
  } catch {
    return { ok: false, reason: 'nonce-store-unavailable' };
  }

  return result;
}
