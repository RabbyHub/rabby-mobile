import { useNotificationPermission } from '@/hooks/appNotification';
import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useTranslation } from 'react-i18next';

import { renderAppStackHeader } from '@/components/AppStackHeader';
import { RootNames, makeHeadersPresets } from '@/constant/layout';
import { useStackScreenConfig } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import {
  FeedbackChatScreen,
  ProviderControllerTester,
  SetPasswordScreen,
  SettingsScreen,
  NotificationSettingsScreen,
  WalletConnectScreen,
  CustomTestnetScreen,
} from '@/perfs/loadables/settingsNavigatorScreens';
import { I18nRouteScreenTitle } from '@/components2024/i18n/RouteScreen';
import { withScreenRenderActivityAudit } from '@/hooks/storeActivity/withScreenRenderActivityAudit';

const SettingsStack = createNativeStackNavigator();
const AuditedSettingsScreen = withScreenRenderActivityAudit(
  SettingsScreen,
  'settings-screen',
);

function NotificationTitle() {
  const granted = useNotificationPermission();
  return (
    <I18nRouteScreenTitle
      i18nTitle={({ t }) =>
        t(
          granted === false
            ? 'page.setting.push.types'
            : 'page.setting.transactionNotification',
        )
      }
      style={RoundedFontStyles.heavy}
    />
  );
}

export function SettingNavigator() {
  const { t } = useTranslation();
  const { mergeScreenOptions, mergeScreenOptions2024 } = useStackScreenConfig();
  const { colors2024, classicalColors: colors } = useTheme2024();
  // console.log('============== SettingNavigator Render =========');
  const headerPresets = makeHeadersPresets({ colors });

  return (
    <SettingsStack.Navigator
      screenOptions={mergeScreenOptions({
        gestureEnabled: false,
        headerTitleAlign: 'center',
        headerStyle: {
          backgroundColor: 'transparent',
        },
        headerTitleStyle: {
          color: colors2024['neutral-title-1'],
        },
        headerTitle: 'Settings',
        headerTintColor: colors2024['neutral-title-1'],
      })}>
      <SettingsStack.Screen
        name={RootNames.Settings}
        component={withScreenPropsInjection(AuditedSettingsScreen)}
        options={mergeScreenOptions2024([
          {
            headerTitle: () => (
              <I18nRouteScreenTitle
                i18nTitle={({ t }) => t('page.setting.screenTitle')}
                style={RoundedFontStyles.heavy}
              />
            ),
            headerTitleAlign: 'center',
            headerTintColor: colors2024['neutral-title-1'],
          },
        ])}
      />
      <SettingsStack.Screen
        name={RootNames.NotificationSettings}
        component={withScreenPropsInjection(NotificationSettingsScreen)}
        options={mergeScreenOptions2024([
          {
            headerTitle: () => <NotificationTitle />,
            gestureEnabled: true,
          },
        ])}
      />
      <SettingsStack.Screen
        name={RootNames.FeedbackChat}
        component={withScreenPropsInjection(FeedbackChatScreen)}
        options={mergeScreenOptions({
          animation: 'none',
          header: renderAppStackHeader(() => ({
            title: t('page.setting.bugReportChat'),
            titleKey: 'page.setting.bugReportChat',
            backgroundColor: colors2024['neutral-bg-1'],
          })),
          headerBackVisible: false,
          headerLeft: () => null,
          unstable_headerLeftItems: () => [],
          gestureEnabled: true,
        })}
      />
      <SettingsStack.Screen
        name={RootNames.SetPassword}
        component={withScreenPropsInjection(SetPasswordScreen)}
        options={{
          title: '',
          headerTitle: '',
          headerTintColor: colors2024['neutral-title-2'],
          headerTitleStyle: {
            color: colors2024['neutral-title-2'],
          },
          animation: 'fade_from_bottom',
          animationTypeForReplace: 'pop',
          // ...(isOnSettingsWaiting && {
          // }),
        }}
      />
      <SettingsStack.Screen
        name={RootNames.WalletConnect}
        component={withScreenPropsInjection(WalletConnectScreen)}
        options={mergeScreenOptions({
          title: t('page.walletConnect.screenTitle'),
          headerTitle: t('page.walletConnect.screenTitle'),
          headerShadowVisible: false,
          headerStyle: {
            backgroundColor: colors2024['neutral-black'],
          },
          headerTintColor: colors2024['neutral-title-2'],
          headerTitleStyle: {
            color: colors2024['neutral-title-2'],
            ...RoundedFontStyles.heavy,
          },
        })}
      />
      <SettingsStack.Screen
        name={RootNames.CustomTestnet}
        component={withScreenPropsInjection(CustomTestnetScreen)}
        options={{
          title: 'Custom Network',
          headerTitle: 'Custom Network',
          ...headerPresets.withBgCard2,
          headerShown: false,
        }}
      />
      {__DEV__ && (
        <SettingsStack.Screen
          name={RootNames.ProviderControllerTester}
          component={withScreenPropsInjection(ProviderControllerTester)}
          options={{
            title: 'Settings',
          }}
        />
      )}
    </SettingsStack.Navigator>
  );
}
