import type { ScrollView } from 'react-native';
import { Keyboard, useWindowDimensions, View } from 'react-native';
import type { AccountSwitcherAopProps } from './hooks';
import { useAccountSceneVisible } from './hooks';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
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
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import type { ITokenItem } from '@/store/tokens';
import {
  withDappAccountSwitcherServices,
  type DappAccountSwitcherServiceInjectedProps,
} from './dappAccountSwitcherServices';
import type { Account } from '@/types/account';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';

export function AccountSwitcherModal({
  forScene,
  token,
  panelLinearGradientProps,
  getAccountDisabledTips,
}: AccountSwitcherAopProps<{
  inScreen?: boolean;
  token?: ITokenItem;
  panelLinearGradientProps?: React.ComponentProps<
    typeof AccountsPanelInModal
  >['linearContainerProps'];
  getAccountDisabledTips?: React.ComponentProps<
    typeof AccountsPanelInModal
  >['getAccountDisabledTips'];
}>) {
  const { isVisible, toggleSceneVisible } = useAccountSceneVisible(forScene);
  const modalRef = useRef<AppBottomSheetModal>(null);
  // Stable, so the effect below runs only on open/close: rerunning it on every
  // render would close the keyboard of a dialog opened over the switcher.
  const sheetModalRefs = useMemo(() => ({ selectAddress: modalRef }), []);
  const { toggleShowSheetModal } = useSheetModals(sheetModalRefs);

  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getModalStyle });

  useLayoutEffect(() => {
    return () => {
      toggleSceneVisible(forScene, false);
    };
  }, [forScene, toggleSceneVisible]);

  const onCancel = useCallback(() => {
    toggleSceneVisible(forScene, false);
  }, [forScene, toggleSceneVisible]);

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

  const snapPoints = useMemo(() => [Math.max(maxHeight, 400)], [maxHeight]);
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollToBottom = useCallback(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      // snapPoints={snapPoints}
      {...makeBottomSheetProps({
        linearGradientType: 'linear',
        colors: colorsTurbo,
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
              />
            </RenderActivityBoundary>
          </View>
        </AutoLockView>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}

const getModalStyle = createGetStylesTurbo(ctx => {
  return {
    handleStyle: {
      backgroundColor: ctx.isLight
        ? ctx.colorsTurbo['neutral-bg-0']
        : ctx.colorsTurbo['neutral-bg-1'],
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

  const { styles, colorsTurbo } = useThemeTurbo({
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

  const snapPoints = useMemo(() => [Math.max(maxHeight, 400)], [maxHeight]);
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollToBottom = useCallback(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        linearGradientType: 'linear',
        colors: colorsTurbo,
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

const getModalInDappWebViewStyle = createGetStylesTurbo(ctx => {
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
      backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
      paddingTop: 10,
      height: 36,
    },
  };
});
