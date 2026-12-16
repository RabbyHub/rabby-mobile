import { TouchableOpacity } from 'react-native-gesture-handler';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { GlassSurface, hasGlass } from '@/components2024/GlassSurface';
import { navigateDeprecated } from '@/utils/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { RootNames } from '@/constant/layout';
import WalletSVG from '@/assets2024/icons/common/wallet-cc.svg';
import { apiGlobalModal } from '@/components2024/GlobalBottomSheetModal/apiGlobalModal';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';

export interface Props {
  type: 'address' | 'watch-address' | 'safe-address';
  /** 仅在 iOS 26+ 支持液态玻璃时启用圆形毛玻璃效果；Android 与 iOS < 26 保持现状 */
  glass?: boolean;
  /** Called on every press, before the button opens its screen or sheet. */
  onPress?: () => void;
}

const hitSlop = {
  top: 10,
  bottom: 10,
  left: 10,
  right: 10,
};

const getStyle = createGetStyles2024(() => ({
  headerRight: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  glass: {
    borderRadius: 22,
    flexShrink: 0,
  },
  headerRightGlass: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

export const AddressListScreenButton: React.FC<Props> = ({
  type = 'address',
  glass = false,
  onPress: onPressProp,
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const useGlass = Boolean(glass && hasGlass);

  const onPress = React.useCallback(() => {
    onPressProp?.();
    switch (type) {
      case 'address':
        apiGlobalModal.showAddSelectMethodModal();
        break;
      case 'watch-address':
        navigateDeprecated(RootNames.StackAddress, {
          screen: RootNames.ImportWatchAddress2024,
        });
        break;
      case 'safe-address':
        navigateDeprecated(RootNames.StackAddress, {
          screen: RootNames.ImportSafeAddress2024,
        });
        break;
      default:
      // NOTHING
    }
  }, [onPressProp, type]);
  const icon = (
    <WalletSVG width={22} height={22} color={colors2024['neutral-title-1']} />
  );
  const testIDProps = makeTestIDProps(
    type === 'address' ? E2E_ID.home.addAddressButton : null,
  );

  if (useGlass) {
    return (
      <GlassSurface style={styles.glass}>
        <CustomTouchableOpacity
          accessibilityRole="button"
          style={styles.headerRightGlass}
          onPress={onPress}
          {...testIDProps}>
          {icon}
        </CustomTouchableOpacity>
      </GlassSurface>
    );
  }

  return (
    <TouchableOpacity
      style={styles.headerRight}
      hitSlop={hitSlop}
      onPress={onPress}
      {...testIDProps}>
      {icon}
    </TouchableOpacity>
  );
};
