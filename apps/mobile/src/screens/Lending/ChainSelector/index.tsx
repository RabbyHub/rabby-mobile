import { TouchableOpacity, View } from 'react-native';
import { CHAINS_ENUM } from '@/constant/chains';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import {
  MODAL_ID,
  MODAL_NAMES,
} from '@/components/GlobalBottomSheetModal/types';
import ArrowDownSVG from '@/assets/icons/common/arrow-down-cc.svg';
import { useTranslation } from 'react-i18next';
import { apisLending, useSelectedMarket } from '../hooks';
import { CustomMarket, getMarketLogo } from '../config/market';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(({ isLight, colorsTurbo }) => {
  return {
    container: {
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      paddingVertical: 13,
      backgroundColor: colorsTurbo['neutral-bg-5'],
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
      lineHeight: 20,
      fontWeight: '700',
      marginLeft: 9,
    },
    icon: {
      // transform: [{ rotate: '90deg' }],
    },
    iconContainer: {
      width: 26,
      height: 26,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 100,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? 'rgba(0, 0, 0, 0.1)'
        : colorsTurbo['neutral-line'],
    },
  };
});

export function ChainSelector({
  style,
  disable,
}: React.PropsWithChildren<
  RNViewProps & {
    chainEnum?: CHAINS_ENUM;
    onChange?: (chain: CHAINS_ENUM) => void;
    disable?: boolean;
  }
>) {
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const { selectedMarketData, setMarketKey, chainEnum } = useSelectedMarket();
  const modalRef = React.useRef<MODAL_ID>(undefined);

  const removeChainModal = React.useCallback(() => {
    if (modalRef.current) {
      removeGlobalBottomSheetModalTurbo(modalRef.current);
    }
  }, []);
  const setDefaultMarket = React.useCallback(() => {
    apisLending.setLoading(true, { marketKey: CustomMarket.proto_mainnet_v3 });
    removeChainModal();
    setMarketKey?.(CustomMarket.proto_mainnet_v3);
  }, [removeChainModal, setMarketKey]);

  const createChainModal = React.useCallback(() => {
    removeChainModal();
    if (!selectedMarketData?.market) {
      setDefaultMarket();
      return;
    }
    modalRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_LENDING_CHAIN,
      value: selectedMarketData.market,
      titleText: t('page.Lending.selectMarket'),
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        rootViewType: 'View',
        handleStyle: {
          backgroundColor: isLight
            ? colorsTurbo['neutral-bg-0']
            : colorsTurbo['neutral-bg-1'],
        },
      },
      onChange: market => {
        apisLending.setLoading(true, { marketKey: market });
        removeChainModal();
        setMarketKey?.(market);
      },
    });
  }, [
    removeChainModal,
    selectedMarketData?.market,
    t,
    isLight,
    colorsTurbo,
    setDefaultMarket,
    setMarketKey,
  ]);

  return (
    <>
      <TouchableOpacity
        style={[styles.container, style]}
        disabled={disable}
        onPress={createChainModal}>
        <View style={styles.left}>
          <ChainIconImage
            size={24}
            chainEnum={chainEnum}
            isShowRPCStatus={true}
            source={
              selectedMarketData && getMarketLogo(selectedMarketData.market)
            }
          />
          <Text style={[styles.chainName]}>
            {t('page.Lending.marketSlot', {
              market: selectedMarketData?.marketTitle,
            })}
          </Text>
        </View>

        {!disable ? (
          <View style={styles.iconContainer}>
            <ArrowDownSVG
              width={16}
              height={16}
              style={styles.icon}
              color={colorsTurbo['neutral-body']}
            />
          </View>
        ) : null}
      </TouchableOpacity>
    </>
  );
}
