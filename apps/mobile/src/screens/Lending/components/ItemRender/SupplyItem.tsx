import React, { useCallback, useMemo } from 'react';

import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo, makeTriangleStyle } from '@/utils/styles';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';

import TokenIcon from '../TokenIcon';
import IsolatedTag from '../IsolatedTag';
import { useLendingSummary, useSelectedMarket } from '../../hooks';
import { CollateralSwitch } from '../CollateralSwitch';
import { formatApy, formatListNetWorth } from '../../utils/format';
import { useToggleCollateralModal } from '../../modals/ToggleCollateralModal';
import { formatTokenAmount } from '@/utils/number';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import wrapperToken from '../../config/wrapperToken';
import { Text } from '@/components/Typography';
import { colord } from 'colord';
import { openLendingActionPopup } from '../../utils/actionPopup';
import { PositionTokenSelector } from './PositionTokenSelector';
import type {
  BasicPositionTokenOption,
  PositionTokenOption,
} from '../../utils/positionTokenSelector';

interface SupplyItemProps extends RNViewProps {
  underlyingAsset: string;
  activeUnderlyingAsset: string;
  tokenOptions?: PositionTokenOption[];
  onChangeActiveUnderlyingAsset: (underlyingAsset: string) => void;
}

const SupplyItem: React.FC<SupplyItemProps> = ({
  underlyingAsset,
  activeUnderlyingAsset,
  tokenOptions,
  onChangeActiveUnderlyingAsset,
  style,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { t } = useTranslation();
  const { iUserSummary: userSummary, getTargetReserve } = useLendingSummary();
  const { openCollateralChange } = useToggleCollateralModal();
  const { chainEnum } = useSelectedMarket();
  const currentUnderlyingAsset =
    tokenOptions?.length && activeUnderlyingAsset
      ? activeUnderlyingAsset
      : underlyingAsset;

  const reserve = useMemo(() => {
    return getTargetReserve(currentUnderlyingAsset);
  }, [currentUnderlyingAsset, getTargetReserve]);

  const { apyText, suppliedUsdText, suppliedTokenText, isIsolated } =
    useMemo(() => {
      if (!reserve) {
        return {
          isSupplied: false,
          apyText: '',
          suppliedUsdText: '',
          suppliedTokenText: '',
          isIsolated: false,
        };
      }
      const hasSupplied =
        !!reserve.underlyingBalanceUSD && reserve.underlyingBalanceUSD !== '0';

      const apy = formatApy(Number(reserve.reserve.supplyAPY || '0'));
      const suppliedUsd = formatListNetWorth(
        Number(reserve.underlyingBalanceUSD || '0'),
      );

      const tokenAmountNum = Number(reserve.underlyingBalance || '0');
      let tokenAmount = '';
      if (tokenAmountNum) {
        if (tokenAmountNum >= 1) {
          tokenAmount = tokenAmountNum.toFixed(4);
        } else {
          tokenAmount = tokenAmountNum.toPrecision(4);
        }
      } else {
        tokenAmount = '0';
      }

      return {
        isSupplied: hasSupplied,
        apyText: apy,
        suppliedUsdText: suppliedUsd,
        suppliedTokenText: `${formatTokenAmount(tokenAmount)} ${
          reserve.reserve.symbol
        }`,
        isIsolated: reserve.reserve.isIsolated,
      };
    }, [reserve]);

  const canBeEnabledAsCollateral = useMemo(() => {
    if (!reserve) {
      return false;
    }
    return userSummary
      ? reserve.reserve.reserveLiquidationThreshold !== '0' &&
          ((!reserve.reserve.isIsolated && !userSummary.isInIsolationMode) ||
            userSummary.isolatedReserve?.underlyingAsset ===
              reserve.underlyingAsset ||
            (reserve.reserve.isIsolated &&
              userSummary.totalCollateralMarketReferenceCurrency === '0'))
      : false;
  }, [reserve, userSummary]);

  const handleOpenSupplyDetail = useCallback(() => {
    if (!reserve || !userSummary) {
      return;
    }
    openLendingActionPopup({
      popup: 'supply',
      reserve,
      userSummary,
      colorsTurbo,
    });
  }, [colorsTurbo, reserve, userSummary]);

  const handleOpenWithdrawDetail = useCallback(() => {
    if (!reserve || !userSummary) {
      return;
    }
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.WITHDRAW_ACTION_DETAIL,
      reserve,
      userSummary,
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        handleStyle: {
          backgroundColor: colorsTurbo['neutral-bg-1'],
        },
      },
    });
  }, [colorsTurbo, reserve, userSummary]);

  const isWrapperToken = useMemo(() => {
    return chainEnum && reserve
      ? isSameAddress(
          wrapperToken[chainEnum]?.address,
          reserve.reserve.underlyingAsset,
        )
      : false;
  }, [chainEnum, reserve]);
  const shouldUseWrapperTokenStyle = isWrapperToken && !tokenOptions?.length;

  if (!reserve) {
    return null;
  }

  return (
    <View
      style={[
        styles.container,
        shouldUseWrapperTokenStyle && styles.wrapperToken,
        style,
      ]}>
      {shouldUseWrapperTokenStyle && <View style={styles.wrapperTokenArrow} />}
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.tokenInfo}>
            <View style={styles.tokenInfoContainer}>
              <TokenIcon
                size={28}
                chainSize={0}
                tokenSymbol={reserve?.reserve?.symbol || ''}
                chain={reserve?.chain}
              />
              <View style={styles.tokenTextArea}>
                <View style={styles.symbolArea}>
                  <PositionTokenSelector
                    activeUnderlyingAsset={currentUnderlyingAsset}
                    options={tokenOptions as BasicPositionTokenOption[]}
                    symbol={reserve.reserve.symbol}
                    chain={reserve.chain}
                    onChange={onChangeActiveUnderlyingAsset}
                  />
                </View>
              </View>
            </View>
            <View style={styles.badgeContainer}>
              <View style={styles.suppliedBadge}>
                <Text style={styles.suppliedBadgeText}>
                  {t('page.Lending.supplyDetail.supplied')}
                </Text>
              </View>
              <View style={styles.apyTag}>
                <Text style={styles.apyTagText}>{`Apy ${apyText}`}</Text>
              </View>
              {isIsolated ? <IsolatedTag /> : null}
            </View>
          </View>
          <View style={styles.amountArea}>
            <Text style={styles.amountUsd}>{suppliedUsdText}</Text>
            <Text style={styles.amountToken} numberOfLines={1}>
              {suppliedTokenText}
            </Text>
          </View>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.collateralArea}>
            <Text style={styles.collateralLabel}>
              {t('page.Lending.supplyOverview.collateral')}
            </Text>
            <CollateralSwitch
              reserve={reserve}
              canBeEnabledAsCollateral={canBeEnabledAsCollateral}
              onValueChange={() => {
                openCollateralChange(reserve);
              }}
            />
          </View>
          <TouchableOpacity
            style={styles.buttonSecondary}
            activeOpacity={0.8}
            onPress={handleOpenSupplyDetail}>
            <Text style={styles.buttonSecondaryText}>
              {t('page.Lending.supplyDetail.actions')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.aaveButtonPrimary}
            activeOpacity={0.8}
            onPress={handleOpenWithdrawDetail}>
            <Text style={styles.aaveButtonPrimaryText}>
              {t('page.Lending.withdrawDetail.actions')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export default SupplyItem;

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => {
  const cardBgColor = colorsTurbo['neutral-bg-2'];
  const wrapperTokenCardBgColor = colord(cardBgColor).alpha(0.5).toRgbString();

  return {
    container: {
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingVertical: 14,
      paddingHorizontal: 0,
      marginTop: 12,
      backgroundColor: isLight ? 'rgba(255, 255, 255, 0.9)' : cardBgColor,
      position: 'relative',
      borderWidth: 1,
      borderColor: colorsTurbo['neutral-bg-1'],
    },
    wrapperToken: {
      backgroundColor: wrapperTokenCardBgColor,
      borderWidth: 1,
      borderColor: cardBgColor,
    },
    wrapperTokenArrow: {
      position: 'absolute',
      top: -14,
      left: 30,
      zIndex: 1,
      ...makeTriangleStyle({
        dir: 'up',
        size: 7,
        color: cardBgColor,
        backgroundColor: 'transparent',
      }),
    },
    content: {
      paddingHorizontal: 14,
      gap: 10,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    tokenInfo: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 8,
      flexShrink: 1,
    },
    tokenInfoContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    tokenTextArea: {
      flexDirection: 'column',
      gap: 4,
    },
    symbolArea: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
    },
    apyTag: {
      paddingHorizontal: 4,
      paddingVertical: 1,
      borderRadius: 4,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['green-light-1'],
    },
    apyTagText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colorsTurbo['green-default'],
      fontFamily: 'SF Pro Rounded',
    },
    badgeContainer: {
      display: 'flex',
      flexDirection: 'row',
      gap: 4,
    },
    amountArea: {
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: 5,
    },
    amountUsd: {
      fontSize: 18,
      lineHeight: 22,
      fontWeight: '500',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    amountToken: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    collateralArea: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    collateralLabel: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colorsTurbo['neutral-foot'],
      fontFamily: 'SF Pro Rounded',
    },
    buttonSecondary: {
      flex: 1,
      height: 32,
      borderRadius: 8,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['neutral-bg-5'],
    },
    buttonSecondaryText: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    aaveButtonPrimary: {
      flex: 1,
      height: 32,
      borderRadius: 8,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['neutral-line'],
    },
    aaveButtonPrimaryText: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    suppliedBadge: {
      paddingHorizontal: 4,
      paddingVertical: 2,
      borderRadius: 4,
      borderCurve: 'continuous',
      width: 'auto',
      backgroundColor: colorsTurbo['green-light-1'],
    },
    suppliedBadgeText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '700',
      color: colorsTurbo['green-default'],
      fontFamily: 'SF Pro Rounded',
    },
  };
});
