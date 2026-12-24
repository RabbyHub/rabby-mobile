import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import {
  isCoreServiceLoaded,
  isCoreServiceRegistered,
  registerCoreServiceLoader,
  registerService,
} from '@/core/services/serviceRegistry';
import type { CoreServiceRegistry } from '@/core/services/serviceRegistry';
import {
  getCoreServiceDependencyStateSnapshot,
  resolveCoreServices,
  runWithCoreServices,
  serviceDependency,
  type CoreServiceInjectedProps,
  withCoreServices,
  withPreparedCoreServices,
} from './serviceDependencies';

const SWAP_DEPENDENCIES = [serviceDependency('swapService')] as const;

type TypedComponentProps = {
  title: string;
} & CoreServiceInjectedProps<typeof SWAP_DEPENDENCIES>;

const TypedComponent: React.FC<TypedComponentProps> = () => null;
const TypedWrappedComponent = withCoreServices(
  SWAP_DEPENDENCIES,
  TypedComponent,
);
const TypedWrappedComponentWithFallback = withCoreServices(
  SWAP_DEPENDENCIES,
  TypedComponent,
  {
    fallback: props => React.createElement(React.Fragment, null, props.title),
  },
);

const typedExternalProps: React.ComponentProps<typeof TypedWrappedComponent> = {
  title: 'Swap',
};
void typedExternalProps;
const typedFallbackExternalProps: React.ComponentProps<
  typeof TypedWrappedComponentWithFallback
> = { title: 'Swap' };
void typedFallbackExternalProps;

// @ts-expect-error coreServices is internal to the HOC and cannot be supplied by callers.
const invalidTypedExternalProps: React.ComponentProps<
  typeof TypedWrappedComponent
> = { title: 'Swap', coreServices: {} };
void invalidTypedExternalProps;

describe('core service dependencies', () => {
  it('exposes an already loaded service in the synchronous dependency snapshot', () => {
    const service = {
      getSlippage: () => '0.5',
    } as CoreServiceRegistry['swapService'];
    const unregisterService = registerService('swapService', service);

    try {
      expect(getCoreServiceDependencyStateSnapshot(SWAP_DEPENDENCIES)).toEqual({
        status: 'ready',
        services: {
          swapService: service,
        },
      });
    } finally {
      unregisterService();
    }
  });

  it('injects an actual service instance and preserves synchronous method types inside the runner', async () => {
    let slippage = '0.5';
    const service = {
      getSlippage: () => slippage,
      setSlippage: (next: string) => {
        slippage = next;
      },
    } as CoreServiceRegistry['swapService'];
    let unregisterService: (() => void) | undefined;
    const unregisterLoader = registerCoreServiceLoader(
      'swapService',
      async () => {
        unregisterService = registerService('swapService', service);
      },
    );

    const handler = await runWithCoreServices(SWAP_DEPENDENCIES, services => ({
      setAndReadSlippage(next: string): string {
        services.swapService.setSlippage(next);
        return services.swapService.getSlippage();
      },
    }));

    // This happens after the async factory resolves. It remains a direct,
    // synchronous write-then-read sequence over the injected instance.
    const result: string = handler.setAndReadSlippage('0.7');
    expect(result).toBe('0.7');

    unregisterService?.();
    unregisterLoader();
  });

  it('does not resolve injected services until their loader has completed', async () => {
    const service = {} as CoreServiceRegistry['dappService'];
    let signalLoaderStarted: (() => void) | undefined;
    let releaseLoader: (() => void) | undefined;
    let unregisterService: (() => void) | undefined;
    const loaderStarted = new Promise<void>(resolve => {
      signalLoaderStarted = resolve;
    });
    const unregisterLoader = registerCoreServiceLoader(
      'dappService',
      async () => {
        unregisterService = registerService('dappService', service);
        signalLoaderStarted?.();
        await new Promise<void>(resolve => {
          releaseLoader = resolve;
        });
      },
    );
    const readiness = resolveCoreServices([
      serviceDependency('dappService'),
    ] as const);
    let resolved = false;
    void readiness.then(() => {
      resolved = true;
    });

    try {
      await loaderStarted;
      expect(isCoreServiceRegistered('dappService')).toBe(true);
      expect(isCoreServiceLoaded('dappService')).toBe(false);
      expect(
        getCoreServiceDependencyStateSnapshot([
          serviceDependency('dappService'),
        ] as const),
      ).toEqual({ status: 'loading' });
      expect(resolved).toBe(false);

      releaseLoader?.();
      const services = await readiness;

      expect(services.dappService).toBe(service);
      expect(isCoreServiceLoaded('dappService')).toBe(true);
      expect(
        getCoreServiceDependencyStateSnapshot([
          serviceDependency('dappService'),
        ] as const),
      ).toEqual({
        status: 'ready',
        services: {
          dappService: service,
        },
      });
    } finally {
      unregisterService?.();
      unregisterLoader();
    }
  });

  it('enforces keyring runtime readiness only when a dependency requests it', async () => {
    let runtimeReady = false;
    const ensureKeyringRuntimeReady = jest.fn(async () => {
      runtimeReady = true;
    });
    const keyringService = {
      isUnlocked: () => true,
      isKeyringRuntimeReady: () => runtimeReady,
      ensureKeyringRuntimeReady,
    } as CoreServiceRegistry['keyringService'];
    let unregisterService: (() => void) | undefined;
    const unregisterLoader = registerCoreServiceLoader(
      'keyringService',
      async () => {
        unregisterService = registerService('keyringService', keyringService);
      },
    );

    await runWithCoreServices(
      [
        serviceDependency('keyringService', {
          readiness: 'runtimeReady',
          label: 'service dependency test',
        }),
      ] as const,
      services => {
        expect(services.keyringService.isKeyringRuntimeReady()).toBe(true);
      },
    );

    expect(ensureKeyringRuntimeReady).toHaveBeenCalledWith(
      'service dependency test',
    );

    unregisterService?.();
    unregisterLoader();
  });

  it('skips fallback and prepare on warm mount when isPrepared returns true', () => {
    const service = {
      getSlippage: () => '0.5',
    } as CoreServiceRegistry['swapService'];
    const unregisterService = registerService('swapService', service);
    const prepare = jest.fn();
    let prepared = false;

    const TestChild: React.FC<
      { title: string } & CoreServiceInjectedProps<typeof SWAP_DEPENDENCIES>
    > = ({ title }) => React.createElement(Text, { testID: 'child' }, title);

    const Wrapped = withPreparedCoreServices(SWAP_DEPENDENCIES, TestChild, {
      prepare: () => {
        prepare();
        prepared = true;
      },
      isPrepared: () => prepared,
      fallback: React.createElement(Text, { testID: 'fallback' }, 'loading'),
    });

    try {
      const firstMount = render(
        React.createElement(Wrapped, { title: 'first' }),
      );
      expect(firstMount.getByTestId('child').props.children).toBe('first');
      expect(prepare).toHaveBeenCalledTimes(1);
      firstMount.unmount();

      // Capture exact first-render output when already prepared: must render child immediately without fallback.
      const seenTestIds: string[] = [];
      const ObservingChild: React.FC<
        { title: string } & CoreServiceInjectedProps<typeof SWAP_DEPENDENCIES>
      > = ({ title }) => {
        seenTestIds.push('child');
        return React.createElement(Text, { testID: 'child' }, title);
      };
      const ObservingFallback = () => {
        seenTestIds.push('fallback');
        return React.createElement(Text, { testID: 'fallback' }, 'loading');
      };
      const WarmWrapped = withPreparedCoreServices(
        SWAP_DEPENDENCIES,
        ObservingChild,
        {
          prepare: () => {
            prepare();
            prepared = true;
          },
          isPrepared: () => prepared,
          fallback: React.createElement(ObservingFallback),
        },
      );

      const secondMount = render(
        React.createElement(WarmWrapped, { title: 'second' }),
      );
      expect(secondMount.getByTestId('child').props.children).toBe('second');
      expect(seenTestIds.length).toBeGreaterThan(0);
      expect(seenTestIds.every(id => id === 'child')).toBe(true);
      expect(prepare).toHaveBeenCalledTimes(1);
    } finally {
      unregisterService();
    }
  });
});
