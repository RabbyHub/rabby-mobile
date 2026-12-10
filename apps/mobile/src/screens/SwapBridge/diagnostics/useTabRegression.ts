import { useCallback, useEffect } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootNames } from '@/constant/layout';
import type {
  SwapBridgeTab,
  TransactionNavigatorParamList,
} from '@/navigation-type';
import {
  useRegressionScenario,
  useRegressionScenarioComponentAction,
} from '@/devtools/regressionScenarios/react';

export function useSwapBridgeTabRegression(
  activeTab: SwapBridgeTab,
  navigation: NativeStackNavigationProp<
    TransactionNavigatorParamList,
    typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
  >,
) {
  const regressionScenario = useRegressionScenario<'SwapBridge'>();

  const activateTabForRegression = useCallback(
    async (tab: SwapBridgeTab) => {
      navigation.setParams({ activeTab: tab });
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    },
    [navigation],
  );
  const activateSwapForRegression = useCallback(
    () => activateTabForRegression('swap'),
    [activateTabForRegression],
  );
  const activateBridgeForRegression = useCallback(
    () => activateTabForRegression('bridge'),
    [activateTabForRegression],
  );

  useRegressionScenarioComponentAction(
    'swap-bridge.activate-swap',
    activateSwapForRegression,
  );
  useRegressionScenarioComponentAction(
    'swap-bridge.activate-bridge',
    activateBridgeForRegression,
  );

  useEffect(() => {
    if (
      !regressionScenario.active ||
      regressionScenario.scenario !== 'swap-bridge'
    ) {
      return;
    }
    regressionScenario.report('assertion', {
      assertion: `swap-bridge-${activeTab}-active`,
      passed: true,
      activeTab,
    });
  }, [activeTab, regressionScenario]);
}
