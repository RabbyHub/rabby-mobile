import type { ScrollView } from 'react-native';
import { Keyboard, useWindowDimensions, View } from 'react-native';
import type { AccountSwitcherAopProps } from './hooks';
import { useAccountSceneVisible } from './hooks';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { AccountsPanelInModal } from './AccountsPanel';
import AutoLockView from '../AutoLockView';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { DappInfo } from '@/core/services/dappService';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { useSheetModals } from '@/hooks/useSheetModal';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React from 'react';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import type { ITokenItem } from '@/store/tokens';
import {
  withDappAccountSwitcherServices,
  type DappAccountSwitcherServiceInjectedProps,
} from './dappAccountSwitcherServices';
import type { Account } from '@/types/account';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { useEnsurePinnedAddressesHydrated } from '@/hooks/useEnsurePinnedAddressesHydrated';

export function AccountSwitcherModal({
  forScene,
  token,
  panelLinearGradientProps,
  getAccountDisabledTips,
  title,
}: AccountSwitcherAopProps<{
  inScreen?: boolean;
  token?: ITokenItem;
  panelLinearGradientProps?: React.ComponentProps<
    typeof AccountsPanelInModal
  >['linearContainerProps'];
  getAccountDisabledTips?: React.ComponentProps<
    typeof AccountsPanelInModal
  >['getAccountDisabledTips'];
  title?: string;
}>) {
  const { isVisible, toggleSceneVisible } = useAccountSceneVisible(forScene);
  const modalRef = useRef<AppBottomSheetModal>(null);
  // Stable, so the effect below runs only on open/close: rerunning it on every
  // render would close the keyboard of a dialog opened over the switcher.
  const sheetModalRefs = useMemo(() => ({ selectAddress: modalRef }), []);
  const { toggleShowSheetModal } = useSheetModals(sheetModalRefs);

  const { styles, colors2024, isLight } = useTheme2024({
    getStyle: getModalStyle,
  });

  useLayoutEffect(() => {
    return () => {
      toggleSceneVisible(forScene, false);
    };
  }, [forScene, toggleSceneVisible]);

  const onCancel = useCallback(() => {
    toggleSceneVisible(forScene, false);
  }, [forScene, toggleSceneVisible]);

  useEnsurePinnedAddressesHydrated(!!isVisible);
  useEffect(() => {
    if (isVisible) {
      Keyboard.dismiss();
    }
    toggleShowSheetModal('selectAddress', isVisible || 'destroy');
  }, [isVisible, toggleShowSheetModal]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollToBottom = useCallback(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      // snapPoints={snapPoints}
      {...makeBottomSheetProps({
        linearGradientType: isLight ? 'bg0' : 'bg1',
        colors: colors2024,
      })}
      handleStyle={styles.handleStyle}
      onDismiss={onCancel}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}>
      <BottomSheetScrollView ref={scrollViewRef}>
        <AutoLockView style={[styles.container]}>
          <View style={[styles.panelContainer]}>
            <RenderActivityBoundary
              active={!!isVisible}
              label={`account-switcher-modal-${forScene}`}>
              <AccountsPanelInModal
                linearContainerProps={panelLinearGradientProps}
                forScene={forScene}
                scrollToBottom={scrollToBottom}
                token={token}
                getAccountDisabledTips={getAccountDisabledTips}
                title={title}
              />
            </RenderActivityBoundary>
          </View>
        </AutoLockView>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}

const getModalStyle = createGetStyles2024(ctx => {
  return {
    handleStyle: {
      backgroundColor: ctx.isLight
        ? ctx.colors2024['neutral-bg-0']
        : ctx.colors2024['neutral-bg-1'],
      paddingTop: 10,
      height: 36,
    },
    container: {
      height: '100%',
      minHeight: 364,
    },
    panelContainer: {
      position: 'relative',
      width: '100%',
    },
  };
});

type AccountSwitcherModalInDappWebViewProps = {
  // activeDapp: DappInfo | null;
  activeDappId?: DappInfo['origin'];
  /** @deprecated */
  forScene?: AccountSwitcherAopProps['forScene'];
  __IS_IN_SHEET_MODAL__?: boolean;
};

function AccountSwitcherModalInDappWebViewImpl({
  activeDappId,
  __IS_IN_SHEET_MODAL__ = false,
  coreServices,
}: AccountSwitcherModalInDappWebViewProps &
  DappAccountSwitcherServiceInjectedProps) {
  const { isVisible, toggleSceneVisible } = useAccountSceneVisible(
    '@ActiveDappWebViewModal',
  );
  const modalRef = useRef<AppBottomSheetModal>(null);
  // stable for the same reason as in AccountSwitcherModal
  const sheetModalRefs = useMemo(() => ({ selectAddress: modalRef }), []);
  const { toggleShowSheetModal } = useSheetModals(sheetModalRefs);

  const { styles, colors2024 } = useTheme2024({
    getStyle: getModalInDappWebViewStyle,
  });

  useLayoutEffect(() => {
    return () => {
      toggleSceneVisible('@ActiveDappWebViewModal', false);
    };
  }, [toggleSceneVisible]);

  const setDappCurrentAccount = useCallback(
    (id: DappInfo['origin'], currentAccount: Account) => {
      if (!coreServices.dappService.getDapp(id)) {
        throw new Error('dapp not found');
      }

      coreServices.dappService.patchDapps({
        [id]: {
          currentAccount,
        },
      });
    },
    [coreServices.dappService],
  );

  const onCancel = useCallback(() => {
    toggleSceneVisible('@ActiveDappWebViewModal', false);
  }, [toggleSceneVisible]);

  useEnsurePinnedAddressesHydrated(!!isVisible);
  useEffect(() => {
    if (isVisible) {
      Keyboard.dismiss();
    }
    toggleShowSheetModal('selectAddress', isVisible || 'destroy');
  }, [isVisible, toggleShowSheetModal]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollToBottom = useCallback(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        linearGradientType: 'linear',
        colors: colors2024,
      })}
      handleStyle={styles.handleStyle}
      onDismiss={onCancel}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}>
      <BottomSheetScrollView ref={scrollViewRef}>
        <AutoLockView style={[styles.container]}>
          <View style={[styles.panelContainer]}>
            <RenderActivityBoundary
              active={!!isVisible}
              label="account-switcher-modal-active-dapp">
              <AccountsPanelInModal
                allowNullCurrentAccount={false}
                forScene={'@ActiveDappWebViewModal'}
                onSwitchSceneAccount={async ctx => {
                  if (!activeDappId) {
                    return;
                  }
                  setDappCurrentAccount(activeDappId, ctx.sceneAccount);
                  await ctx.switchAction();
                }}
                scrollToBottom={scrollToBottom}
              />
            </RenderActivityBoundary>
          </View>
        </AutoLockView>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}

export const AccountSwitcherModalInDappWebView =
  withDappAccountSwitcherServices(AccountSwitcherModalInDappWebViewImpl);

const getModalInDappWebViewStyle = createGetStyles2024(ctx => {
  return {
    container: {
      height: '100%',
      minHeight: 364,
    },
    panelContainer: {
      position: 'relative',
      width: '100%',
    },
    bgMask: {
      position: 'absolute',
      width: '100%',
      height: '100%',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.60)',
    },
    handleStyle: {
      backgroundColor: ctx.colors2024['neutral-bg-2'],
      paddingTop: 10,
      height: 36,
    },
  };
});
