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
  | 'replayed-nonce';

const usedNonces = new Set<string>();
const MAX_USED_NONCES = 2_000;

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
}: {
  session: BizMockSession | null;
  capability: string | null;
  nonce: string | null;
  now?: number;
  nonces?: Set<string>;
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

  nonces.add(nonce);
  if (nonces.size > MAX_USED_NONCES) {
    const oldest = nonces.values().next().value;
    if (oldest) {
      nonces.delete(oldest);
    }
  }
  return { ok: true };
}

async function readBizMockSession() {
  try {
    const raw = await RNFS.readFile(
      `${bizMockBaseDir()}/biz-mock/session.json`,
      'utf8',
    );
    return parseBizMockSession(raw);
  } catch {
    return null;
  }
}

export async function validateBizMockLinkCapability(
  appLink: string,
): Promise<{ ok: true } | { ok: false; reason: BizMockCapabilityFailure }> {
  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo) {
    return { ok: false, reason: 'invalid-link' };
  }

  const session = await readBizMockSession();
  return consumeBizMockCapability({
    session,
    capability: urlInfo.searchParams.get('cap'),
    nonce: urlInfo.searchParams.get('nonce'),
  });
}
