import React from 'react';
import {
  CommonActions,
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  NavigationIndependentTree,
  StackActions,
} from '@react-navigation/native';
import type {
  InitialState,
  NavigationContainerRefWithCurrent,
} from '@react-navigation/native';
import type { NFTItem } from '@rabby-wallet/rabby-api/dist/types';

import { ScreenHeaderAccountTitle } from '@/components/AccountSwitcher/OnScreenHeader';
import { renderAppStackHeader } from '@/components/AppStackHeader';
import { RootNames, makeTxPageBackgroundColors } from '@/constant/layout';
import { useStackScreenConfig } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import {
  BridgeDetailScreen,
  HistoryDetailScreen,
  HistoryLocalDetailScreen,
  HistoryScreen,
} from '@/perfs/loadables/navigatorScreens';
import {
  NFTDetailScreen,
  TokenDetailScreen,
  TokenMarketInfoScreen,
} from '@/perfs/loadables/screens';
import { BridgeDetailHeaderNode } from '@/screens/Bridge/BridgeDetailHeaderNode';
import { NftDetailHeader } from '@/screens/NftDetail/NftDetailHeader';
import { TokenDetailHeader } from '@/screens/TokenDetail/components/HeaderArea';
import { getTokenPageRouteId } from '@/screens/TokenDetail/routeId';
import { HistoryDetailHeader } from '@/screens/Transaction/components/HistoryDetailHeader';
import { HistoryFilterMenu } from '@/screens/Transaction/components/HistoryFilterMenu';
import { HISTORY_LIST_TITLE } from '@/screens/Transaction/historyListTitle';
import {
  HistoryLayerNavigationContext,
  type HistoryLayerNavigation,
  type HistoryLayerParamList,
} from '@/screens/Transaction/historyLayerNavigation';
import type { KeyringAccountWithAlias } from '@/types/account';
import { createCustomNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import { EVENTS, eventBus } from '@/utils/events';
import { BrowserHistoryCloseButton } from './BrowserHistoryCloseButton';

export type BrowserHistoryNavigationRef =
  NavigationContainerRefWithCurrent<HistoryLayerParamList>;

const HistoryStack = createCustomNativeStackNavigator<HistoryLayerParamList>();

// Every header below draws its own back control.
const JS_HEADER_OPTIONS = {
  headerBackVisible: false,
  headerLeft: () => null,
  unstable_headerLeftItems: () => [],
};

/**
 * The history list, its detail screens and the asset pages they link to, in a
 * stack of their own.
 *
 * The browser sheet covers the app's root navigation, so a page pushed there
 * would open behind the dapp page, and going back from it would end on Home. A
 * separate tree keeps every push, the iOS back swipe and the route hooks the
 * screens use, above it.
 */
export function BrowserHistoryNavigator({
  account,
  navigationRef,
  initialState,
  onClose,
}: {
  account: KeyringAccountWithAlias;
  navigationRef: BrowserHistoryNavigationRef;
  /** Pages to start on instead of the list. */
  initialState?: InitialState;
  onClose: () => void;
}) {
  const { colors2024, isLight } = useTheme2024();
  const { mergeScreenOptions } = useStackScreenConfig();
  const listBackgroundColor = makeTxPageBackgroundColors({
    isLight,
    colors2024,
  });

  const layerNavigation = React.useMemo<HistoryLayerNavigation>(
    () => ({
      openDetail: (name, params) => {
        if (navigationRef.isReady()) {
          navigationRef.dispatch(StackActions.push(name, params));
        }
      },
      assetPages: {
        push: (name, params) => {
          if (navigationRef.isReady()) {
            navigationRef.dispatch(StackActions.push(name, params));
          }
        },
        navigate: (name, params) => {
          if (navigationRef.isReady()) {
            navigationRef.dispatch(
              CommonActions.navigateDeprecated({ name, params }),
            );
          }
        },
      },
      backToList: () => {
        if (navigationRef.isReady() && navigationRef.canGoBack()) {
          navigationRef.dispatch(StackActions.popToTop());
        }
        // The list stays mounted, unlike the reset to Home it replaces.
        eventBus.emit(EVENTS.RELOAD_TX, { addressList: [account.address] });
      },
    }),
    [navigationRef, account.address],
  );

  const goBack = React.useCallback(() => {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
    }
  }, [navigationRef]);

  return (
    <HistoryLayerNavigationContext.Provider value={layerNavigation}>
      <NavigationIndependentTree>
        <NavigationContainer
          ref={navigationRef}
          initialState={initialState}
          theme={isLight ? DefaultTheme : DarkTheme}>
          <HistoryStack.Navigator screenOptions={mergeScreenOptions({})}>
            <HistoryStack.Screen
              name={RootNames.History}
              component={HistoryScreen}
              initialParams={{
                isForMultipleAddress: false,
                fixedAccount: account,
              }}
              options={({ route, navigation }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: renderAppStackHeader(() => {
                    const isShowAll = route.params?.isShowAll ?? false;
                    return {
                      title: HISTORY_LIST_TITLE,
                      // Same slots as the Home history header, whose filter
                      // switch is wider than a back chevron.
                      sideSlotWidth: 44,
                      titleNode: (
                        <ScreenHeaderAccountTitle
                          titleText={HISTORY_LIST_TITLE}
                          account={account}
                        />
                      ),
                      leftSlot: <BrowserHistoryCloseButton onPress={onClose} />,
                      right: route.params?.headerIsSupportAccount ? (
                        <HistoryFilterMenu
                          isShowAll={isShowAll}
                          setIsShowAll={next =>
                            navigation?.setParams({
                              isShowAll:
                                typeof next === 'function'
                                  ? next(isShowAll)
                                  : next,
                            })
                          }
                        />
                      ) : undefined,
                    };
                  }),
                  headerStyle: { backgroundColor: listBackgroundColor },
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.HistoryDetail}
              component={HistoryDetailScreen}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: () => (
                    <HistoryDetailHeader
                      title={route.params?.title}
                      account={route.params?.account}
                      address={route.params?.data?.address}
                      onBack={goBack}
                    />
                  ),
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.HistoryLocalDetail}
              component={HistoryLocalDetailScreen}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: () => (
                    <HistoryDetailHeader
                      title={route.params?.title}
                      account={route.params?.account}
                      address={route.params?.data?.address}
                      keyringType={route.params?.data?.keyringType}
                      onBack={goBack}
                    />
                  ),
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.BridgeDetail}
              component={BridgeDetailScreen}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: renderAppStackHeader(() => ({
                    title: '',
                    titleNode: (
                      <BridgeDetailHeaderNode
                        title={route.params?.headerTitle}
                        address={route.params?.address}
                        accountType={route.params?.headerAccountType}
                      />
                    ),
                    onBack: goBack,
                  })),
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.TokenDetail}
              component={TokenDetailScreen}
              getId={getTokenPageRouteId}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: () => (
                    <TokenDetailHeader
                      token={route.params?.token}
                      account={route.params?.account}
                      routeParams={route.params}
                      isCustomTestnetToken={route.params?.isCustomTestnetToken}
                      showAccountSwitcher
                      onBack={goBack}
                    />
                  ),
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.TokenMarketInfo}
              component={TokenMarketInfoScreen}
              getId={getTokenPageRouteId}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: () => (
                    <TokenDetailHeader
                      token={route.params?.token}
                      onBack={goBack}
                    />
                  ),
                })
              }
            />
            <HistoryStack.Screen
              name={RootNames.NftDetail}
              component={NFTDetailScreen}
              options={({ route }) =>
                mergeScreenOptions({
                  ...JS_HEADER_OPTIONS,
                  header: () => (
                    <NftDetailHeader
                      token={route.params?.token as NFTItem}
                      onBack={goBack}
                    />
                  ),
                })
              }
            />
          </HistoryStack.Navigator>
        </NavigationContainer>
      </NavigationIndependentTree>
    </HistoryLayerNavigationContext.Provider>
  );
}
