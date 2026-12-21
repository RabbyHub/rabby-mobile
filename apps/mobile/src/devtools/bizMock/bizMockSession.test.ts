import {
  consumeBizMockCapability,
  parseBizMockSession,
} from './bizMockSession';

const now = 1_700_000_000_000;

describe('biz-mock session capability', () => {
  it('rejects an unarmed session', () => {
    expect(
      consumeBizMockCapability({
        session: null,
        capability: 'token',
        nonce: 'nonce-1',
        now,
      }),
    ).toEqual({ ok: false, reason: 'missing-session' });
  });

  it('rejects expired session files', () => {
    expect(
      parseBizMockSession(
        JSON.stringify({
          schemaVersion: 1,
          token: 'a'.repeat(32),
          expiresAt: now - 1,
        }),
        now,
      ),
    ).toBeNull();
  });

  it('requires the exact capability and a nonce', () => {
    const session = {
      schemaVersion: 1 as const,
      token: 'a'.repeat(32),
      expiresAt: now + 60_000,
    };
    expect(
      consumeBizMockCapability({
        session,
        capability: 'wrong',
        nonce: 'nonce-1',
        now,
      }),
    ).toEqual({ ok: false, reason: 'capability-mismatch' });
    expect(
      consumeBizMockCapability({
        session,
        capability: session.token,
        nonce: null,
        now,
      }),
    ).toEqual({ ok: false, reason: 'missing-nonce' });
  });

  it('rejects a replayed nonce', () => {
    const session = {
      schemaVersion: 1 as const,
      token: 'a'.repeat(32),
      expiresAt: now + 60_000,
    };
    const nonces = new Set<string>();
    expect(
      consumeBizMockCapability({
        session,
        capability: session.token,
        nonce: 'nonce-1',
        now,
        nonces,
      }),
    ).toEqual({ ok: true });
    expect(
      consumeBizMockCapability({
        session,
        capability: session.token,
        nonce: 'nonce-1',
        now,
        nonces,
      }),
    ).toEqual({ ok: false, reason: 'replayed-nonce' });
  });
});

describe('biz-mock nonce store limits', () => {
  it('fails closed instead of evicting an older nonce', () => {
    const session = {
      schemaVersion: 1 as const,
      token: 'a'.repeat(32),
      expiresAt: now + 60_000,
    };
    const nonces = new Set(['nonce-1', 'nonce-2']);

    expect(
      consumeBizMockCapability({
        session,
        capability: session.token,
        nonce: 'nonce-3',
        now,
        nonces,
        maxNonces: 2,
      }),
    ).toEqual({ ok: false, reason: 'nonce-capacity-exceeded' });
    // The existing replay protection is kept, not evicted.
    expect(Array.from(nonces)).toEqual(['nonce-1', 'nonce-2']);
  });
});
