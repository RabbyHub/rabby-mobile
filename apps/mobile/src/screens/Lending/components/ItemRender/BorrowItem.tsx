import React, { useMemo } from 'react';

import BigNumber from 'bignumber.js';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';

import TokenIcon from '../TokenIcon';
import { formatApy, formatListNetWorth } from '../../utils/format';
import { useLendingSummary } from '../../hooks';
import { formatTokenAmount } from '@/utils/number';
import { Text } from '@/components/Typography';
import { openLendingActionPopup } from '../../utils/actionPopup';
import { assetCanBeBorrowedByUser } from '../../utils/borrow';

interface BorrowItemProps extends RNViewProps {
  underlyingAsset: string;
}

const BorrowItem: React.FC<BorrowItemProps> = ({ underlyingAsset, style }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { t } = useTranslation();
  const { iUserSummary: userSummary, getTargetReserve } = useLendingSummary();

  const reserve = useMemo(() => {
    return getTargetReserve(underlyingAsset);
  }, [getTargetReserve, underlyingAsset]);

  const { apyText, usdText, tokenAmountText } = useMemo(() => {
    if (!reserve) {
      return {
        isBorrowed: false,
        apyText: '',
        usdText: '',
        tokenAmountText: '',
      };
    }
    const isBorrowedFlag =
      !!reserve.totalBorrowsUSD && reserve.totalBorrowsUSD !== '0';

    const apy = formatApy(Number(reserve.reserve.variableBorrowAPY || '0'));
    const usd = formatListNetWorth(Number(reserve.totalBorrowsUSD || '0'));

    const tokenAmountNum = Number(reserve.variableBorrows || '0');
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
      isBorrowed: isBorrowedFlag,
      apyText: apy,
      usdText: usd,
      tokenAmountText: `${formatTokenAmount(tokenAmount)} ${
        reserve.reserve.symbol
      }`,
    };
  }, [reserve]);

  const disableBorrowButton = useMemo(() => {
    if (
      !reserve ||
      !userSummary ||
      !assetCanBeBorrowedByUser(
        reserve.reserve,
        userSummary,
        reserve.reserve.eModes,
      )
    ) {
      return true;
    }
    if (BigNumber(reserve.reserve.totalDebt).gte(reserve.reserve.borrowCap)) {
      return true;
    }
    return (
      !userSummary?.availableBorrowsUSD ||
      userSummary?.availableBorrowsUSD === '0'
    );
  }, [reserve, userSummary]);

  const handlePressBorrow = () => {
    if (!reserve || !userSummary) {
      return;
    }
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.BORROW_ACTION_DETAIL,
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
  };
  const handlePressRepay = () => {
    if (!reserve || !userSummary) {
      return;
    }
    openLendingActionPopup({
      popup: 'repay',
      reserve,
      userSummary,
      colorsTurbo,
    });
  };

  if (!reserve) {
    return null;
  }
  return (
    <View style={[styles.container, style]}>
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.tokenInfo}>
            <View style={styles.tokenInfoContainer}>
              <TokenIcon
                size={28}
                chainSize={0}
                tokenSymbol={reserve.reserve.symbol}
                chain={reserve.chain}
              />
              <View style={styles.symbolArea}>
                <Text
                  style={styles.symbol}
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {reserve.reserve.symbol}
                </Text>
              </View>
            </View>
            <View style={styles.badgeContainer}>
              <View style={styles.borrowedBadge}>
                <Text style={styles.borrowedBadgeText}>
                  {t('page.Lending.borrowDetail.borrowed')}
                </Text>
              </View>
              <View style={styles.apyTag}>
                <Text style={styles.apyTagText}>{`Apy ${apyText}`}</Text>
              </View>
            </View>
          </View>
          <View style={styles.amountArea}>
            <Text style={styles.amountUsd}>{usdText}</Text>
            <Text style={styles.amountToken} numberOfLines={1}>
              {tokenAmountText}
            </Text>
          </View>
        </View>

        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.buttonSecondary}
            activeOpacity={0.8}
            disabled={disableBorrowButton}
            onPress={handlePressBorrow}>
            <Text style={styles.buttonSecondaryText}>
              {t('page.Lending.borrowDetail.actions')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.aaveButtonPrimary}
            activeOpacity={0.8}
            onPress={handlePressRepay}>
            <Text style={styles.aaveButtonPrimaryText}>
              {t('page.Lending.repayDetail.actions')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export default BorrowItem;

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 14,
    paddingHorizontal: 0,
    marginTop: 12,
    backgroundColor: isLight
      ? 'rgba(255, 255, 255, 0.9)'
      : colorsTurbo['neutral-bg-2'],
    position: 'relative',
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-bg-1'],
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
  symbolArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  symbol: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  apyTag: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['red-light-1'],
  },
  apyTagText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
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
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  badgeContainer: {
    display: 'flex',
    flexDirection: 'row',
    gap: 4,
  },
  borrowedBadge: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    borderCurve: 'continuous',
    width: 'auto',
    backgroundColor: colorsTurbo['red-light-1'],
  },
  borrowedBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
  },
}));
