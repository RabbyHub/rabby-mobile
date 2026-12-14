import { isNonPublicProductionEnv } from '@/constant';
import { validateBizMockLinkCapability } from '@/devtools/bizMock/bizMockSession';
import { parseRegressionScenarioLink } from '@/devtools/regressionScenarios/runtime';

import { handleDebugActions } from './handlers';
import { isDebugDeeplinkProtocol, parseDebugDeeplink } from './parse';
import type { DebugDeeplinkContext } from './types';

/**
 * Non-production entry for the `_cmd` / testkit / regression debug commands.
 *
 * Debug commands are only accepted on the `rabbymock-*` scheme, which is
 * compiled into Debug/Regression builds only; the `rabbygo-*` scheme that
 * production keeps for normal wallet links can never reach them.
 *
 * Kept behind a dynamic import from `universalLink.ts` so production bundles
 * never load the handlers. Every action still passes the same locally-armed,
 * expiring, nonce-protected biz-mock session gate as `rabbymock-*`.
 *
 * Returns `true` when the link is a debug link (handled or rejected).
 */
export async function handleDebugDeeplink(
  appLink: string,
  ctx: DebugDeeplinkContext,
): Promise<boolean> {
  // Gate 1: the non-production build flag. Gate 2 is the scheme check below
  // (production never registers a `rabbymock-*` scheme). Keep both.
  if (!isNonPublicProductionEnv) {
    return false;
  }

  // Gate 2: debug commands are not accepted on the production-visible
  // `rabbygo-*` scheme.
  if (!isDebugDeeplinkProtocol(appLink)) {
    return false;
  }

  const regressionResult = parseRegressionScenarioLink(appLink);
  const action = regressionResult.matched
    ? {
        type: 'regression-scenario' as const,
        regressionScenarioCommand: regressionResult.command,
        regressionScenarioError: regressionResult.error,
      }
    : parseDebugDeeplink(appLink);
  if (!action) {
    return false;
  }

  const capability = await validateBizMockLinkCapability(appLink);
  if (!capability.ok) {
    console.warn(
      `[useUniversalLinkOnTop] non-production link rejected reason=${capability.reason}`,
    );
    return true;
  }

  handleDebugActions(action, ctx);
  return true;
}
