import type { StyleProp, TextStyle } from 'react-native';
import { TouchableOpacity, View } from 'react-native';
import type { CHAINS_ENUM } from '@/constant/chains';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import type { SelectSortedChainProps } from '@/components2024/SelectChainWithSummary';
import { useFindChain } from '@/hooks/useFindChain';
import React from 'react';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import type { MODAL_ID } from '@/components/GlobalBottomSheetModal/types';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import ArrowRightSVG from '@/assets2024/icons/common/arrow-right-cc.svg';
import { useTranslation } from 'react-i18next';
import type { Account } from '@/core/startupServices/preference';
import { Text } from '@/components/Typography';
import { useNavigation } from '@react-navigation/native';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    container: {
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      paddingVertical: 16,
      backgroundColor: colorsTurbo['neutral-bg-2'],
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    chainName: {
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      fontWeight: '700',
      marginLeft: 9,
    },
    icon: {
      transform: [{ rotate: '90deg' }],
    },
    disabled: {
      opacity: 0.3,
    },
  };
});

export function ChainInfo2024({
  chainEnum,
  style,
  onChange,
  supportChains,
  unsupportedChainMode,
  disabledTips,
  hideMainnetTab,
  hideTestnetTab,
  rightArrowIcon,
  titleStyle,
  account,
  disabled,
}: React.PropsWithChildren<
  RNViewProps & {
    chainEnum?: CHAINS_ENUM;
    onChange?: (chain: CHAINS_ENUM) => void;
    supportChains?: SelectSortedChainProps['supportChains'];
    unsupportedChainMode?: SelectSortedChainProps['unsupportedChainMode'];
    disabledTips?: SelectSortedChainProps['disabledTips'];
    hideMainnetTab?: SelectSortedChainProps['hideMainnetTab'];
    hideTestnetTab?: SelectSortedChainProps['hideTestnetTab'];
    rightArrowIcon?: React.ReactNode;
    titleStyle?: StyleProp<TextStyle>;
    account: Account;
    disabled?: boolean;
  }
>) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const chainItem = useFindChain({
    enum: chainEnum,
  });

  const modalRef = React.useRef<MODAL_ID>(undefined);
  const navigation = useNavigation();
  const accountIdentity = JSON.stringify([
    account?.type,
    account?.address?.toLowerCase(),
    account?.brandName,
  ]);
  const latestPropsRef = React.useRef({
    accountIdentity,
    chainEnum,
    disabled,
    onChange,
  });
  latestPropsRef.current = { accountIdentity, chainEnum, disabled, onChange };

  React.useEffect(
    () => () => {
      modalRef.current = undefined;
    },
    [],
  );

  const removeChainModal = React.useCallback(() => {
    if (modalRef.current) {
      removeGlobalBottomSheetModalTurbo(modalRef.current);
    }
  }, []);

  const createChainModal = React.useCallback(() => {
    removeChainModal();
    const openedFor = latestPropsRef.current;
    let closing = false;
    let selectedChain: CHAINS_ENUM | undefined;
    const close = () => {
      if (modalRef.current !== modalId || closing) {
        return;
      }
      closing = true;
      removeGlobalBottomSheetModalTurbo(modalId, { waitForDismiss: true });
    };
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      account,
      value: chainEnum,
      onClose: close,
      supportChains,
      unsupportedChainMode,
      disabledTips,
      hideMainnetTab,
      hideTestnetTab,
      titleText: t('page.swap.selectChainModalTitle'),
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        rootViewType: 'View',
        onDismiss: () => {
          if (modalRef.current !== modalId) {
            return;
          }
          modalRef.current = undefined;
          const latest = latestPropsRef.current;
          // A new account/chain intent can arrive while native close is running.
          if (
            selectedChain &&
            navigation.isFocused() &&
            !openedFor.disabled &&
            !latest.disabled &&
            latest.accountIdentity === openedFor.accountIdentity &&
            latest.chainEnum === openedFor.chainEnum
          ) {
            latest.onChange?.(selectedChain);
          }
        },
      },
      onChange: chain => {
        if (modalRef.current !== modalId || closing) {
          return;
        }
        selectedChain = chain;
        // Keep the sheet mounted through its native close animation before
        // switching chain, which can invalidate a large portion of the form.
        close();
      },
    });
    modalRef.current = modalId;
  }, [
    account,
    chainEnum,
    removeChainModal,
    supportChains,
    unsupportedChainMode,
    disabledTips,
    hideMainnetTab,
    hideTestnetTab,
    t,
    navigation,
  ]);

  return (
    <>
      <TouchableOpacity
        style={[styles.container, style]}
        disabled={disabled}
        onPress={createChainModal}>
        <View style={[styles.left, disabled && styles.disabled]}>
          <ChainIconImage
            size={24}
            chainEnum={chainEnum}
            isShowRPCStatus={true}
          />
          <Text style={[styles.chainName, titleStyle]}>{chainItem?.name}</Text>
        </View>

        <View>
          {rightArrowIcon ? (
            rightArrowIcon
          ) : (
            <ArrowRightSVG
              style={[styles.icon, disabled && styles.disabled]}
              color={colorsTurbo['neutral-title-1']}
            />
          )}
        </View>
      </TouchableOpacity>
    </>
  );
}
