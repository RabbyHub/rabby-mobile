import { RcIconGooglePayCC } from '@/assets2024/icons/gas-account';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import { pollDepositStatus } from '@/core/apis/gasAccount';
import { openapi } from '@/core/request';
import { useThemeTurbo } from '@/hooks/theme';
import { purchaseWithReconnect, waitPurchaseUpdated } from '@/utils/iap';
import { formatUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import * as Sentry from '@sentry/react-native';
import { useRequest } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { isUserCancelledError, requestPurchase } from 'react-native-iap';
import { reconnectIAP } from '@/hooks/iap/useIAPListener';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { gasAccountProducts } from '@/constant/iap';
import {
  BOTTOM_BUTTON_BOTTOM_OFFSET,
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { Text } from '@/components/Typography';
import { IS_ANDROID } from '@/core/native/utils';
import { GasAccountTopUpWaitCallback } from './topUpContinuation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BigNumber from 'bignumber.js';
import { storeApiGasAccount } from '@/screens/GasAccount/hooks/atom';

interface Props {
  visible?: boolean;
  onDeposit?(): void;
  onClose?(): void;
  onWaitDepositResult?: GasAccountTopUpWaitCallback;
  minDepositPrice?: number;
  gasAccountAddress?: string;
  onEnsureGasAccountAddress?(): Promise<string>;
}

export const GasAccountDepositWithPay: React.FC<Props> = ({
  visible,
  onDeposit,
  onClose,
  onWaitDepositResult,
  gasAccountAddress,
  minDepositPrice = 0,
  onEnsureGasAccountAddress,
}) => {
  const { t } = useTranslation();
  const { styles, isLight } = useThemeTurbo({
    getStyle: getStyles,
  });
  const pollCancelRef = useRef<(() => void) | null>(null);
  const [resolvedGasAccountAddress, setResolvedGasAccountAddress] = useState<
    string | undefined
  >(gasAccountAddress);

  const products = useMemo(() => {
    const res = gasAccountProducts
      .filter(item => +item.price > +minDepositPrice)
      .slice(0, 3);
    if (!res.length) {
      return gasAccountProducts.slice(gasAccountProducts.length - 1);
    }
    return res;
  }, [minDepositPrice]);
  const [selectedProduct, setSelectedProduct] = useState(products[0]);

  const { data: gasAccountInfo, runAsync: fetchGasAccountInfo } = useRequest(
    async (address: string) => {
      return openapi.getGasAccountInfoV2({ id: address });
    },
    {
      manual: true,
    },
  );

  useEffect(() => {
    if (gasAccountAddress) {
      setResolvedGasAccountAddress(gasAccountAddress);
      fetchGasAccountInfo(gasAccountAddress);
    }
  }, [fetchGasAccountInfo, gasAccountAddress]);

  const {
    runAsync: handleDeposit,
    loading: isPurchasing,
    cancel,
  } = useRequest(
    async (product: (typeof products)[0]) => {
      let targetGasAccountAddress =
        resolvedGasAccountAddress || gasAccountAddress;

      if (!targetGasAccountAddress) {
        targetGasAccountAddress = await onEnsureGasAccountAddress?.();
        if (!targetGasAccountAddress) {
          throw new Error('get pay info failed');
        }
        setResolvedGasAccountAddress(targetGasAccountAddress);
        await fetchGasAccountInfo(targetGasAccountAddress);
      }

      const data = await openapi.createGasAccountPayInfo({
        id: targetGasAccountAddress,
      });
      if (!data.account?.uuid) {
        throw new Error('get pay info failed');
      }
      const purchaseProduct = async () => {
        const [result] = await Promise.all([
          waitPurchaseUpdated(),
          requestPurchase({
            request: Platform.select({
              ios: {
                apple: {
                  sku: product.id,
                  appAccountToken: data.account.uuid,
                },
              },
              android: {
                google: {
                  skus: [product.id],
                  obfuscatedAccountId: targetGasAccountAddress,
                },
              },
            })!,
            type: 'in-app',
          }),
        ]);
        return result;
      };

      const purchase = await purchaseWithReconnect(
        purchaseProduct,
        reconnectIAP,
      );

      if (onWaitDepositResult) {
        const transactionId = Platform.select({
          ios: purchase.transactionId || '',
          android: purchase.purchaseToken || '',
        })!;

        const { promise: pollPromise, cancel: cancelPolling } =
          pollDepositStatus({
            params: {
              transaction_id: transactionId,
              product_id: product.id,
              device_type: IS_ANDROID ? 'android' : 'ios',
            },
          });
        pollCancelRef.current = cancelPolling;
        const success = await pollPromise;
        pollCancelRef.current = null;
        if (success !== 'cancel') {
          if (success) {
            storeApiGasAccount.markSnapshotDirty('deposit_confirmed');
            await onWaitDepositResult({
              type: 'pay',
            });
            onDeposit?.();
          } else {
            toast.info(t('page.gasAccount.depositFailed'), {
              position: toast.positions.CENTER,
            });
          }
        }
        onClose?.();
        return;
      }

      onDeposit?.();
    },
    {
      manual: true,
      onError(e: any) {
        console.error(e);
        if (isUserCancelledError(e)) {
          toast.error(t('page.gasAccount.depositPayPopup.depositCanceled'), {
            position: toast.positions.CENTER,
          });
        } else {
          Sentry.captureException(e);
          toast.error(t('page.gasAccount.depositPayPopup.depositFailed'), {
            position: toast.positions.CENTER,
          });
        }
      },
    },
  );

  useEffect(() => {
    if (!visible) {
      cancel();
      pollCancelRef.current?.();
    }
  }, [cancel, visible]);
  const { bottom } = useSafeAreaInsets();

  const estReceiveUsdNumberBN = useMemo(
    () =>
      minDepositPrice && selectedProduct?.price
        ? new BigNumber(selectedProduct?.price)
            .plus(gasAccountInfo?.account?.balance || 0)
            .minus(minDepositPrice)
        : new BigNumber(0),
    [selectedProduct?.price, gasAccountInfo?.account?.balance, minDepositPrice],
  );

  return (
    <KeyboardAwareScrollView
      enableOnAndroid
      scrollEnabled={false}
      keyboardOpeningTime={0}
      contentContainerStyle={StyleSheet.flatten([
        styles.container,
        { paddingBottom: getBottomButtonBottomOffset(bottom) },
      ])}>
      <View style={styles.containerHorizontal}>
        <Text style={styles.title}>
          {Platform.OS === 'android'
            ? t('page.gasAccount.depositPayPopup.titleAndroid')
            : t('page.gasAccount.depositPayPopup.titleApple')}
        </Text>

        <Text style={styles.tokenLabel}>
          {t('page.gasAccount.depositPopup.amount')}
        </Text>
        <View style={styles.amountSelector}>
          {products.map(item => (
            <CustomTouchableOpacity
              key={item.id}
              onPress={() => setSelectedProduct(item)}
              style={[
                styles.amountButton,
                selectedProduct?.id === item.id && styles.selectedAmountButton,
              ]}>
              <Text style={styles.amountText}>${item.price}</Text>
            </CustomTouchableOpacity>
          ))}
        </View>
        {minDepositPrice ? (
          <Text style={styles.tips}>
            {t('page.gasAccount.depositPayPopup.topUpPayTips', {
              topUpUsd: formatUsdValue(minDepositPrice),
              balance: formatUsdValue(
                selectedProduct?.price
                  ? estReceiveUsdNumberBN.lt(0)
                    ? 0
                    : estReceiveUsdNumberBN.toFixed()
                  : gasAccountInfo?.account?.balance || 0,
              ),
            })}
          </Text>
        ) : null}
      </View>

      <View style={styles.btnContainer}>
        <Button
          type="primary"
          onPress={() => {
            if (selectedProduct) {
              handleDeposit(selectedProduct);
            }
          }}
          buttonStyle={styles.depositWithPayBtn}
          titleStyle={styles.btnTitle}
          loading={isPurchasing}
          loadingProps={{ color: isLight ? '#fff' : '#000' }}
          disabled={!selectedProduct}
          title={
            <View style={styles.depositWithTitle}>
              <View style={styles.depositWithPayRow}>
                {/* {Platform.OS === 'android' ? (
                  <RcIconGooglePayCC color={isLight ? '#fff' : '#000'} />
                ) : (
                  <Text style={styles.btnTitle}>
                    {t('page.gasAccount.depositPopup.pay')}
                  </Text>
                )} */}
                <Text style={styles.btnTitle}>
                  {t('page.gasAccount.depositPopup.pay')}
                </Text>
                <Text style={styles.btnTitle}>${selectedProduct?.total}</Text>
              </View>
            </View>
          }
        />
        <Text style={[styles.tips, styles.feeTips]}>
          {Platform.OS === 'ios'
            ? t('page.gasAccount.depositPopup.applePayFeeDesc1')
            : t('page.gasAccount.depositPopup.googlePayFeeDesc')}
        </Text>
      </View>
    </KeyboardAwareScrollView>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    width: '100%',
    flex: 1,
    paddingBottom: BOTTOM_BUTTON_BOTTOM_OFFSET,
  },
  containerHorizontal: {
    paddingHorizontal: 20,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontStyle: 'normal',
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    marginBottom: 24,
    textAlign: 'center',
  },

  amountSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
  },
  amountButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: 60,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectedAmountButton: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-default'],
  },
  amountText: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 20,
  },

  tokenLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontStyle: 'normal',
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    marginBottom: 8,
    textAlign: 'left',
    width: '100%',
  },

  btnContainer: {
    marginTop: 26,
    paddingHorizontal: 20,
    justifyContent: 'flex-end',
  },

  depositWithPayBtn: {
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    ...(isLight
      ? {
          backgroundColor: '#000',
        }
      : {
          backgroundColor: '#fff',
          borderWidth: 1,
          borderColor: colorsTurbo['neutral-line'],
        }),
  },
  depositWithTitle: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
  },

  depositWithPayRow: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: BOTTOM_BUTTON_TEXT_SIZE,
    lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
    fontStyle: 'normal',
    fontWeight: '700',
    color: isLight ? '#fff' : '#000',
  },
  tips: {
    marginTop: 2,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontStyle: 'normal',
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
  },

  feeTips: {
    marginTop: 20,
    textAlign: 'center',
  },
}));
