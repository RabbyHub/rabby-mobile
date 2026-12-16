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
