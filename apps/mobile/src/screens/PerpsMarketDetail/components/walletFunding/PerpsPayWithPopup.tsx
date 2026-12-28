import { AssetAvatar } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import {
  ARB_USDC_TOKEN_ITEM,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { openapi } from '@/core/request';
import { useTheme2024 } from '@/hooks/theme';
import { showToast } from '@/hooks/perps/showToast';
import type { ITokenItem } from '@/store/tokens';
import { formatAmount, formatUsdValue } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { PerpsSheetTitleBar } from '../PerpsSheetTitleBar';
import {
  isPerpsDirectDepositToken,
  WALLET_DEPOSIT_MIN_USD,
} from './walletFundingMath';
import type { PerpsWalletFundingTokenRow } from './usePerpsWalletDepositTokens';

export type PerpsFundingSource =
  | { type: 'perps' }
  | { type: 'wallet'; token: ITokenItem };

const SelectedCornerBadge: React.FC<{
  styles: ReturnType<(typeof getStyle)['getStyles']>;
}> = ({ styles }) => (
  <View style={styles.selectedBadge}>
    <Text style={styles.selectedBadgeCheck}>✓</Text>
  </View>
);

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
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { height } = useWindowDimensions();
  const snapPoints = useMemo(() => [Math.min(height - 100, 720)], [height]);

  const hasPerpsBalance = perpsBalance > 0;
  const [draftSource, setDraftSource] = useState<PerpsFundingSource | null>(
    null,
  );
  const [checkingSupport, setCheckingSupport] = useState(false);

  useEffect(() => {
    if (visible) {
      if (selectedSource.type === 'wallet') {
        setDraftSource(selectedSource);
      } else if (hasPerpsBalance) {
        setDraftSource({ type: 'perps' });
      } else {
        setDraftSource(null);
      }
      setCheckingSupport(false);
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss({ duration: 250 });
    }
  }, [visible, selectedSource, hasPerpsBalance]);

  const selectedWalletRow = useMemo(() => {
    if (draftSource?.type !== 'wallet') {
      return null;
    }
    return (
      walletTokenRows.find(
        row =>
          row.token.chain === draftSource.token.chain &&
          isSameAddress(row.token.id, draftSource.token.id),
      ) || {
        tokenId: `${draftSource.token.chain}:${draftSource.token.id}` as any,
        token: draftSource.token,
        usdValue: isPerpsDirectDepositToken(draftSource.token)
          ? Number(draftSource.token.amount) || 0
          : (Number(draftSource.token.amount) || 0) *
            (Number(draftSource.token.price) || 0),
      }
    );
  }, [draftSource, walletTokenRows]);

  const isBelowMinDeposit =
    !!selectedWalletRow && selectedWalletRow.usdValue < WALLET_DEPOSIT_MIN_USD;
  const isBridgeWalletToken =
    draftSource?.type === 'wallet' &&
    !isPerpsDirectDepositToken(draftSource.token);
  const needsActivationFee = isNewAccount && isBridgeWalletToken;

  const canConfirm = useMemo(() => {
    if (!draftSource || checkingSupport) {
      return false;
    }
    if (draftSource.type === 'perps') {
      return hasPerpsBalance;
    }
    return (
      !isBelowMinDeposit &&
      (selectedWalletRow?.usdValue || 0) >= WALLET_DEPOSIT_MIN_USD
    );
  }, [
    draftSource,
    checkingSupport,
    hasPerpsBalance,
    isBelowMinDeposit,
    selectedWalletRow?.usdValue,
  ]);

  const handleConfirm = async () => {
    if (!draftSource || !canConfirm) {
      return;
    }
    if (
      draftSource.type === 'wallet' &&
      !isPerpsDirectDepositToken(draftSource.token)
    ) {
      setCheckingSupport(true);
      try {
        const res = await openapi.getPerpsBridgeIsSupportToken({
          token_id: draftSource.token.id,
          chain_id: draftSource.token.chain,
        });
        if (!res?.success) {
          showToast(
            t('page.perps.PerpsDepositPopup.fetchQuoteFailed'),
            'error',
          );
          return;
        }
      } catch {
        showToast(t('page.perps.PerpsDepositPopup.fetchQuoteFailed'), 'error');
        return;
      } finally {
        setCheckingSupport(false);
      }
    }
    onConfirm(draftSource);
  };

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
          <PerpsSheetTitleBar
            title={t('page.perpsDetail.PerpsPayWithPopup.title')}
            onBack={onClose}
            backDisabled={checkingSupport}
          />
        </View>

        <BottomSheetScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          {/* Perps balance section */}
          <Text style={styles.sectionLabel}>
            {t('page.perpsDetail.PerpsPayWithPopup.perpsBalance')}
          </Text>
          <TouchableOpacity
            activeOpacity={hasPerpsBalance ? 0.7 : 1}
            disabled={!hasPerpsBalance}
            style={[
              styles.assetCard,
              !hasPerpsBalance && styles.assetCardDisabled,
              draftSource?.type === 'perps' &&
                hasPerpsBalance &&
                styles.assetCardSelected,
            ]}
            onPress={() => {
              if (hasPerpsBalance) {
                setDraftSource({ type: 'perps' });
              }
            }}>
            <View style={styles.assetLeft}>
              <AssetAvatar
                size={40}
                logo={ARB_USDC_TOKEN_ITEM.logo_url}
                chain={HYPE_USDC_TOKEN_SERVER_CHAIN}
                chainSize={16}
              />
              <Text
                style={[
                  styles.assetSymbol,
                  !hasPerpsBalance && styles.disabledText,
                ]}>
                USDC
              </Text>
            </View>
            <View style={styles.assetRight}>
              <Text
                style={[
                  styles.assetUsd,
                  !hasPerpsBalance && styles.disabledText,
                ]}>
                {formatUsdValue(perpsBalance)}
              </Text>
              <Text style={styles.assetAmount}>
                {perpsBalance > 0 ? formatAmount(perpsBalance) : '0'}
              </Text>
            </View>
            {draftSource?.type === 'perps' && hasPerpsBalance ? (
              <SelectedCornerBadge styles={styles} />
            ) : null}
          </TouchableOpacity>

          {/* Wallet assets section */}
          <Text style={[styles.sectionLabel, styles.walletSectionLabel]}>
            {t('page.perpsDetail.PerpsPayWithPopup.walletAssets')}
          </Text>
          {walletTokenRows.length > 0 ? (
            <View style={styles.walletList}>
              {walletTokenRows.map(row => {
                const isSelected =
                  draftSource?.type === 'wallet' &&
                  draftSource.token.chain === row.token.chain &&
                  isSameAddress(draftSource.token.id, row.token.id);
                const isDirect = isPerpsDirectDepositToken(row.token);
                return (
                  <TouchableOpacity
                    key={row.tokenId}
                    activeOpacity={0.7}
                    style={[
                      styles.assetCard,
                      isSelected && styles.assetCardSelected,
                    ]}
                    onPress={() =>
                      setDraftSource({ type: 'wallet', token: row.token })
                    }>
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
                      <Text style={styles.assetUsd}>
                        {formatUsdValue(row.usdValue)}
                      </Text>
                      <Text style={styles.assetAmount}>
                        {formatAmount(row.token.amount)}
                      </Text>
                    </View>
                    {isSelected ? (
                      <SelectedCornerBadge styles={styles} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyDesc}>
                {t('page.perpsDetail.PerpsPayWithPopup.emptyWalletAssets')}
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.depositLinkBtn}
                onPress={onPressDepositToWallet}>
                <Text style={styles.depositLinkText}>
                  {t('page.perpsDetail.PerpsPayWithPopup.depositEntry')} {'>'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </BottomSheetScrollView>

        <View style={styles.footer}>
          {isBelowMinDeposit ? (
            <Text style={styles.minDepositError}>
              {t('page.perpsDetail.PerpsPayWithPopup.minimumDepositError')}
            </Text>
          ) : needsActivationFee ? (
            <Text style={styles.activationFeeTip}>
              {t(
                'page.perpsDetail.PerpsPayWithPopup.activationFeeIncludedNote',
              )}
            </Text>
          ) : null}
          <Button
            type="primary"
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
            title={t('global.Confirm')}
            disabled={!canConfirm}
            loading={checkingSupport}
            onPress={handleConfirm}
          />
          {isBridgeWalletToken ? (
            <Text style={styles.footerTip}>
              {t('page.perpsDetail.PerpsPayWithPopup.costsFootnote')}
            </Text>
          ) : null}
        </View>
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
      paddingBottom: 12,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 16,
    },
    sectionLabel: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-secondary'],
      marginBottom: 8,
    },
    walletSectionLabel: {
      marginTop: 20,
    },
    walletList: {
      gap: 10,
    },
    assetCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      borderWidth: 1.5,
      borderColor: 'transparent',
      position: 'relative',
      overflow: 'hidden',
    },
    assetCardDisabled: {
      opacity: 0.45,
    },
    assetCardSelected: {
      borderColor: colors2024['brand-default'],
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
    disabledText: {
      color: colors2024['neutral-secondary'],
    },
    directTag: {
      borderRadius: 4,
      borderCurve: 'continuous',
      backgroundColor: 'rgba(80, 210, 193, 0.12)',
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    directTagText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      color: '#50D2C1',
    },
    assetRight: {
      alignItems: 'flex-end',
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
    selectedBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 18,
      height: 18,
      borderTopLeftRadius: 6,
      backgroundColor: colors2024['brand-default'],
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedBadgeCheck: {
      color: '#FFFFFF',
      fontSize: 11,
      lineHeight: 13,
      fontWeight: '800',
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 48,
      gap: 12,
    },
    emptyDesc: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '500',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
    },
    depositLinkBtn: {
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    depositLinkText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors2024['brand-default'],
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
    minDepositError: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '600',
      color: colors2024['red-default'],
      textAlign: 'center',
      marginBottom: 10,
    },
    activationFeeTip: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
      marginBottom: 10,
    },
    footerTip: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '400',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
      marginTop: 10,
    },
  }),
);
