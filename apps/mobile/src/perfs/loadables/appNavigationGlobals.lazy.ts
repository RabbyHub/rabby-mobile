import { registerAppScreen } from '@/perfs/apis';

export const DuplicateAddressModal = registerAppScreen<
  typeof import('@/screens/Address/components/DuplicateAddressModal').DuplicateAddressModal
>({
  name: 'DuplicateAddressModal',
  loader: () =>
    import('@/screens/Address/components/DuplicateAddressModal').then(m => ({
      default: m.DuplicateAddressModal,
    })),
});

export const AliasNameEditModal = registerAppScreen<
  typeof import('@/components2024/AliasNameEditModal/AliasNameEditModal').AliasNameEditModal
>({
  name: 'AliasNameEditModal',
  loader: () =>
    import('@/components2024/AliasNameEditModal/AliasNameEditModal').then(
      m => ({
        default: m.AliasNameEditModal,
      }),
    ),
});

export const QrCodeModal = registerAppScreen<
  typeof import('@/components2024/QrCodeModal/QrCodeModal').QrCodeModal
>({
  name: 'QrCodeModal',
  loader: () =>
    import('@/components2024/QrCodeModal/QrCodeModal').then(m => ({
      default: m.QrCodeModal,
    })),
});

export const ApprovalTokenDetailSheetModalStub = registerAppScreen<
  typeof import('@/components/TokenDetailPopup/ApprovalTokenDetailSheetModalStub').default
>({
  name: 'ApprovalTokenDetailSheetModalStub',
  loader: () =>
    import('@/components/TokenDetailPopup/ApprovalTokenDetailSheetModalStub'),
});

export const BottomSheetBrowser = registerAppScreen<
  typeof import('@/screens/Browser/BottomSheetBrowser').BottomSheetBrowser
>({
  name: 'BottomSheetBrowser',
  loader: () =>
    import('@/screens/Browser/BottomSheetBrowser').then(m => ({
      default: m.BottomSheetBrowser,
    })),
});

export const BrowserManagePopup = registerAppScreen<
  typeof import('@/screens/Browser/BottomSheetBrowser').BrowserManagePopup
>({
  name: 'BrowserManagePopup',
  loader: () =>
    import('@/screens/Browser/BottomSheetBrowser').then(m => ({
      default: m.BrowserManagePopup,
    })),
});

export const BrowserHistoryPopup = registerAppScreen<
  typeof import('@/screens/Browser/BrowserHistoryLayer/BrowserHistoryPopup').BrowserHistoryPopup
>({
  name: 'BrowserHistoryPopup',
  loader: () =>
    import('@/screens/Browser/BrowserHistoryLayer/BrowserHistoryPopup').then(
      m => ({
        default: m.BrowserHistoryPopup,
      }),
    ),
});

export const BrowserFavoritePopup = registerAppScreen<
  typeof import('@/screens/Browser/BottomSheetBrowser').BrowserFavoritePopup
>({
  name: 'BrowserFavoritePopup',
  loader: () =>
    import('@/screens/Browser/BottomSheetBrowser').then(m => ({
      default: m.BrowserFavoritePopup,
    })),
});

export const BottomSheetDappInfoPopup = registerAppScreen<
  typeof import('@/screens/Browser/BottomSheetBrowser').BottomSheetDappInfoPopup
>({
  name: 'BottomSheetDappInfoPopup',
  loader: () =>
    import('@/screens/Browser/BottomSheetBrowser').then(m => ({
      default: m.BottomSheetDappInfoPopup,
    })),
});

export const ScreenshotFeedbackSubmitModal = registerAppScreen<
  typeof import('@/components/Screenshot/SubmitFeedback/SubmitModal').ScreenshotFeedbackSubmitModal
>({
  name: 'ScreenshotFeedbackSubmitModal',
  loader: () =>
    import('@/components/Screenshot/SubmitFeedback/SubmitModal').then(m => ({
      default: m.ScreenshotFeedbackSubmitModal,
    })),
});

export const ToggleCollateralModal = registerAppScreen<
  typeof import('@/screens/Lending/modals/ToggleCollateralModal').ToggleCollateralModal
>({
  name: 'ToggleCollateralModal',
  loader: () =>
    import('@/screens/Lending/modals/ToggleCollateralModal').then(m => ({
      default: m.ToggleCollateralModal,
    })),
});

export const GlobalSecurityTipStubModal = registerAppScreen<
  typeof import('@/components/Security/SecurityTipStubModal').default
>({
  name: 'GlobalSecurityTipStubModal',
  loader: () => import('@/components/Security/SecurityTipStubModal'),
});

export const UpgradePromptModal = registerAppScreen<
  typeof import('@/components/Upgrade/UpgradePromptModal').UpgradePromptModal
>({
  name: 'UpgradePromptModal',
  loader: () =>
    import('@/components/Upgrade/UpgradePromptModal').then(m => ({
      default: m.UpgradePromptModal,
    })),
});

export const BackgroundSecureBlurView = registerAppScreen<
  typeof import('@/components/customized/BlurViews').BackgroundSecureBlurView
>({
  name: 'BackgroundSecureBlurView',
  loader: () =>
    import('@/components/customized/BlurViews').then(m => ({
      default: m.BackgroundSecureBlurView,
    })),
});

export const FloatingDiagnosticsPanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingDiagnosticsPanel').FloatingDiagnosticsPanel
>({
  name: 'FloatingDiagnosticsPanel',
  loader: () =>
    import('@/screens/Settings/components/FloatingDiagnosticsPanel').then(
      m => ({
        default: m.FloatingDiagnosticsPanel,
      }),
    ),
});

export const FloatingDbSyncSummaryPanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingDbSyncSummaryPanel').FloatingDbSyncSummaryPanel
>({
  name: 'FloatingDbSyncSummaryPanel',
  loader: () =>
    import('@/screens/Settings/components/FloatingDbSyncSummaryPanel').then(
      m => ({
        default: m.FloatingDbSyncSummaryPanel,
      }),
    ),
});

export const FloatingGestureResiduePanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingGestureResiduePanel').FloatingGestureResiduePanel
>({
  name: 'FloatingGestureResiduePanel',
  loader: () =>
    import('@/screens/Settings/components/FloatingGestureResiduePanel').then(
      m => ({
        default: m.FloatingGestureResiduePanel,
      }),
    ),
});

export const FloatingKeyringRuntimePanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingKeyringRuntimePanel').FloatingKeyringRuntimePanel
>({
  name: 'FloatingKeyringRuntimePanel',
  loader: () =>
    import('@/screens/Settings/components/FloatingKeyringRuntimePanel').then(
      m => ({
        default: m.FloatingKeyringRuntimePanel,
      }),
    ),
});

export const FloatingOpenApiSummaryPanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingOpenApiSummaryPanel').FloatingOpenApiSummaryPanel
>({
  name: 'FloatingOpenApiSummaryPanel',
  loader: () =>
    import('@/screens/Settings/components/FloatingOpenApiSummaryPanel').then(
      m => ({
        default: m.FloatingOpenApiSummaryPanel,
      }),
    ),
});

export const FloatingStartupTaskSummaryPanel = registerAppScreen<
  typeof import('@/screens/Settings/components/FloatingStartupTaskSummaryPanel').FloatingStartupTaskSummaryPanel
>({
  name: 'FloatingStartupTaskSummaryPanel',
  loader: () =>
    import(
      '@/screens/Settings/components/FloatingStartupTaskSummaryPanel'
    ).then(m => ({
      default: m.FloatingStartupTaskSummaryPanel,
    })),
});

export const WideScreenDebugPanel = registerAppScreen<
  typeof import('@/components/Debug/WideScreenDebugPanel').WideScreenDebugPanel
>({
  name: 'WideScreenDebugPanel',
  loader: () =>
    import('@/components/Debug/WideScreenDebugPanel').then(m => ({
      default: m.WideScreenDebugPanel,
    })),
});

export const EntryFreezeSlowToastHost = registerAppScreen<
  typeof import('@/components2024/EntryFreezeSlowToast').EntryFreezeSlowToastHost
>({
  name: 'EntryFreezeSlowToastHost',
  loader: () =>
    import('@/components2024/EntryFreezeSlowToast').then(m => ({
      default: m.EntryFreezeSlowToastHost,
    })),
});

export const GlobalMiniApproval = registerAppScreen<
  typeof import('@/components/Approval/components/MiniSignTx/GlobalMiniApproval').GlobalMiniApproval
>({
  name: 'GlobalMiniApproval',
  loader: () =>
    import(
      '@/components/Approval/components/MiniSignTx/GlobalMiniApproval'
    ).then(m => ({
      default: m.GlobalMiniApproval,
    })),
});

export const GlobalMiniSignTypedDataPortal = registerAppScreen<
  typeof import('@/components/Approval/components/MiniSignTypedData/GlobalMiniSignTypedDataPortal').GlobalMiniSignTypedDataPortal
>({
  name: 'GlobalMiniSignTypedDataPortal',
  loader: () =>
    import(
      '@/components/Approval/components/MiniSignTypedData/GlobalMiniSignTypedDataPortal'
    ).then(m => ({
      default: m.GlobalMiniSignTypedDataPortal,
    })),
});

export const GlobalTipsPopup = registerAppScreen<
  typeof import('@/components2024/GlobalTipsPopup').GlobalTipsPopup
>({
  name: 'GlobalTipsPopup',
  loader: () =>
    import('@/components2024/GlobalTipsPopup').then(m => ({
      default: m.GlobalTipsPopup,
    })),
});

export const GlobalSignerPortal = registerAppScreen<
  typeof import('@/components2024/MiniSignV2/components/GlobalSignerPortal').GlobalSignerPortal
>({
  name: 'GlobalSignerPortal',
  loader: () =>
    import('@/components2024/MiniSignV2/components/GlobalSignerPortal').then(
      m => ({
        default: m.GlobalSignerPortal,
      }),
    ),
});

export const WalletConnectModalHost = registerAppScreen<
  typeof import('@/components2024/WalletConnect/WalletConnectModalHost').WalletConnectModalHost
>({
  name: 'WalletConnectModalHost',
  loader: () =>
    import('@/components2024/WalletConnect/WalletConnectModalHost').then(m => ({
      default: m.WalletConnectModalHost,
    })),
});
