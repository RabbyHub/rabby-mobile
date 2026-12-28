import { RootNames } from '@/constant/layout';
import { registerAppScreen } from '@/perfs/apis';

export const SettingsScreen = registerAppScreen<
  typeof import('@/screens/Settings/Settings').default
>({
  loader: () => import('@/screens/Settings/Settings'),
  name: RootNames.Settings,
});

export const FeedbackChatScreen = registerAppScreen<
  typeof import('@/screens/FeedbackChat').default
>({
  loader: () => import('@/screens/FeedbackChat'),
  name: RootNames.FeedbackChat,
});

export const SetPasswordScreen = registerAppScreen<
  typeof import('@/screens/ManagePassword/SetPassword').default
>({
  loader: () => import('@/screens/ManagePassword/SetPassword'),
  name: RootNames.SetPassword,
});

export const WalletConnectScreen = registerAppScreen<
  typeof import('@/screens/Settings/WalletConnect').default
>({
  loader: () => import('@/screens/Settings/WalletConnect'),
  name: RootNames.WalletConnect,
});

export const FingerprintTestScreen = registerAppScreen<
  typeof import('@/screens/Settings/FingerprintTest/FingerprintTest').default
>({
  loader: () => import('@/screens/Settings/FingerprintTest/FingerprintTest'),
  name: RootNames.FingerprintTest,
});

export const ProviderControllerTester = registerAppScreen<
  typeof import('@/screens/ProviderControllerTester/ProviderControllerTester').default
>({
  loader: () =>
    import('@/screens/ProviderControllerTester/ProviderControllerTester'),
  name: RootNames.ProviderControllerTester,
});

export const CustomTestnetScreen = registerAppScreen<
  typeof import('@/screens/CustomTestnet').CustomTestnetScreen
>({
  loader: () =>
    import('@/screens/CustomTestnet').then(m => ({
      default: m.CustomTestnetScreen,
    })),
  name: RootNames.CustomTestnet,
});
