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

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    container: {
      // borderRadius: 30,
      // paddingHorizontal: 22,
      // paddingVertical: 16,
      // backgroundColor: colorsTurbo['neutral-bg-2'],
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
      fontSize: 16,
      fontWeight: '700',
      marginLeft: 4,
      // Android adds the font's asymmetric ascent/descent as extra padding, so
      // the glyph ink sits at the bottom of the line box even though the row is
      // centred. Drop that padding and pin the line box (QA 1348).
      includeFontPadding: false,
      lineHeight: 20,
      textAlignVertical: 'center',
    },
    icon: {
      marginLeft: 4,
      transform: [{ rotate: '90deg' }],
    },
  };
});

export function ChainInfo({
  chainEnum,
  style,
  onChange,
  supportChains,
  disabledTips,
  hideMainnetTab,
  hideTestnetTab,
  rightArrowIcon,
  titleStyle,
  excludeChains,
  type,
  account,
}: React.PropsWithChildren<
  RNViewProps & {
    chainEnum?: CHAINS_ENUM;
    onChange?: (chain: CHAINS_ENUM) => void;
    supportChains?: SelectSortedChainProps['supportChains'];
    disabledTips?: SelectSortedChainProps['disabledTips'];
    hideMainnetTab?: SelectSortedChainProps['hideMainnetTab'];
    hideTestnetTab?: SelectSortedChainProps['hideTestnetTab'];
    type: 'to' | 'from';
    excludeChains?: CHAINS_ENUM[];
    rightArrowIcon?: React.ReactNode;
    titleStyle?: StyleProp<TextStyle>;
    account: Account;
  }
>) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const chainItem = useFindChain({
    enum: chainEnum,
  });
  const { t } = useTranslation();

  const modalRef = React.useRef<MODAL_ID>(undefined);

  const removeChainModal = React.useCallback(() => {
    if (modalRef.current) {
      removeGlobalBottomSheetModalTurbo(modalRef.current);
    }
  }, []);

  const createChainModal = React.useCallback(() => {
    modalRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      value: chainEnum,
      onClose: removeChainModal,
      supportChains,
      disabledTips,
      hideMainnetTab,
      hideTestnetTab,
      excludeChains,
      account,
      titleText:
        type === 'from'
          ? t('page.bridge.bridgeFrom')
          : t('page.bridge.bridgeTo'),
      onChange: chain => {
        removeChainModal();
        if (chain === chainEnum) {
          return;
        }
        onChange?.(chain);
      },
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        rootViewType: 'View',
      },
    });
  }, [
    chainEnum,
    removeChainModal,
    supportChains,
    disabledTips,
    hideMainnetTab,
    hideTestnetTab,
    excludeChains,
    account,
    type,
    t,
    onChange,
  ]);

  return (
    <>
      <TouchableOpacity
        style={[styles.container, style]}
        onPress={createChainModal}>
        <View style={styles.left}>
          {chainEnum ? (
            <ChainIconImage
              size={16}
              chainEnum={chainEnum}
              isShowRPCStatus={true}
            />
          ) : null}
          <Text style={[styles.chainName, titleStyle]}>
            {chainItem?.name || t('page.bridge.Select')}
          </Text>
        </View>

        <View>
          {rightArrowIcon ? (
            rightArrowIcon
          ) : (
            <ArrowRightSVG
              width={16}
              height={16}
              style={styles.icon}
              color={colorsTurbo['neutral-foot']}
            />
          )}
        </View>
      </TouchableOpacity>
    </>
  );
}
