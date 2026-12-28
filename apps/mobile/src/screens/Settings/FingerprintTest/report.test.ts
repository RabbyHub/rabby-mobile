import { SENTRY_DSN } from '@/core/sentry';
import { setUserBehaviorTrackingOptOutCache } from '@/utils/trackingOptOut';

import {
  createProbeCode,
  formatProbeReport,
  sendProbeReport,
  type ProbeReport,
} from './report';

jest.mock('@/constant', () => ({
  APP_VERSIONS: { forSentry: '0.0.0-test' },
}));
jest.mock('@/constant/env', () => ({
  SENTRY_DEBUG: false,
  getSentryEnv: () => 'test',
}));

const report: ProbeReport = {
  code: 'FP-ABC234',
  run: 1,
  plan: ['app', 'fp', 'each', 'pin'],
  info: {
    sdk: 36,
    patch: '2026-10-01',
    maker: 'Solana Mobile Inc.',
    model: 'Seeker',
    build: 'BP2A.261008.100.A3',
    appBuild: 100285,
    teeVersion: 300,
    strongboxVersion: -1,
    hasStrongbox: false,
    screenLock: true,
    strongBiometric: 0,
    passcodePrompt: true,
    minutesSinceBoot: 12,
  },
  steps: {
    app: {
      method: 'biometric',
      rejectedTouches: 0,
      lastUnlockAgeMs: 41,
      keys: {
        w5_any_tee: {
          location: 'tee',
          openBefore: false,
          attempts: 5,
          stage: 'encrypt_begin',
          // The shape describeError() in AuthProbeKeys.kt produces.
          error:
            'UserNotAuthenticatedException User not authenticated <- KeyStoreException[2] Key user not authenticated (internal Keystore code -26 message system/security/keystore2/src/operation.rs 416 Caused by 0 auth token not found)',
        },
      },
    },
    each: { method: 'biometric', keys: { each_tee: { okAtMs: 0 } } },
  },
};

const mockFetch = jest.fn();

beforeEach(() => {
  mockFetch.mockReset().mockResolvedValue({ ok: true });
  jest.spyOn(globalThis, 'fetch').mockImplementation(mockFetch);
});
afterEach(() => jest.restoreAllMocks());

function getSentEvent(call = 0) {
  const lines = mockFetch.mock.calls[call][1].body.split('\n');
  return lines.map((line: string) => JSON.parse(line));
}

it('sends the whole result as one Sentry event, unredacted', async () => {
  await expect(sendProbeReport(report)).resolves.toBe(true);

  const url = new URL(mockFetch.mock.calls[0][0]);
  const dsn = new URL(SENTRY_DSN);
  expect(url.host).toBe(dsn.host);
  expect(url.pathname).toBe(`/api${dsn.pathname}/envelope/`);
  expect(url.searchParams.get('sentry_key')).toBe(dsn.username);

  const [header, item, event] = getSentEvent();
  expect(item).toEqual({ type: 'event' });
  expect(event.event_id).toMatch(/^[0-9a-f]{32}$/);
  expect(header.event_id).toBe(event.event_id);
  expect(event.tags).toMatchObject({
    scene: 'android-fingerprint-test',
    probe_code: 'FP-ABC234',
    probe_verdict: 'other_works',
    probe_works: 'each.each_tee',
    'probe.app.w5_any_tee': 'fail',
  });
  expect(JSON.parse(event.extra.probe_info)).toEqual(report.info);
  expect(JSON.parse(event.extra.probe_step_app)).toEqual(report.steps.app);
  expect(JSON.stringify(event)).not.toContain('redacted');
});

it('sends on a fresh install, where data sharing is still off, and adds no user', async () => {
  setUserBehaviorTrackingOptOutCache(true);
  await expect(sendProbeReport(report)).resolves.toBe(true);
  const [, , event] = getSentEvent();
  expect(event).not.toHaveProperty('user');
  expect(event).not.toHaveProperty('breadcrumbs');
});

it('says so when the server refuses it or cannot be reached', async () => {
  mockFetch.mockResolvedValueOnce({ ok: false });
  await expect(sendProbeReport(report)).resolves.toBe(false);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await expect(sendProbeReport(report)).resolves.toBe(false);
  expect(JSON.parse(formatProbeReport(report))).toMatchObject({
    code: 'FP-ABC234',
    verdict: 'other_works',
  });
});

it('creates codes that are easy to read out', () => {
  expect(createProbeCode()).toMatch(/^FP-[2-9A-HJ-NP-Z]{6}$/);
});
