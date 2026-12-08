import RcIconArrowRight from '@/assets/icons/approval/edit-arrow-right.svg';
import { TestnetChainLogo } from '@/components/Chain/TestnetChainLogo';
import type { Chain, CHAINS_ENUM } from '@/constant/chains';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import { findChainByEnum } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';

// import { TestnetChainLogo } from '../Chain/TestnetChainLogo';
import { Text } from '@/components/Typography';

interface ChainSelectorProps {
  value: CHAINS_ENUM;
  onChange(value: CHAINS_ENUM): void;
  onAfterOpen?: () => void;
  showRPCStatus?: boolean;
  modalHeight?: number;
  style?: StyleProp<ViewStyle>;
  supportChains?: CHAINS_ENUM[];
  unsupportedChainMode?: 'disabled' | 'hidden';
  disabledTips?: string | ((ctx: { chain: Chain }) => string);
  hideTestnetTab?: boolean;
  hideMainnetTab?: boolean;
  handleStyle?: ViewStyle;
  titleText?: string;
  excludeChains?: CHAINS_ENUM[];
  needAllAddresses?: boolean;
  onClose?: () => void;
  account?: Account | null;
}

export const ChainSelector = ({
  value,
  onChange,
  style,
  onAfterOpen,
  supportChains,
  unsupportedChainMode,
  disabledTips,
  hideTestnetTab = false,
  hideMainnetTab = false,
  onClose,
  excludeChains,
  titleText,
  needAllAddresses,
  account,
}: ChainSelectorProps) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });
  const chainInfo = React.useMemo(() => {
    return findChainByEnum(value);
  }, [value]);

  const { t } = useTranslation();

  const activeSelectChainPopup = () => {
    if (!account) {
      return;
    }
    const id = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      value: value,
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(id);
        onClose?.();
      },
      supportChains,
      unsupportedChainMode,
      disabledTips,
      hideTestnetTab,
      hideMainnetTab,
      excludeChains,
      needAllAddresses,
      titleText: titleText || t('page.component.ChainSelector.title'),
      account,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        rootViewType: 'View',
      },
      onChange: chain => {
        removeGlobalBottomSheetModalTurbo(id);
        onChange?.(chain);
      },
    });
  };

  const handleClickSelector = () => {
    activeSelectChainPopup();
    onAfterOpen?.();
  };

  return (
    <TouchableOpacity
      style={StyleSheet.flatten([styles.wrapper, style])}
      onPress={handleClickSelector}>
      {chainInfo ? (
        <View>
          {chainInfo.isTestnet ? (
            <TestnetChainLogo name={chainInfo.name} style={styles.chainIcon} />
          ) : (
            <Image
              source={{
                uri: chainInfo.logo,
              }}
              style={styles.chainIcon}
            />
          )}
        </View>
      ) : null}
      <Text style={styles.chainText}>
        {findChainByEnum(value)?.name || 'Select Chain'}
      </Text>
      <RcIconArrowRight style={styles.buttonIcon} />
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  chainIcon: {
    width: 24,
    height: 24,
    borderRadius: 24,
    borderCurve: 'continuous',
  },
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    gap: 6,
  },
  chainText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  buttonIcon: {
    transform: [{ rotate: '90deg' }],
  },
}));
