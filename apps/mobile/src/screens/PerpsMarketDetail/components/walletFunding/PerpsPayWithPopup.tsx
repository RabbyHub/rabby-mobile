import RcIconInfoCC from '@/assets2024/icons/perps/IconInfoCC.svg';
import RcPerpsChevronRight from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import RcPerpsEmptyLight from '@/assets2024/icons/perps/PerpsProHistoryEmpty.svg';
import RcPerpsEmptyDark from '@/assets2024/icons/perps/PerpsProHistoryEmptyDark.svg';
import RcTooltipTail from '@/assets2024/icons/perps/PerpsProTpSlTooltipTail.svg';
import { AssetAvatar } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import {
  ARB_USDC_TOKEN_ITEM,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { openapi } from '@/core/request';
import { showToast } from '@/hooks/perps/showToast';
import { useTheme2024 } from '@/hooks/theme';
import { useShowTipsPopup } from '@/hooks/useTipsPopup';
import type { ITokenItem } from '@/store/tokens';
import { formatAmount, formatUsdValue } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useUnmountedRef } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SIMPLE_ACCOUNT_COLORS } from '../account/visual';
import type { PerpsWalletFundingTokenRow } from './usePerpsWalletDepositTokens';
import {
  isPerpsDirectDepositToken,
  WALLET_DEPOSIT_MIN_USD,
} from './walletFundingMath';

export type PerpsFundingSource =
  | { type: 'perps' }
  | { type: 'wallet'; token: ITokenItem };

const MIN_DEPOSIT_TOOLTIP_DURATION_MS = 2500;

export const PerpsPayWithPopup: React.FC<{
  visible?: boolean;
  perpsBalance: number;
  isNewAccount?: boolean;
  walletTokenRows: PerpsWalletFundingTokenRow[];
  selectedSource: PerpsFundingSource;
  onClose: () => void;
  onConfirm: (source: PerpsFundingSource) => void;
  onPressDepositToWallet: () => void;
}> = ({
  visible,
  perpsBalance,
  isNewAccount = false,
  walletTokenRows,
  selectedSource,
  onClose,
  onConfirm,
  onPressDepositToWallet,
}) => {
  const { t } = useTranslation();
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const showTipsPopup = useShowTipsPopup();
  const modalRef = useRef<AppBottomSheetModal>(null);
  const unmounted = useUnmountedRef();
  const selectSessionRef = useRef(0);
  const tooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { height } = useWindowDimensions();
  const snapPoints = useMemo(() => [Math.min(height - 100, 620)], [height]);

  const hasPerpsBalance = perpsBalance > 0;
  const [checkingTokenId, setCheckingTokenId] = useState<string | null>(null);
  const [tooltipTokenId, setTooltipTokenId] = useState<string | null>(null);

  const clearTooltip = () => {
    if (tooltipTimerRef.current) {
      clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
    setTooltipTokenId(null);
  };

  useEffect(() => {
    selectSessionRef.current += 1;
    clearTooltip();
    setCheckingTokenId(null);
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss({ duration: 250 });
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      if (tooltipTimerRef.current) {
        clearTimeout(tooltipTimerRef.current);
        tooltipTimerRef.current = null;
      }
    };
  }, []);

  const hasBridgeWalletTokens = useMemo(
    () => walletTokenRows.some(row => !isPerpsDirectDepositToken(row.token)),
    [walletTokenRows],
  );

  const showMinDepositTooltip = (tokenId: string) => {
    if (tooltipTimerRef.current) {
      clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
    setTooltipTokenId(tokenId);
    tooltipTimerRef.current = setTimeout(() => {
      tooltipTimerRef.current = null;
      if (!unmounted.current) {
        setTooltipTokenId(null);
      }
    }, MIN_DEPOSIT_TOOLTIP_DURATION_MS);
  };

  const handleSelectPerps = () => {
    if (!hasPerpsBalance || checkingTokenId) {
      return;
    }
    clearTooltip();
    onConfirm({ type: 'perps' });
  };

  const handleSelectWalletToken = async (row: PerpsWalletFundingTokenRow) => {
    if (checkingTokenId) {
      return;
    }
    if (row.usdValue < WALLET_DEPOSIT_MIN_USD) {
      showMinDepositTooltip(row.tokenId);
      return;
    }
    clearTooltip();
    if (isPerpsDirectDepositToken(row.token)) {
      onConfirm({ type: 'wallet', token: row.token });
      return;
    }

    const session = selectSessionRef.current;
    setCheckingTokenId(row.tokenId);
    try {
      const res = await openapi.getPerpsBridgeIsSupportToken({
        token_id: row.token.id,
        chain_id: row.token.chain,
      });
      if (unmounted.current || selectSessionRef.current !== session) {
        return;
      }
      if (!res?.success) {
        showToast(t('page.perps.PerpsDepositPopup.fetchQuoteFailed'), 'error');
        return;
      }
      onConfirm({ type: 'wallet', token: row.token });
    } catch {
      if (!unmounted.current && selectSessionRef.current === session) {
        showToast(t('page.perps.PerpsDepositPopup.fetchQuoteFailed'), 'error');
      }
    } finally {
      if (!unmounted.current && selectSessionRef.current === session) {
        setCheckingTokenId(null);
      }
    }
  };

  const handleOpenActivationFeeTip = () => {
    showTipsPopup({
      title: t('page.perpsDetail.PerpsPayWithPopup.activationFeeTipTitle'),
      desc: t('page.perpsDetail.PerpsPayWithPopup.activationFeeTipDesc'),
      buttonType: 'hyperliquid',
    });
  };

  const EmptyIllustration = isLight ? RcPerpsEmptyLight : RcPerpsEmptyDark;

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onClose}
      snapPoints={snapPoints}>
      <AutoLockView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {t('page.perpsDetail.PerpsPayWithPopup.title')}
          </Text>
        </View>

        <BottomSheetScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={clearTooltip}>
          {/* Perps balance section */}
          <Text style={styles.sectionLabel}>
            {t('page.perpsDetail.PerpsPayWithPopup.perpsBalance')}
          </Text>
          <TouchableOpacity
            activeOpacity={hasPerpsBalance ? 0.7 : 1}
            disabled={!hasPerpsBalance || !!checkingTokenId}
            style={[
              styles.assetCard,
              selectedSource.type === 'perps' &&
                hasPerpsBalance &&
                styles.assetCardSelected,
            ]}
            onPress={handleSelectPerps}>
            <View
              style={[
                styles.assetCardInner,
                !hasPerpsBalance && styles.disabledContent,
              ]}>
              <View style={styles.assetLeft}>
                <AssetAvatar
                  size={40}
                  logo={ARB_USDC_TOKEN_ITEM.logo_url}
                  chain={HYPE_USDC_TOKEN_SERVER_CHAIN}
                  chainSize={16}
                />
                <Text style={styles.assetSymbol}>USDC</Text>
              </View>
              <View style={styles.assetRight}>
                <Text style={styles.assetUsd}>
                  {formatUsdValue(perpsBalance)}
                </Text>
                <Text style={styles.assetAmount}>
                  {perpsBalance > 0 ? formatAmount(perpsBalance) : '0.00'}
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          {/* Wallet assets section */}
          <Text style={[styles.sectionLabel, styles.walletSectionLabel]}>
            {t('page.perpsDetail.PerpsPayWithPopup.walletAssets')}
          </Text>
          {walletTokenRows.length > 0 ? (
            <View style={styles.walletList}>
              {walletTokenRows.map(row => {
                const isBelowMin = row.usdValue < WALLET_DEPOSIT_MIN_USD;
                const isSelected =
                  !isBelowMin &&
                  selectedSource.type === 'wallet' &&
                  selectedSource.token.chain === row.token.chain &&
                  isSameAddress(selectedSource.token.id, row.token.id);
                const isDirect = isPerpsDirectDepositToken(row.token);
                const isChecking = checkingTokenId === row.tokenId;
                const isTooltipOpen =
                  isBelowMin && tooltipTokenId === row.tokenId;

                return (
                  <View
                    key={row.tokenId}
                    style={[
                      styles.rowWrapper,
                      isTooltipOpen && styles.rowWrapperElevated,
                    ]}>
                    {isTooltipOpen ? (
                      <View
                        pointerEvents="none"
                        style={styles.minDepositTooltipAnchor}>
                        <View style={styles.minDepositTooltipBubble}>
                          <Text style={styles.minDepositTooltipText}>
                            {t(
                              'page.perpsDetail.PerpsPayWithPopup.minimumDepositError',
                            )}
                          </Text>
                        </View>
                        <RcTooltipTail
                          width={11}
                          height={7}
                          color="#000000"
                          style={styles.minDepositTooltipTail}
                        />
                      </View>
                    ) : null}
                    <TouchableOpacity
                      activeOpacity={isBelowMin ? 0.9 : 0.7}
                      disabled={!!checkingTokenId}
                      style={[
                        styles.assetCard,
                        isSelected && styles.assetCardSelected,
                      ]}
                      onPress={() => handleSelectWalletToken(row)}>
                      <View
                        style={[
                          styles.assetCardInner,
                          isBelowMin && styles.disabledContent,
                        ]}>
                        <View style={styles.assetLeft}>
                          <AssetAvatar
                            size={40}
                            chain={row.token.chain}
                            logo={row.token.logo_url}
                            chainSize={16}
                          />
                          <Text style={styles.assetSymbol}>
                            {getTokenSymbol(row.token)}
                          </Text>
                          {isDirect ? (
                            <View style={styles.directTag}>
                              <Text style={styles.directTagText}>
                                {t(
                                  'page.perps.PerpsDepositTokenModal.directDepositFast',
                                )}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <View style={styles.assetRight}>
                          {isChecking ? (
                            <ActivityIndicator
                              size="small"
                              color={SIMPLE_ACCOUNT_COLORS.accent}
                            />
                          ) : (
                            <>
                              <Text style={styles.assetUsd}>
                                {formatUsdValue(row.usdValue)}
                              </Text>
                              <Text style={styles.assetAmount}>
                                {formatAmount(row.token.amount)}
                              </Text>
                            </>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <EmptyIllustration width={163} height={126} />
              <Text style={styles.emptyDesc}>
                {t('page.perpsDetail.PerpsPayWithPopup.emptyWalletAssets')}
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.depositLinkBtn}
                onPress={onPressDepositToWallet}>
                <Text style={styles.depositLinkText}>
                  {t('page.perpsDetail.PerpsPayWithPopup.depositEntry')}
                </Text>
                <RcPerpsChevronRight
                  width={12}
                  height={12}
                  color={SIMPLE_ACCOUNT_COLORS.accent}
                />
              </TouchableOpacity>
            </View>
          )}
        </BottomSheetScrollView>

        {walletTokenRows.length > 0 && hasBridgeWalletTokens ? (
          <View style={styles.footer}>
            {isNewAccount ? (
              <View style={styles.footerTipRow}>
                <Text style={styles.footerTip}>
                  {t('page.perpsDetail.PerpsPayWithPopup.costsFootnoteShort')}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  hitSlop={8}
                  style={styles.activationFeeBtn}
                  onPress={handleOpenActivationFeeTip}>
                  <Text style={styles.footerTip}>
                    {t('page.perpsDetail.PerpsPayWithPopup.activationFeeShort')}
                  </Text>
                  <RcIconInfoCC
                    width={14}
                    height={14}
                    color={colors2024['neutral-info']}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.footerTip}>
                {t('page.perpsDetail.PerpsPayWithPopup.costsFootnote')}
              </Text>
            )}
          </View>
        ) : null}
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(
  ({ colors2024, isLight, safeAreaInsets }) => ({
    container: {
      height: '100%',
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 16,
      alignItems: 'center',
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
      textAlign: 'center',
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 20,
    },
    sectionLabel: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: colors2024['neutral-secondary'],
      marginBottom: 8,
    },
    walletSectionLabel: {
      marginTop: 20,
    },
    walletList: {
      gap: 10,
    },
    rowWrapper: {
      position: 'relative',
      overflow: 'visible',
      zIndex: 1,
    },
    rowWrapperElevated: {
      zIndex: 20,
    },
    minDepositTooltipAnchor: {
      position: 'absolute',
      bottom: '100%',
      left: 0,
      right: 0,
      alignItems: 'center',
      marginBottom: 4,
      zIndex: 30,
    },
    minDepositTooltipBubble: {
      backgroundColor: '#000000',
      borderRadius: 8,
      borderCurve: 'continuous',
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    minDepositTooltipText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
      color: '#FFFFFF',
      textAlign: 'center',
    },
    minDepositTooltipTail: {
      transform: [{ rotate: '180deg' }],
      marginTop: -1,
    },
    assetCard: {
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 14,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    assetCardSelected: {
      borderColor: SIMPLE_ACCOUNT_COLORS.accent,
    },
    assetCardInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    disabledContent: {
      opacity: 0.3,
    },
    assetLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
      gap: 10,
    },
    assetSymbol: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    directTag: {
      borderRadius: 4,
      borderCurve: 'continuous',
      backgroundColor: isLight ? '#E6F9F6' : 'rgba(35, 192, 176, 0.16)',
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    directTagText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      color: '#25B9A9',
    },
    assetRight: {
      alignItems: 'flex-end',
      justifyContent: 'center',
      minHeight: 38,
      gap: 2,
      marginLeft: 8,
    },
    assetUsd: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    assetAmount: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '500',
      color: colors2024['neutral-secondary'],
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 28,
      paddingBottom: 32,
      gap: 12,
    },
    emptyDesc: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '400',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
    },
    depositLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    depositLinkText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: SIMPLE_ACCOUNT_COLORS.accent,
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: Math.max(safeAreaInsets.bottom, 16) + 8,
      alignItems: 'center',
    },
    footerTipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: 4,
    },
    activationFeeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    footerTip: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
    },
  }),
);
