import { RootNames } from '@/constant/layout';
import { registerAppScreen } from '@/perfs/apis';

export const SendScreen = registerAppScreen<
  typeof import('@/screens/Send/Send').default
>({
  loader: () => import('@/screens/Send/Send'),
  name: RootNames.Send,
});

export const MultiSendScreen = registerAppScreen<
  typeof import('@/screens/Send/Send').SendScreenForMultipleAddress
>({
  loader: () =>
    import('@/screens/Send/Send').then(m => ({
      default: m.SendScreenForMultipleAddress,
    })),
  name: RootNames.MultiSend,
});

export const SwapBridgeScreen = registerAppScreen<
  typeof import('@/screens/SwapBridge').default
>({
  loader: () => import('@/screens/SwapBridge'),
  name: RootNames.SwapBridge,
});

export const MultiSwapBridgeScreen = registerAppScreen<
  typeof import('@/screens/SwapBridge').SwapBridgeScreenForMultipleAddress
>({
  loader: () =>
    import('@/screens/SwapBridge').then(m => ({
      default: m.SwapBridgeScreenForMultipleAddress,
    })),
  name: RootNames.MultiSwapBridge,
});

export const PerpsScreen = registerAppScreen<
  typeof import('@/screens/Perps').PerpsOriginScreen
>({
  loader: () =>
    import('@/screens/Perps').then(m => ({
      default: m.PerpsOriginScreen,
    })),
  name: RootNames.Perps,
});

export const HistoryScreen = registerAppScreen<
  typeof import('@/screens/Transaction/MultiAddressHistory').HistoryScreenForSingleAddress
>({
  loader: () =>
    import('@/screens/Transaction/MultiAddressHistory').then(m => ({
      default: m.HistoryScreenForSingleAddress,
    })),
  name: RootNames.History,
});

export const MultiAddressHistoryScreen = registerAppScreen<
  typeof import('@/screens/Transaction/MultiAddressHistory').default
>({
  loader: () => import('@/screens/Transaction/MultiAddressHistory'),
  name: RootNames.MultiAddressHistory,
});

export const ApprovalsScreen = registerAppScreen<
  typeof import('@/screens/Approvals').default
>({
  loader: () => import('@/screens/Approvals'),
  name: RootNames.Approvals,
});

export const ConvertDustScreen = registerAppScreen<
  typeof import('@/screens/ConvertDust').ConvertDustScreen
>({
  loader: () =>
    import('@/screens/ConvertDust').then(m => ({
      default: m.ConvertDustScreen,
    })),
  name: RootNames.ConvertDust,
});

export const MemeCoinScreen = registerAppScreen<
  typeof import('@/screens/MemeCoin/home/MemeCoinHomeScreen').MemeCoinHomeScreen
>({
  loader: () =>
    import('@/screens/MemeCoin/home/MemeCoinHomeScreen').then(m => ({
      default: m.MemeCoinHomeScreen,
    })),
  name: RootNames.MemeCoin,
});

export const GasAccountScreen = registerAppScreen<
  typeof import('@/screens/GasAccount').GasAccountScreen
>({
  loader: () =>
    import('@/screens/GasAccount').then(m => ({
      default: m.GasAccountScreen,
    })),
  name: RootNames.GasAccount,
});

export const GnosisTransactionQueueScreen = registerAppScreen<
  typeof import('@/screens/GnosisQueue').GnosisQueueScreen
>({
  loader: () =>
    import('@/screens/GnosisQueue').then(m => ({
      default: m.GnosisQueueScreen,
    })),
  name: RootNames.GnosisTransactionQueue,
});

export const LendingScreen = registerAppScreen<
  typeof import('@/screens/Lending').default
>({
  loader: () => import('@/screens/Lending'),
  name: RootNames.Lending,
});

export const ApprovalAddressListScreen = registerAppScreen<
  typeof import('@/screens/Address/ApprovalAddressListScreen').ApprovalAddressListScreen
>({
  loader: () =>
    import('@/screens/Address/ApprovalAddressListScreen').then(m => ({
      default: m.ApprovalAddressListScreen,
    })),
  name: RootNames.ApprovalAddressList,
});

export const AddressDetailScreen = registerAppScreen<
  typeof import('@/screens/Address/AddressDetail').default
>({
  loader: () => import('@/screens/Address/AddressDetail'),
  name: RootNames.AddressDetail,
});

export const PointsScreen = registerAppScreen<
  typeof import('@/screens/Points').default
>({
  loader: () => import('@/screens/Points'),
  name: RootNames.Points,
});

export const SendNFTScreen = registerAppScreen<
  typeof import('@/screens/SendNFT/SendNFT').default
>({
  loader: () => import('@/screens/SendNFT/SendNFT'),
  name: RootNames.SendNFT,
});

export const ReceiveScreen = registerAppScreen<
  typeof import('@/screens/Receive/Receive').default
>({
  loader: () => import('@/screens/Receive/Receive'),
  name: RootNames.Receive,
});

export const LendingHistoryScreen = registerAppScreen<
  typeof import('@/screens/Lending/components/LendingHistory').default
>({
  loader: () => import('@/screens/Lending/components/LendingHistory'),
  name: RootNames.LendingHistory,
});

export const HistoryDetailScreen = registerAppScreen<
  typeof import('@/screens/Transaction/HistoryDetailScreen').HistoryDetailScreen
>({
  loader: () =>
    import('@/screens/Transaction/HistoryDetailScreen').then(m => ({
      default: m.HistoryDetailScreen,
    })),
  name: RootNames.HistoryDetail,
});

export const BridgeDetailScreen = registerAppScreen<
  typeof import('@/screens/Bridge/BridgeDetailScreen').BridgeDetailScreen
>({
  loader: () =>
    import('@/screens/Bridge/BridgeDetailScreen').then(m => ({
      default: m.BridgeDetailScreen,
    })),
  name: RootNames.BridgeDetail,
});

export const HistoryLocalDetailScreen = registerAppScreen<
  typeof import('@/screens/Transaction/HistoryLocalDetailScreen').HistoryLocalDetailScreen
>({
  loader: () =>
    import('@/screens/Transaction/HistoryLocalDetailScreen').then(m => ({
      default: m.HistoryLocalDetailScreen,
    })),
  name: RootNames.HistoryLocalDetail,
});

export const BatchRevokeScreen = registerAppScreen<
  typeof import('@/screens/BatchRevoke/BatchRevoke').BatchRevokeScreen
>({
  loader: () =>
    import('@/screens/BatchRevoke/BatchRevoke').then(m => ({
      default: m.BatchRevokeScreen,
    })),
  name: RootNames.BatchRevoke,
});

export const MemeCoinBuyScreen = registerAppScreen<
  typeof import('@/screens/MemeCoin/buy/MemeCoinBuyScreen').MemeCoinBuyScreen
>({
  loader: () =>
    import('@/screens/MemeCoin/buy/MemeCoinBuyScreen').then(m => ({
      default: m.MemeCoinBuyScreen,
    })),
  name: RootNames.MemeCoinBuy,
});

export const MemeCoinExecuteScreen = registerAppScreen<
  typeof import('@/screens/MemeCoin/execute/MemeCoinExecuteScreen').MemeCoinExecuteScreen
>({
  loader: () =>
    import('@/screens/MemeCoin/execute/MemeCoinExecuteScreen').then(m => ({
      default: m.MemeCoinExecuteScreen,
    })),
  name: RootNames.MemeCoinExecute,
});

export const PerpsMarketDetailScreen = registerAppScreen<
  typeof import('@/screens/PerpsMarketDetail').PerpsMarketDetailScreen
>({
  loader: () =>
    import('@/screens/PerpsMarketDetail').then(m => ({
      default: m.PerpsMarketDetailScreen,
    })),
  name: RootNames.PerpsMarketDetail,
});

export const PerpsHistoryScreen = registerAppScreen<
  typeof import('@/screens/PerpsHistory').PerpsHistoryScreen
>({
  loader: () =>
    import('@/screens/PerpsHistory').then(m => ({
      default: m.PerpsHistoryScreen,
    })),
  name: RootNames.PerpsHistory,
});

export const PerpsProHistoryScreen = registerAppScreen<
  typeof import('@/screens/PerpsProHistory').PerpsProHistoryScreen
>({
  loader: () =>
    import('@/screens/PerpsProHistory').then(m => ({
      default: m.PerpsProHistoryScreen,
    })),
  name: RootNames.PerpsProHistory,
});

export const PerpsSearchScreen = registerAppScreen<
  typeof import('@/screens/PerpsSearch').PerpsSearchScreen
>({
  loader: () =>
    import('@/screens/PerpsSearch').then(m => ({
      default: m.PerpsSearchScreen,
    })),
  name: RootNames.PerpsSearch,
});

export const ReceiveAddressListScreen = registerAppScreen<
  typeof import('@/screens/Address/ReceiveAddressListScreen').ReceiveAddressListScreen
>({
  loader: () =>
    import('@/screens/Address/ReceiveAddressListScreen').then(m => ({
      default: m.ReceiveAddressListScreen,
    })),
  name: RootNames.ReceiveAddressList,
});

export const WatchAddressListScreen = registerAppScreen<
  typeof import('@/screens/Address/WatchAddressListScreen').WatchAddressListScreen
>({
  loader: () =>
    import('@/screens/Address/WatchAddressListScreen').then(m => ({
      default: m.WatchAddressListScreen,
    })),
  name: RootNames.WatchAddressList,
});

export const SafeAddressListScreen = registerAppScreen<
  typeof import('@/screens/Address/SafeAddressScreen').SafeAddressListScreen
>({
  loader: () =>
    import('@/screens/Address/SafeAddressScreen').then(m => ({
      default: m.SafeAddressListScreen,
    })),
  name: RootNames.SafeAddressList,
});

export const ImportNewAddressScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportNewAddress').default
>({
  loader: () => import('@/screens/Address/ImportNewAddress'),
  name: RootNames.ImportNewAddress,
});

export const ImportHardwareAddressScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportHardwareAddress').ImportHardwareAddressScreen
>({
  loader: () =>
    import('@/screens/Address/ImportHardwareAddress').then(m => ({
      default: m.ImportHardwareAddressScreen,
    })),
  name: RootNames.ImportHardwareAddress,
});

export const ImportSuccessScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportSuccessScreen').ImportSuccessScreen
>({
  loader: () =>
    import('@/screens/Address/ImportSuccessScreen').then(m => ({
      default: m.ImportSuccessScreen,
    })),
  name: RootNames.ImportSuccess,
});

export const ImportSuccessScreen2024 = registerAppScreen<
  typeof import('@/screens/Address/ImportSuccessScreen2024').ImportSuccessScreen2024
>({
  loader: () =>
    import('@/screens/Address/ImportSuccessScreen2024').then(m => ({
      default: m.ImportSuccessScreen2024,
    })),
  name: RootNames.ImportSuccess2024,
});

export const ImportWatchAddressScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportWatchAddressScreen').ImportWatchAddressScreen
>({
  loader: () =>
    import('@/screens/Address/ImportWatchAddressScreen').then(m => ({
      default: m.ImportWatchAddressScreen,
    })),
  name: RootNames.ImportWatchAddress,
});

export const ImportWatchAddressScreen2024 = registerAppScreen<
  typeof import('@/screens/Address/ImportWatchAddressScreen2024').ImportWatchAddressScreen2024
>({
  loader: () =>
    import('@/screens/Address/ImportWatchAddressScreen2024').then(m => ({
      default: m.ImportWatchAddressScreen2024,
    })),
  name: RootNames.ImportWatchAddress2024,
});

export const ImportMethods = registerAppScreen<
  typeof import('@/screens/Address/ImportMethods').default
>({
  loader: () => import('@/screens/Address/ImportMethods'),
  name: RootNames.ImportMethods,
});

export const ImportSafeAddressScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportSafeAddressScreen').ImportSafeAddressScreen
>({
  loader: () =>
    import('@/screens/Address/ImportSafeAddressScreen').then(m => ({
      default: m.ImportSafeAddressScreen,
    })),
  name: RootNames.ImportSafeAddress,
});

export const ImportSafeAddressScreen2024 = registerAppScreen<
  typeof import('@/screens/Address/ImportSafeAddressScreen2024').ImportSafeAddressScreen2024
>({
  loader: () =>
    import('@/screens/Address/ImportSafeAddressScreen2024').then(m => ({
      default: m.ImportSafeAddressScreen2024,
    })),
  name: RootNames.ImportSafeAddress2024,
});

export const CreateSelectMethod = registerAppScreen<
  typeof import('@/screens/Address/CreateSelectMethod').default
>({
  loader: () => import('@/screens/Address/CreateSelectMethod'),
  name: RootNames.CreateSelectMethod,
});

export const CreateNewAddress = registerAppScreen<
  typeof import('@/screens/Address/CreateNewAddress').default
>({
  loader: () => import('@/screens/Address/CreateNewAddress'),
  name: RootNames.CreateNewAddress,
});

export const SetPassword2024 = registerAppScreen<
  typeof import('@/screens/Address/SetPassword2024').default
>({
  loader: () => import('@/screens/Address/SetPassword2024'),
  name: RootNames.SetPassword2024,
});

export const CreateChooseBackup = registerAppScreen<
  typeof import('@/screens/Address/CreateChooseBackup').default
>({
  loader: () => import('@/screens/Address/CreateChooseBackup'),
  name: RootNames.CreateChooseBackup,
});

export const ImportMoreAddressScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportMoreAddressScreen').ImportMoreAddressScreen
>({
  loader: () =>
    import('@/screens/Address/ImportMoreAddressScreen').then(m => ({
      default: m.ImportMoreAddressScreen,
    })),
  name: RootNames.ImportMoreAddress,
});

export const ImportPrivateKeyScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportPrivateKeyScreen').ImportPrivateKeyScreen
>({
  loader: () =>
    import('@/screens/Address/ImportPrivateKeyScreen').then(m => ({
      default: m.ImportPrivateKeyScreen,
    })),
  name: RootNames.ImportPrivateKey,
});

export const ImportPrivateKeyScreen2024 = registerAppScreen<
  typeof import('@/screens/Address/ImportPrivateKeyScreen2024').ImportPrivateKeyScreen2024
>({
  loader: () =>
    import('@/screens/Address/ImportPrivateKeyScreen2024').then(m => ({
      default: m.ImportPrivateKeyScreen2024,
    })),
  name: RootNames.ImportPrivateKey2024,
});

export const ImportSeedPhraseScreen = registerAppScreen<
  typeof import('@/screens/Address/ImportSeedPhraseScreen').ImportSeedPhraseScreen
>({
  loader: () =>
    import('@/screens/Address/ImportSeedPhraseScreen').then(m => ({
      default: m.ImportSeedPhraseScreen,
    })),
  name: RootNames.ImportMnemonic,
});

export const ImportSeedPhraseScreen2024 = registerAppScreen<
  typeof import('@/screens/Address/ImportSeedPhraseScreen2024').ImportSeedPhraseScreen2024
>({
  loader: () =>
    import('@/screens/Address/ImportSeedPhraseScreen2024').then(m => ({
      default: m.ImportSeedPhraseScreen2024,
    })),
  name: RootNames.ImportMnemonic2024,
});

export const PreCreateSeedPhraseScreen = registerAppScreen<
  typeof import('@/screens/Address/PreCreateSeedPhraseScreen').PreCreateSeedPhraseScreen
>({
  loader: () =>
    import('@/screens/Address/PreCreateSeedPhraseScreen').then(m => ({
      default: m.PreCreateSeedPhraseScreen,
    })),
  name: RootNames.PreCreateMnemonic,
});

export const CreateSeedPhraseRickCheckScreen = registerAppScreen<
  typeof import('@/screens/Address/CreateSeedPhraseRiskCheckScreen').CreateSeedPhraseRickCheckScreen
>({
  loader: () =>
    import('@/screens/Address/CreateSeedPhraseRiskCheckScreen').then(m => ({
      default: m.CreateSeedPhraseRickCheckScreen,
    })),
  name: RootNames.CreateMnemonic,
});

export const AddSeedPhraseScreen = registerAppScreen<
  typeof import('@/screens/Address/AddSeedPhraseScreen/AddSeedPhraseScreen').AddSeedPhraseScreen
>({
  loader: () =>
    import('@/screens/Address/AddSeedPhraseScreen/AddSeedPhraseScreen').then(
      m => ({
        default: m.AddSeedPhraseScreen,
      }),
    ),
  name: RootNames.AddMnemonic,
});

export const CreateSeedPhraseBackupScreen = registerAppScreen<
  typeof import('@/screens/Address/CreateSeedPhraseBackupScreen').CreateSeedPhraseBackupScreen
>({
  loader: () =>
    import('@/screens/Address/CreateSeedPhraseBackupScreen').then(m => ({
      default: m.CreateSeedPhraseBackupScreen,
    })),
  name: RootNames.CreateMnemonicBackup,
});

export const CreateSeedPhraseVerifyScreen = registerAppScreen<
  typeof import('@/screens/Address/CreateSeedPhraseVerifyScreen').CreateSeedPhraseVerifyScreen
>({
  loader: () =>
    import('@/screens/Address/CreateSeedPhraseVerifyScreen').then(m => ({
      default: m.CreateSeedPhraseVerifyScreen,
    })),
  name: RootNames.CreateMnemonicVerify,
});

export const BackupPrivateKeyScreen = registerAppScreen<
  typeof import('@/screens/Address/BackupPrivateKeyScreen').BackupPrivateKeyScreen
>({
  loader: () =>
    import('@/screens/Address/BackupPrivateKeyScreen').then(m => ({
      default: m.BackupPrivateKeyScreen,
    })),
  name: RootNames.BackupPrivateKey,
});

export const RestoreFromCloud = registerAppScreen<
  typeof import('@/screens/RestoreFromCloud/RestoreFromCloud').RestoreFromCloud
>({
  loader: () =>
    import('@/screens/RestoreFromCloud/RestoreFromCloud').then(m => ({
      default: m.RestoreFromCloud,
    })),
  name: RootNames.RestoreFromCloud,
});

export const SyncExtensionPasswordScreen = registerAppScreen<
  typeof import('@/screens/SyncExtension/SyncExtensionPasswordScreen').SyncExtensionPasswordScreen
>({
  loader: () =>
    import('@/screens/SyncExtension/SyncExtensionPasswordScreen').then(m => ({
      default: m.SyncExtensionPasswordScreen,
    })),
  name: RootNames.SyncExtensionPassword,
});

export const SyncExtensionAccountSuccessfulScreen = registerAppScreen<
  typeof import('@/screens/SyncExtension/SyncExtensionAccountSuccessScreen').SyncExtensionAccountSuccessfulScreen
>({
  loader: () =>
    import('@/screens/SyncExtension/SyncExtensionAccountSuccessScreen').then(
      m => ({
        default: m.SyncExtensionAccountSuccessfulScreen,
      }),
    ),
  name: RootNames.SyncExtensionAccountSuccess,
});

export const DappsScreen = registerAppScreen<
  typeof import('@/screens/Dapps/DappsScreen').DappsScreen
>({
  loader: () =>
    import('@/screens/Dapps/DappsScreen').then(m => ({
      default: m.DappsScreen,
    })),
  name: RootNames.Dapps,
});

export const FavoriteDappsScreen = registerAppScreen<
  typeof import('@/screens/Dapps/FavoriteDappsScreen').FavoriteDappsScreen
>({
  loader: () =>
    import('@/screens/Dapps/FavoriteDappsScreen').then(m => ({
      default: m.FavoriteDappsScreen,
    })),
  name: RootNames.FavoriteDapps,
});

export const MultiAddressHomeScreen = registerAppScreen<
  typeof import('@/screens/Home/MultiAddressHome').default
>({
  loader: () => import('@/screens/Home/MultiAddressHome'),
  name: RootNames.Home,
});

export const GetStartedScreen = registerAppScreen<
  typeof import('@/screens/GetStarted/GetStarted').default
>({
  loader: () => import('@/screens/GetStarted/GetStarted'),
  name: RootNames.GetStarted,
});
