import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import type { ComponentProps } from 'react';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ScrollView } from 'react-native';
import { useWindowDimensions, View } from 'react-native';
import { AccountSelectorPopupContent } from './AccountSelectorPopupContent';

export const AccountSelectorPopup: React.FC<{
  visible?: boolean;
  onClose?(): void;
  value?: Account | null;
  onChange?: (a: Account) => void;
  isShowSafeAddressSection?: boolean;
  isShowWatchAddressSection?: boolean;
  title?: React.ReactNode;
  renderRight?: ComponentProps<
    typeof AccountSelectorPopupContent
  >['renderRight'];
  renderNameAddon?: ComponentProps<
    typeof AccountSelectorPopupContent
  >['renderNameAddon'];
  sortAccounts?: ComponentProps<
    typeof AccountSelectorPopupContent
  >['sortAccounts'];
  checkIconPosition?: ComponentProps<
    typeof AccountSelectorPopupContent
  >['checkIconPosition'];
  renderRowTitle?: () => React.ReactNode;
}> = ({
  visible,
  onClose,
  value,
  onChange,
  isShowSafeAddressSection = true,
  isShowWatchAddressSection = true,
  title,
  renderRight,
  renderNameAddon,
  sortAccounts,
  checkIconPosition,
  renderRowTitle,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);

  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle: getModalStyle,
  });

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  const snapPoints = useMemo(() => [Math.max(maxHeight, 400)], [maxHeight]);
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollToBottom = useCallback(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      // snapPoints={snapPoints}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onClose}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}>
      <BottomSheetScrollView ref={scrollViewRef}>
        <AutoLockView style={[styles.container]}>
          <View style={[styles.panelContainer]}>
            <AccountSelectorPopupContent
              scrollToBottom={scrollToBottom}
              value={value}
              onChange={onChange}
              isShowSafeAddressSection={isShowSafeAddressSection}
              isShowWatchAddressSection={isShowWatchAddressSection}
              title={title}
              renderRight={renderRight}
              renderNameAddon={renderNameAddon}
              sortAccounts={sortAccounts}
              checkIconPosition={checkIconPosition}
              renderRowTitle={renderRowTitle}
            />
          </View>
        </AutoLockView>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
};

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
      backgroundColor: ctx.isLight
        ? ctx.colorsTurbo['neutral-bg-0']
        : ctx.colorsTurbo['neutral-bg-1'],
    },
    panelContainer: {
      position: 'relative',
      width: '100%',
    },
  };
});
