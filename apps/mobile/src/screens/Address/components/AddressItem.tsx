import { KeyringAccountWithAlias } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import MoreSVG from '@/assets2024/icons/common/more-cc.svg';
import RcIconCorrectCC from '@/components/AccountSwitcher/icons/correct-cc.svg';
import React, { useCallback, useMemo, useRef } from 'react';
import {
  GestureResponderEvent,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { trigger } from 'react-native-haptic-feedback';
import { AddressItemContextMenu } from './AddressItemContextMenu';
import { AddressItemInner2024 } from './AddressItemInner2024';
import { AddressItemShadowView } from './AddressItemShadowView';
import { isTabsSwiping } from './MultiAssets/hooks';
import { navigateToHomeWithAccount } from '@/hooks/homeNavigation';

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  root: {
    overflow: 'hidden',
  },
  itemContainer: {
    position: 'relative',
  },
  shadowWithManageButton: {
    borderRadius: 16,
    borderCurve: 'continuous',
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.02,
        shadowRadius: 11.9,
      },
      default: {},
    }),
  },
  manageButton: {
    position: 'absolute',
    top: 22,
    right: 14,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  selectedCheckIcon: {
    position: 'absolute',
    top: 28,
    right: 16,
    zIndex: 1,
  },
  selectedCheckIconWithManage: {
    right: 56,
  },
  itemWithSelectedCheck: {
    // 无管理按钮时避开勾选图标；有管理按钮时配合 rootItemWithInlineArrow 的 marginRight(36) 共留白 88
    paddingRight: 52,
  },
  shadow: {
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    borderColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-5'],
  },
  rootPressing: {
    borderColor: colors2024['brand-light-2'],
    backgroundColor: colors2024['brand-light-1'],
  },
}));

const LONG_PRESS_DELAY_MS = 200;

type ResponderEventWithDispatchConfig = GestureResponderEvent & {
  dispatchConfig?: {
    registrationName?: string;
    phasedRegistrationNames?: {
      bubbled?: string;
    };
  };
};

function isResponderMoveEvent(event?: GestureResponderEvent) {
  return (
    (event as ResponderEventWithDispatchConfig | undefined)?.dispatchConfig
      ?.registrationName === 'onResponderMove'
  );
}

function isNonTouchClickEvent(event?: GestureResponderEvent) {
  const dispatchConfig = (event as ResponderEventWithDispatchConfig | undefined)
    ?.dispatchConfig;
  return (
    dispatchConfig?.registrationName === 'onClick' ||
    dispatchConfig?.phasedRegistrationNames?.bubbled === 'onClick'
  );
}

function useLongPressGuard(delayMs = LONG_PRESS_DELAY_MS) {
  const pressInAtRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const pressTokenRef = useRef(0);

  const onPressIn = useCallback((event?: GestureResponderEvent) => {
    if (isResponderMoveEvent(event)) {
      if (pressInAtRef.current === null) {
        pressInAtRef.current = Date.now();
      }
      return;
    }

    pressTokenRef.current += 1;
    pressInAtRef.current = Date.now();
    longPressedRef.current = false;
  }, []);

  const onLongPress = useCallback(() => {
    longPressedRef.current = true;
  }, []);

  const onPressOut = useCallback((event?: GestureResponderEvent) => {
    // Moving outside PressRect does not end the touch; preserve the initial
    // press-down timestamp so re-entering and releasing still checks full hold time.
    if (isResponderMoveEvent(event)) {
      return;
    }

    const tokenAtPressOut = pressTokenRef.current;
    Promise.resolve().then(() => {
      if (pressTokenRef.current === tokenAtPressOut) {
        pressInAtRef.current = null;
        longPressedRef.current = false;
      }
    });
  }, []);

  const shouldBlockPress = useCallback(
    (event?: GestureResponderEvent) => {
      const pressInAt = pressInAtRef.current;
      const wasLongPressed = longPressedRef.current;
      pressInAtRef.current = null;
      longPressedRef.current = false;

      if (isNonTouchClickEvent(event)) {
        return false;
      }

      if (wasLongPressed) {
        return true;
      }

      return pressInAt !== null && Date.now() - pressInAt >= delayMs;
    },
    [delayMs],
  );

  return useMemo(
    () => ({
      onPressIn,
      onLongPress,
      onPressOut,
      shouldBlockPress,
    }),
    [onLongPress, onPressIn, onPressOut, shouldBlockPress],
  );
}

interface AddressItemProps {
  account: KeyringAccountWithAlias;
  changePercent?: string;
  isLoss?: boolean;
  style?: StyleProp<ViewStyle>;
  isScrolling?: boolean;
  disableMenu?: boolean;
  onSelect?: () => void;
  useLongPressing?: boolean;
  handleGoDetail?: () => void;
  onManage?: () => void;
  manageAccessibilityLabel?: string;
  showMarkIfNewlyAdded?: React.ComponentProps<
    typeof AddressItemInner2024
  >['showMarkIfNewlyAdded'];
  disableNavigate?: boolean;
  isShowBackupBadge?: boolean;
  isSelected?: boolean;
  hiddenArrow?: boolean;
}
export const AddressItemEntry = (props: AddressItemProps) => {
  const {
    account,
    onSelect,
    changePercent,
    isLoss,
    disableMenu,
    isScrolling,
    useLongPressing,
    handleGoDetail,
    onManage,
    manageAccessibilityLabel,
    showMarkIfNewlyAdded,
    disableNavigate,
    isShowBackupBadge = false,
    isSelected = false,
    hiddenArrow = false,
  } = props;
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [isPressing, setIsPressing] = React.useState(false);
  const rowPressGuard = useLongPressGuard();
  const managePressGuard = useLongPressGuard();

  const onDetail = useCallback(
    (event?: GestureResponderEvent) => {
      if (rowPressGuard.shouldBlockPress(event) || isTabsSwiping.value) {
        return;
      }
      trigger('impactLight', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
      onSelect?.();
      handleGoDetail?.();
      if (!disableNavigate) {
        navigateToHomeWithAccount(account);
      }
    },
    [rowPressGuard, onSelect, handleGoDetail, disableNavigate, account],
  );

  const handleManagePress = useCallback(
    (event?: GestureResponderEvent) => {
      if (managePressGuard.shouldBlockPress(event)) {
        return;
      }
      onManage?.();
    },
    [managePressGuard, onManage],
  );

  const children = (
    <AddressItemShadowView
      style={[
        styles.shadow,
        onManage && styles.shadowWithManageButton,
        isPressing && styles.rootPressing,
      ]}>
      <View style={styles.itemContainer}>
        <TouchableOpacity
          activeOpacity={1}
          onPressIn={event => {
            rowPressGuard.onPressIn(event);
            !useLongPressing && setIsPressing(true);
          }}
          onPressOut={event => {
            rowPressGuard.onPressOut(event);
            setIsPressing(false);
          }}
          style={StyleSheet.flatten([styles.root, props.style])}
          delayLongPress={LONG_PRESS_DELAY_MS} // long press delay
          onPress={onDetail}
          onLongPress={() => {
            rowPressGuard.onLongPress();
            useLongPressing && setIsPressing(true);
            trigger('impactLight', {
              enableVibrateFallback: true,
              ignoreAndroidSystemSettings: false,
            });
          }}>
          <AddressItemInner2024
            style={isSelected ? styles.itemWithSelectedCheck : undefined}
            inlineArrow={Boolean(onManage)}
            hiddenArrow={hiddenArrow}
            isPressing={isPressing}
            account={account}
            changePercent={changePercent}
            isLoss={isLoss}
            showMarkIfNewlyAdded={showMarkIfNewlyAdded}
            isShowBackupBadge={isShowBackupBadge}
          />
        </TouchableOpacity>
        {isSelected ? (
          <View
            pointerEvents="none"
            testID="address-item-selected-check"
            style={[
              styles.selectedCheckIcon,
              onManage && styles.selectedCheckIconWithManage,
            ]}>
            <RcIconCorrectCC
              color={colors2024['green-default']}
              width={18}
              height={18}
            />
          </View>
        ) : null}
        {onManage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={manageAccessibilityLabel}
            delayLongPress={LONG_PRESS_DELAY_MS}
            onPressIn={managePressGuard.onPressIn}
            onPressOut={managePressGuard.onPressOut}
            onLongPress={managePressGuard.onLongPress}
            onPress={handleManagePress}
            hitSlop={9}
            style={styles.manageButton}>
            <MoreSVG
              width={18}
              height={18}
              color={colors2024['neutral-title-1']}
            />
          </Pressable>
        ) : null}
      </View>
    </AddressItemShadowView>
  );
  if (disableMenu || isScrolling) {
    return children;
  }
  return (
    <AddressItemContextMenu
      account={account}
      preViewBorderRadius={16}
      actions={['copy', 'pin', 'edit', 'delete']}>
      {children}
    </AddressItemContextMenu>
  );
};
