import { RootNames } from '@/constant/layout';
import { registerAppScreen } from '@/perfs/apis';

export const ScannerScreen = registerAppScreen<
  typeof import('@/screens/Scanner/ScannerScreen').ScannerScreen
>({
  loader: () =>
    import('@/screens/Scanner/ScannerScreen').then(m => ({
      default: m.ScannerScreen,
    })),
  name: RootNames.Scanner,
});

export const TokenDetailScreen = registerAppScreen<
  typeof import('@/screens/TokenDetail').TokenDetailScreen
>({
  loader: () =>
    import('@/screens/TokenDetail').then(m => ({
      default: m.TokenDetailScreen,
    })),
  name: RootNames.TokenDetail,
});

export const NFTDetailScreen = registerAppScreen<
  typeof import('@/screens/NftDetail').NFTDetailScreen
>({
  loader: () =>
    import('@/screens/NftDetail').then(m => ({
      default: m.NFTDetailScreen,
    })),
  name: RootNames.NftDetail,
});

export const TokenMarketInfoScreen = registerAppScreen<
  typeof import('@/screens/TokenDetail/TokenMarketInfoScreen').TokenMarketInfoScreen
>({
  loader: () =>
    import('@/screens/TokenDetail/TokenMarketInfoScreen').then(m => ({
      default: m.TokenMarketInfoScreen,
    })),
  name: RootNames.TokenMarketInfo,
});

export const NotFoundScreen = registerAppScreen<
  typeof import('@/screens/NotFound').default
>({
  loader: () => import('@/screens/NotFound'),
  name: RootNames.NotFound,
});

export const MyBundleScreen = registerAppScreen<
  typeof import('@/screens/Assets/MyBundle').default
>({
  loader: () => import('@/screens/Assets/MyBundle'),
  name: RootNames.MyBundle,
});

export const UnlockScreen = registerAppScreen<
  typeof import('@/screens/Unlock/Unlock').default
>({
  loader: () => import('@/screens/Unlock/Unlock'),
  name: RootNames.Unlock,
});

export const SetupWallet = registerAppScreen<
  typeof import('@/screens/Address/SetupWallet').default
>({
  loader: () => import('@/screens/Address/SetupWallet'),
  name: RootNames.SetupWallet,
});

export const SelectImportMethod = registerAppScreen<
  typeof import('@/screens/Address/SelectImportMethod').default
>({
  loader: () => import('@/screens/Address/SelectImportMethod'),
  name: RootNames.SelectImportMethod,
});

export const ImportRabbyWallet = registerAppScreen<
  typeof import('@/screens/Address/ImportRabbyWallet').default
>({
  loader: () => import('@/screens/Address/ImportRabbyWallet'),
  name: RootNames.ImportRabbyWallet,
});

export const ImportSecret = registerAppScreen<
  typeof import('@/screens/Address/ImportSecret').ImportSecret
>({
  loader: () =>
    import('@/screens/Address/ImportSecret').then(m => ({
      default: m.ImportSecret,
    })),
  name: RootNames.ImportSecret,
});

export const MoreImportMethods = registerAppScreen<
  typeof import('@/screens/Address/MoreImportMethods').default
>({
  loader: () => import('@/screens/Address/MoreImportMethods'),
  name: RootNames.MoreImportMethods,
});

export const SelectAddMethod = registerAppScreen<
  typeof import('@/screens/Address/SelectAddMethod').default
>({
  loader: () => import('@/screens/Address/SelectAddMethod'),
  name: RootNames.SelectAddMethod,
});

export const Backup = registerAppScreen<
  typeof import('@/screens/Address/Backup').default
>({
  loader: () => import('@/screens/Address/Backup'),
  name: RootNames.Backup,
});
