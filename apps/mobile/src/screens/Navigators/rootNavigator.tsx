import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import 'react-native-gesture-handler';

import { useTheme2024 } from '@/hooks/theme';

import { DEFAULT_NAVBAR_FONT_SIZE, RootNames } from '@/constant/layout';
import { WebViewControlPreload } from '@/perfs/loadables/rootNavigatorScreens';

import { HomeNavigatorParamsList } from '@/navigation-type';
import React, { useLayoutEffect } from 'react';
import { HomeBottomBar } from './HomeBottomBar';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { preloadHomeShortcutNavigators } from '@/perfs/preloads';
import { runAfterHomePostStartupReady } from '@/core/utils/homeStartupReady';
import { withRegressionScenario } from '@/devtools/regressionScenarios/react';
import { withScreenRenderActivityAudit } from '@/hooks/storeActivity/withScreenRenderActivityAudit';
import { MultiAddressHomeScreen } from '@/perfs/loadables/navigatorScreens';

const HomeHiddenTabStack = createBottomTabNavigator<HomeNavigatorParamsList>();
const AuditedMultiAddressHome = withScreenRenderActivityAudit(
  MultiAddressHomeScreen,
  'home-screen',
);
const RegressionMultiAddressHome = withRegressionScenario(
  AuditedMultiAddressHome,
  {
    screen: 'Home',
  },
);

// React Navigation calls tabBar as a render callback, not a component.
const TabBarComponent = (props: React.ComponentProps<typeof HomeBottomBar>) => (
  <HomeBottomBar {...props} />
);

export function HomeScreenNavigator() {
  const { colors2024, classicalColors: colors } = useTheme2024();

  if (__DEV__) {
    console.debug('[BottomTabNavigator] Render');
  }

  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancelHomePostReadyWait = runAfterHomePostStartupReady(
      () => {
        timer = setTimeout(() => {
          preloadHomeShortcutNavigators().catch(error => {
            console.error('preloadHomeShortcutNavigators::error', error);
          });
        }, 300);
      },
      {
        fallbackMs: 6000,
        label: 'preload_home_shortcuts',
      },
    );

    return () => {
      cancelHomePostReadyWait();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, []);

  return (
    <>
      <HomeHiddenTabStack.Navigator
        screenOptions={
          /* mergeScreenOptions */ {
            // gestureEnabled: false,
            headerTitleAlign: 'center',
            headerStyle: {
              backgroundColor: 'transparent',
            },
            // headerShadowVisible: true,
            headerTintColor: colors2024['neutral-title-1'],
            headerTitleStyle: {
              color: colors2024['neutral-title-1'],
              fontWeight: '500',
              fontSize: DEFAULT_NAVBAR_FONT_SIZE,
            },
            // headerTransparent: true,
          }
        }
        tabBar={TabBarComponent}>
        <HomeHiddenTabStack.Screen
          name={RootNames.Home}
          component={withScreenPropsInjection(RegressionMultiAddressHome)}
          options={{
            headerShown: false,
            freezeOnBlur: false,
          }}
        />

        {/* <HomeHiddenTabStack.Screen
          name={RootNames.DappWebViewStubOnHome}
          component={withScreenPropsInjection(DappWebViewStubScreen)}
          options={{
            title: '',
            headerShadowVisible: false,
            headerShown: false,
            // tabBarStyle: { height: 0, display: 'none' },
            // tabBarButton(props) {
            //   return null;
            // },
            // animation: 'slide_from_bottom',
            // animationDuration: 500,
            // animationTypeForReplace: 'push',
            // header: (headerProps) => {
            //   // return <DappWebViewStubScreen.Header />
            //   return null;
            // }
          }}
        /> */}
      </HomeHiddenTabStack.Navigator>

      <WebViewControlPreload />
    </>
  );
}
