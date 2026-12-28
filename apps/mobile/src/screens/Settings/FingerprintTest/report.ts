import { APP_VERSIONS } from '@/constant';
import { getSentryEnv } from '@/constant/env';
import { scrubSentryPayload, SENTRY_DSN } from '@/core/sentry';

import { summarizeProbe } from './outcome';
import type { ProbeInfo, ProbeStepId, ProbeSteps } from './types';

const EVENT_NAME = 'android-fingerprint-test';
const SEND_TIMEOUT_MS = 15_000;
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomString(alphabet: string, length: number) {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return text;
}

/** Links a support ticket to its report. It identifies nothing on its own. */
export function createProbeCode() {
  return `FP-${randomString(CODE_ALPHABET, 6)}`;
}

export type ProbeReport = {
  code: string;
  run: number;
  info: ProbeInfo;
  plan: ProbeStepId[];
  steps: ProbeSteps;
};

/** The same content that is sent, for users whose report cannot be delivered. */
export function formatProbeReport(report: ProbeReport) {
  const { verdict, works } = summarizeProbe(report.plan, report.steps);
  return JSON.stringify({
    code: report.code,
    run: report.run,
    verdict,
    works,
    info: report.info,
    steps: report.steps,
  });
}

function createEvent(report: ProbeReport) {
  const { verdict, outcomes, works } = summarizeProbe(
    report.plan,
    report.steps,
  );
  return scrubSentryPayload({
    event_id: randomString('0123456789abcdef', 32),
    timestamp: Date.now() / 1000,
    platform: 'other',
    level: 'info',
    release: APP_VERSIONS.forSentry,
    environment: getSentryEnv(),
    message: `${EVENT_NAME} ${report.code} #${report.run}`,
    fingerprint: [EVENT_NAME, verdict],
    tags: {
      scene: EVENT_NAME,
      probe_code: report.code,
      probe_run: String(report.run),
      probe_verdict: verdict,
      probe_works: works.join(',') || 'none',
      ...Object.fromEntries(
        Object.entries(outcomes).map(([key, value]) => [`probe.${key}`, value]),
      ),
    },
    extra: {
      probe_info: JSON.stringify(report.info),
      // One entry per step keeps each one short and readable in Sentry.
      ...Object.fromEntries(
        Object.entries(report.steps).map(([step, value]) => [
          `probe_step_${step}`,
          JSON.stringify(value),
        ]),
      ),
    },
  });
}

/**
 * Posts this one report without the Sentry SDK. A fresh install has data sharing
 * off, which keeps the SDK closed, and turning it on would also send everything
 * else. The user starts the test after reading what is sent, and nothing beyond
 * that is attached: no user id, no breadcrumbs.
 *
 * Resolves to false unless the server accepted it, so the page can say so.
 */
export async function sendProbeReport(report: ProbeReport): Promise<boolean> {
  const [, publicKey, host, projectId] =
    /^https:\/\/(\w+)@([^/]+)\/(\d+)$/.exec(SENTRY_DSN) ?? [];
  const event = createEvent(report);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://${host}/api/${projectId}/envelope/?sentry_version=7&sentry_key=${publicKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-sentry-envelope' },
        body: [{ event_id: event.event_id }, { type: 'event' }, event]
          .map(line => JSON.stringify(line))
          .join('\n'),
        signal: abort.signal,
      },
    );
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
