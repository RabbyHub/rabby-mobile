import {
  getAppLockStateSnapshot,
  storeApiLock,
  type AppLockState,
} from '@/hooks/appLockState';
import {
  getHomeEntryReady,
  resetHomeStartupMilestonesForTests,
  runAfterHomeEntryReady,
} from '@/core/utils/homeStartupMilestones';
import { resetAppEntryPostStartupReady } from '@/core/utils/appEntryPostStartupReady';
import {
  getAppBootstrapStateSnapshot,
  setAppCouldRender,
} from './appBootstrapState';
import {
  markBootstrapAccountsAdded,
  runAppStateBootstrap,
} from './appStateBootstrap';
import {
  resolveWalletEntryDestination,
  type WalletEntryDestination,
} from '@/core/utils/walletEntryState';

type BootstrapScenarioName =
  | 'manual-unlock'
  | 'valid-session'
  | 'no-account'
  | 'no-account-cold-start'
  | 'persisted-empty-wallet'
  | 'auto-unlock-failure'
  | 'security-chain-failure';

type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
};

type BootstrapScenario = {
  initialState: Pick<
    AppLockState,
    | 'appUnlocked'
    | 'isUnlockSessionValid'
    | 'hasVisibleAccounts'
    | 'hasStoredKeyrings'
    | 'accountState'
  >;
  autoUnlockState?: Pick<AppLockState, 'appUnlocked' | 'isUnlockSessionValid'>;
  shouldWaitAutoUnlock: boolean;
  autoUnlockRejects?: boolean;
  securityChainRejects?: boolean;
  expectedHomeEntryReady: boolean;
  expectedEntryDestination: WalletEntryDestination;
  addAccountAfterBootstrap?: boolean;
};

const scenarios: Record<BootstrapScenarioName, BootstrapScenario> = {
  'manual-unlock': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: false,
      hasVisibleAccounts: true,
      hasStoredKeyrings: true,
      accountState: 'available',
    },
    autoUnlockState: {
      appUnlocked: true,
      isUnlockSessionValid: true,
    },
    shouldWaitAutoUnlock: true,
    expectedHomeEntryReady: true,
    expectedEntryDestination: 'Home',
  },
  'valid-session': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: true,
      hasVisibleAccounts: true,
      hasStoredKeyrings: true,
      accountState: 'available',
    },
    shouldWaitAutoUnlock: false,
    expectedHomeEntryReady: true,
    expectedEntryDestination: 'Home',
  },
  'no-account': {
    initialState: {
      appUnlocked: true,
      isUnlockSessionValid: false,
      hasVisibleAccounts: false,
      hasStoredKeyrings: false,
      accountState: 'empty',
    },
    shouldWaitAutoUnlock: false,
    expectedHomeEntryReady: false,
    expectedEntryDestination: 'GetStarted',
    addAccountAfterBootstrap: true,
  },
  'no-account-cold-start': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: false,
      hasVisibleAccounts: false,
      hasStoredKeyrings: false,
      accountState: 'empty',
    },
    shouldWaitAutoUnlock: false,
    expectedHomeEntryReady: false,
    expectedEntryDestination: 'GetStarted',
  },
  'persisted-empty-wallet': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: true,
      hasVisibleAccounts: false,
      hasStoredKeyrings: true,
      accountState: 'empty',
    },
    shouldWaitAutoUnlock: false,
    expectedHomeEntryReady: false,
    expectedEntryDestination: 'GetStarted',
  },
  'auto-unlock-failure': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: false,
      hasVisibleAccounts: true,
      hasStoredKeyrings: true,
      accountState: 'available',
    },
    shouldWaitAutoUnlock: true,
    autoUnlockRejects: true,
    expectedHomeEntryReady: false,
    expectedEntryDestination: 'Unlock',
  },
  'security-chain-failure': {
    initialState: {
      appUnlocked: false,
      isUnlockSessionValid: true,
      hasVisibleAccounts: true,
      hasStoredKeyrings: true,
      accountState: 'available',
    },
    shouldWaitAutoUnlock: false,
    securityChainRejects: true,
    expectedHomeEntryReady: true,
    expectedEntryDestination: 'Home',
  },
};

function createDeferred(): Deferred {
  let resolve!: () => void;
  const promise = new Promise<void>(release => {
    resolve = release;
  });
  return { promise, resolve };
}

async function flushMicrotasks(rounds = 6) {
  for (let index = 0; index < rounds; index += 1) {
    await Promise.resolve();
  }
}

function getCurrentEntryDestination() {
  const lockState = getAppLockStateSnapshot();
  return resolveWalletEntryDestination({
    accountState: lockState.accountState,
    isAppUnlocked: lockState.appUnlocked,
    isUnlockSessionValid: lockState.isUnlockSessionValid,
  });
}

describe.each(
  Object.entries(scenarios) as [BootstrapScenarioName, BootstrapScenario][],
)('app-state cold start integration: %s', (_scenarioName, scenario) => {
  beforeEach(() => {
    setAppCouldRender(false);
    resetHomeStartupMilestonesForTests();
    resetAppEntryPostStartupReady();
    storeApiLock.setAppLock({
      appUnlocked: false,
      isUnlockSessionValid: false,
      hasVisibleAccounts: false,
      hasStoredKeyrings: false,
      accountState: 'checking',
      pwdStatus: -1,
    });
  });

  it('publishes Home only after lock and security state have converged', async () => {
    const lockStateGate = createDeferred();
    const securityChainGate = createDeferred();
    const events: string[] = [];
    let homeReadyCallbacks = 0;
    const cancelHomeReadySubscription = runAfterHomeEntryReady(() => {
      homeReadyCallbacks += 1;
    });

    expect(getAppBootstrapStateSnapshot()).toEqual({ couldRender: false });
    expect(getHomeEntryReady()).toBe(false);
    expect(getCurrentEntryDestination()).toBeNull();

    const bootstrapPromise = runAppStateBootstrap({
      loadInitialLockState: async () => {
        events.push('lock-state:started');
        await lockStateGate.promise;
        storeApiLock.setAppLock(previous => ({
          ...previous,
          ...scenario.initialState,
        }));
        events.push('lock-state:loaded');
        return getAppLockStateSnapshot();
      },
      loadSecurityChain: async () => {
        events.push('security-chain:started');
        await securityChainGate.promise;
        if (scenario.securityChainRejects) {
          events.push('security-chain:failed');
          throw new Error('integration security-chain failure');
        }
        events.push('security-chain:loaded');
      },
      tryAutoUnlock: async () => {
        events.push('auto-unlock:started');
        if (scenario.autoUnlockRejects) {
          events.push('auto-unlock:failed');
          throw new Error('integration auto-unlock failure');
        }
        if (scenario.autoUnlockState) {
          storeApiLock.setAppLock(previous => ({
            ...previous,
            ...scenario.autoUnlockState,
          }));
        }
        events.push('auto-unlock:finished');
      },
    });

    await flushMicrotasks();
    expect(events).toEqual(['lock-state:started', 'security-chain:started']);
    expect(getAppBootstrapStateSnapshot().couldRender).toBe(false);
    expect(getHomeEntryReady()).toBe(false);

    lockStateGate.resolve();
    await flushMicrotasks();
    expect(events).toContain('lock-state:loaded');
    expect(getAppBootstrapStateSnapshot().couldRender).toBe(false);

    securityChainGate.resolve();
    const result = await bootstrapPromise;

    expect(result).toEqual({
      initialLockStatus: 'fulfilled',
      securityChainStatus: scenario.securityChainRejects
        ? 'rejected'
        : 'fulfilled',
      unlockStatus: scenario.shouldWaitAutoUnlock
        ? scenario.autoUnlockRejects
          ? 'rejected'
          : 'fulfilled'
        : 'deferred',
      shouldWaitAutoUnlock: scenario.shouldWaitAutoUnlock,
      homeEntryReady: scenario.expectedHomeEntryReady,
    });
    expect(events.includes('auto-unlock:started')).toBe(
      scenario.shouldWaitAutoUnlock,
    );
    expect(getAppLockStateSnapshot()).toEqual(
      expect.objectContaining({
        ...scenario.initialState,
        ...(scenario.autoUnlockRejects ? {} : scenario.autoUnlockState),
      }),
    );
    expect(getHomeEntryReady()).toBe(scenario.expectedHomeEntryReady);
    expect(getCurrentEntryDestination()).toBe(
      scenario.expectedEntryDestination,
    );
    expect(homeReadyCallbacks).toBe(scenario.expectedHomeEntryReady ? 1 : 0);
    expect(getAppBootstrapStateSnapshot()).toEqual({ couldRender: true });

    if (scenario.addAccountAfterBootstrap) {
      expect(markBootstrapAccountsAdded(0)).toBe(false);
      expect(getHomeEntryReady()).toBe(false);

      expect(markBootstrapAccountsAdded(1)).toBe(true);
      expect(getAppLockStateSnapshot()).toEqual(
        expect.objectContaining({
          hasVisibleAccounts: true,
          hasStoredKeyrings: true,
        }),
      );
      expect(getHomeEntryReady()).toBe(true);
      expect(homeReadyCallbacks).toBe(1);
      expect(getAppLockStateSnapshot().accountState).toBe('available');
      expect(getCurrentEntryDestination()).toBe('Home');
    }

    cancelHomeReadySubscription();
  });
});
