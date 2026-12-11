import { TouchableOpacity } from 'react-native-gesture-handler';
import { navigateDeprecated } from '@/utils/navigation';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { RootNames } from '@/constant/layout';
import WalletSVG from '@/assets2024/icons/common/wallet-cc.svg';
import { apiGlobalModal } from '@/components/GlobalBottomSheetModal/apiGlobalModal';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';

export interface Props {
  type: 'address' | 'watch-address' | 'safe-address';
  /** Called on every press, before the button opens its screen or sheet. */
  onPress?: () => void;
}

const hitSlop = {
  top: 10,
  bottom: 10,
  left: 10,
  right: 10,
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  headerRight: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerRightText: {
    color: colorsTurbo['brand-default'],
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));

export const AddressListScreenButton: React.FC<Props> = ({
  type = 'address',
  onPress: onPressProp,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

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
  return (
    <TouchableOpacity
      style={styles.headerRight}
      hitSlop={hitSlop}
      onPress={onPress}
      {...makeTestIDProps(
        type === 'address' ? E2E_ID.home.addAddressButton : null,
      )}>
      <WalletSVG
        width={22}
        height={22}
        color={colorsTurbo['neutral-title-1']}
      />
    </TouchableOpacity>
  );
};
