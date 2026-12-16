import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import 'react-native-gesture-handler';
import React, { useCallback, useLayoutEffect } from 'react';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import { RootNames } from '@/constant/layout';
import { useStackScreenConfig } from '@/hooks/navigation';
import { withRegressionScenario } from '@/devtools/regressionScenarios/react';
import { scheduleSingleAddressTransactionNavigatorWarmup } from './singleAddressWarmup';
import {
  ensureFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';
import { withScreenRenderActivityAudit } from '@/hooks/storeActivity/withScreenRenderActivityAudit';
import { SingleAddressRouteScreen } from '@/perfs/loadables/singleAddressRouteScreen';
import { SingleAddressHeader } from '../Home/SingleAddressHeader';

const SingleAddressStack = createNativeStackNavigator();

const AuditedSingleAddressHome = withScreenRenderActivityAudit(
  SingleAddressRouteScreen,
  'single-address-screen',
);
const RegressionSingleAddressHome = withRegressionScenario(
  AuditedSingleAddressHome,
  {
    screen: 'SingleAddressHome',
  },
);

export function SingleAddressNavigator() {
  const activationCycleId = ensureFeatureActivation(
    'single-address',
    'single_address_route_render_fallback',
  );
  markFeatureActivation('single-address', 'route-render-start', {
    cycleId: activationCycleId,
    reason: 'single_address_navigator_render',
  });
  const { mergeScreenOptions } = useStackScreenConfig();

  if (__DEV__) {
    console.debug('[SingleAddressNavigator] Render');
  }
  const renderHeader = useCallback(() => <SingleAddressHeader />, []);

  useLayoutEffect(() => {
    const warmupHandle = scheduleSingleAddressTransactionNavigatorWarmup();

    return () => {
      if (
        warmupHandle &&
        typeof warmupHandle === 'object' &&
        'cancel' in warmupHandle
      ) {
        warmupHandle.cancel();
      }
    };
  }, []);

  return (
    <SingleAddressStack.Navigator
      screenOptions={{
        headerTitleAlign: 'left',
      }}>
      <SingleAddressStack.Screen
        name={RootNames.SingleAddressHome}
        component={withScreenPropsInjection(RegressionSingleAddressHome)}
        options={mergeScreenOptions({
          title: '',
          headerTitle: '',
          header: renderHeader,
          headerShown: true,
          headerStyle: {
            backgroundColor: 'transparent',
          },
        })}
      />
    </SingleAddressStack.Navigator>
  );
}
