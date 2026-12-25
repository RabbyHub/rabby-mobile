import React, { useCallback } from 'react';
import { View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import { AppBottomSheetModal } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { RcArrowRightCC } from '@/assets/icons/common';
import { Text } from '@/components/Typography';
import TouchableView from '@/components/Touchable/TouchableView';
import { BottomSheetSubscreenHeader } from '@/components2024/BottomSheetSubscreen';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { FontWeightEnum } from '@/core/utils/fonts';
import { useWindowDimensions } from '@/core/dimensions';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { type E2ETestID, makeTestIDProps } from '@/utils/makeTestIDProps';

const SHEET_HEIGHT_OFFSET = 120;

export function DevKitsSheet({
  modalRef,
  visible,
  onDismiss,
  title,
  canGoBack,
  onBack,
  children,
}: {
  modalRef: React.RefObject<AppBottomSheetModal | null>;
  visible: boolean;
  onDismiss: () => void;
  title: string;
  canGoBack: boolean;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { height: windowHeight } = useWindowDimensions();
  const snapPoints = React.useMemo(
    () => [Math.max(360, windowHeight - SHEET_HEIGHT_OFFSET)],
    [windowHeight],
  );

  const { onHardwareBackHandler } = useHandleBackPressClosable(
    useCallback(() => {
      if (!visible) {
        return true;
      }
      if (canGoBack) {
        onBack();
      } else {
        onDismiss();
      }
      return false;
    }, [canGoBack, onBack, onDismiss, visible]),
    { autoEffectEnabled: false },
  );
  useFocusEffect(onHardwareBackHandler);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      index={0}
      snapPoints={snapPoints}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onDismiss}
      enableContentPanningGesture
      enablePanDownToClose={!canGoBack}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan">
      <AutoLockView as="View" style={styles.container}>
        <BottomSheetSubscreenHeader
          title={title}
          canGoBack={canGoBack}
          onBack={onBack}
        />
        <View style={styles.body}>{children}</View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}

export function DevKitsListScroll({ children }: React.PropsWithChildren) {
  const { styles } = useTheme2024({ getStyle });
  return (
    <BottomSheetScrollView
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      {children}
    </BottomSheetScrollView>
  );
}

export function DevKitsSubscreenView({ children }: React.PropsWithChildren) {
  const { styles } = useTheme2024({ getStyle });
  return <View style={styles.subscreenView}>{children}</View>;
}

export type DevKitsItemProps = {
  label: string;
  icon?: React.ReactNode;
  rightNode?: React.ReactNode;
  onPress?: () => void | Promise<void>;
  disabled?: boolean;
  visible?: boolean;
  testID?: E2ETestID | null;
  accessibilityLabel?: E2ETestID | null;
  itemIndex?: number;
};

export function DevKitsItem({
  label,
  icon,
  rightNode,
  onPress,
  disabled = false,
  visible = true,
  testID,
  accessibilityLabel,
  itemIndex = 0,
}: DevKitsItemProps) {
  const { styles, colors } = useTheme2024({ getStyle });

  if (!visible) {
    return null;
  }

  return (
    <TouchableView
      {...makeTestIDProps(testID ?? null, accessibilityLabel ?? null)}
      style={[
        styles.settingItem,
        itemIndex > 0 && styles.notFirstOne,
        { opacity: disabled ? 0.6 : 1 },
      ]}
      disabled={disabled || !onPress}
      onPress={() => {
        void onPress?.();
      }}>
      <View style={styles.leftCol}>
        <View style={styles.iconWrapper}>{icon || null}</View>
        <Text style={styles.settingItemLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={styles.rightArea}>
        {rightNode || (
          <RcArrowRightCC
            color={colors['neutral-foot']}
            width={16}
            height={16}
          />
        )}
      </View>
    </TouchableView>
  );
}

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors, isLight }) => ({
    container: {
      flex: 1,
      width: '100%',
      height: '100%',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    body: {
      flex: 1,
      width: '100%',
      overflow: 'hidden',
    },
    listContent: {
      width: '100%',
      paddingHorizontal: 20,
      paddingTop: 0,
      paddingBottom: 42,
    },
    subscreenView: {
      flex: 1,
      width: '100%',
      overflow: 'hidden',
    },
    settingItem: {
      width: '100%',
      height: 60,
      paddingVertical: 0,
      paddingHorizontal: 20,
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      borderRadius: 16,
      borderCurve: 'continuous',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    notFirstOne: {
      marginTop: 12,
    },
    leftCol: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 8,
    },
    iconWrapper: {
      width: 20,
      height: 20,
      marginRight: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingItemLabel: {
      color: colors2024['neutral-title-1'],
      fontSize: 16,
      lineHeight: 20,
      fontFamily: 'SF Pro Rounded',
      fontWeight: FontWeightEnum.bold,
      flex: 1,
    },
    rightArea: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 0,
    },
  }),
);
