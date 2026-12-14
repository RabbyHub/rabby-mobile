import RcIconInfoCC from '@/assets2024/icons/perps/IconInfoCC.svg';
import { RcIconSwapBottomArrow } from '@/assets/icons/swap';
import { AssetAvatar } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import ArrowDownSVG from '@/assets/icons/common/arrow-down-cc.svg';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import {
  ARB_USDC_TOKEN_ITEM,
  HYPE_EVM_BRIDGE_ADDRESS,
  HYPE_GAS_FEE_IN_HYPE,
  HYPE_SEND_ASSET_TOKEN_MAP,
  WITHDRAW_CHAIN_TOKENS,
  ARB_USDC_TOKEN_SERVER_CHAIN,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { apisPerps } from '@/core/apis';
import { usePerpsAccount } from '@/hooks/perps/usePerpsAccount';
import { AccountSummary, perpsStore } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { Tip } from '@/components/Tip';
import { useUsdInput } from '@/hooks/useUsdInput';
import { formatPerpsUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { ITokenItem } from '@/store/tokens';
import { BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { PerpsProInputAccessory } from '@/screens/PerpsPro/components/common/PerpsProInputAccessory';
import { usePerpsProKeyboardInput } from '@/screens/PerpsPro/components/common/usePerpsProKeyboardInput';
import { useRequest } from 'ahooks';
import BigNumber from 'bignumber.js';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  Platform,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
  type TextInputProps,
} from 'react-native';
import { Text } from '@/components/Typography';
import { IS_ANDROID } from '@/core/native/utils';
import { PerpsWithdrawSelectTokenPopup } from './PerpsWithdrawSelectTokenPopup';
import {
  PerpsWithdrawChainOption,
  PerpsWithdrawSelectChainPopup,
} from './PerpsWithdrawSelectChainPopup';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { findChainByServerID } from '@/utils/chain';

type SelectChainType =
  | typeof ARB_USDC_TOKEN_SERVER_CHAIN
  | typeof HYPE_USDC_TOKEN_SERVER_CHAIN;

export const PerpsWithdrawPopup: React.FC<{
  visible?: boolean;
  inputTextStyle?: StyleProp<TextStyle>;
  inputColorProps?: Pick<TextInputProps, 'cursorColor' | 'selectionColor'>;
  tooltipTextStyle?: StyleProp<TextStyle>;
  onClose?(): void;
  onWithdraw?(
    amount: string,
    isHypeWithdraw: boolean,
    targetAsset: keyof typeof HYPE_SEND_ASSET_TOKEN_MAP,
  ): void;
}> = ({
  visible,
  onClose,
  onWithdraw,
  inputTextStyle,
  inputColorProps,
  tooltipTextStyle,
}) => {
  const hypeMarkPx = perpsStore(s => s.marketDataMap?.HYPE?.markPx);
  const modalRef = useRef<AppBottomSheetModal>(null);
  const inputRef = useRef<React.ElementRef<typeof BottomSheetTextInput>>(null);
  const keyboard = usePerpsProKeyboardInput(inputRef, { enabled: !!visible });

  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle: getStyle,
  });

  const [selectChainId, setSelectChainId] = useState<SelectChainType>(
    ARB_USDC_TOKEN_SERVER_CHAIN,
  );
  const {
    availableBalance: accountAvailableBalance,
    isUnifiedAccount,
    spotBalancesMap,
  } = usePerpsAccount();
  const currentPerpsAccount = perpsStore(s => s.currentPerpsAccount);
  const { t } = useTranslation();

  const [tipVisible, setTipVisible] = useState(false);
  const hideTip = useCallback(() => setTipVisible(false), []);
  const [activationTipVisible, setActivationTipVisible] = useState(false);

  const [selectedToken, setSelectedToken] = useState<ITokenItem>(
    ARB_USDC_TOKEN_ITEM as ITokenItem,
  );
  const [tokenSelectVisible, setTokenSelectVisible] = useState(false);
  const [chainSelectVisible, setChainSelectVisible] = useState(false);

  const isHypeWithdraw = selectChainId !== ARB_USDC_TOKEN_SERVER_CHAIN;

  // Balance for a given token
  // Unified account: use spotBalancesMap per coin
  // Non-unified: only USDC has balance (accountAvailableBalance), others are 0
  const getTokenBalance = useCallback(
    (token: ITokenItem) => {
      const tokenSymbol = getTokenSymbol(token);
      const sym = tokenSymbol === 'USDT' ? 'USDT0' : tokenSymbol;
      if (isUnifiedAccount) {
        return Number(spotBalancesMap[sym]?.available) || 0;
      }
      return sym === 'USDC' ? accountAvailableBalance : 0;
    },
    [isUnifiedAccount, spotBalancesMap, accountAvailableBalance],
  );

  // Tokens with pre-computed balance for selected chain, sorted by balance desc
  const chainTokenItems = useMemo(() => {
    const tokens = (WITHDRAW_CHAIN_TOKENS[selectChainId] || []) as ITokenItem[];
    return tokens
      .map(token => ({ token, balance: getTokenBalance(token) }))
      .sort((a, b) => b.balance - a.balance);
  }, [selectChainId, getTokenBalance]);

  const availableBalance = useMemo(
    () => getTokenBalance(selectedToken),
    [getTokenBalance, selectedToken],
  );

  const chainOptions = useMemo<PerpsWithdrawChainOption[]>(
    () => [
      {
        serverChain: ARB_USDC_TOKEN_SERVER_CHAIN,
        name:
          findChainByServerID(ARB_USDC_TOKEN_SERVER_CHAIN)?.name ?? 'Arbitrum',
      },
      {
        serverChain: HYPE_USDC_TOKEN_SERVER_CHAIN,
        name:
          findChainByServerID(HYPE_USDC_TOKEN_SERVER_CHAIN)?.name ?? 'HyperEVM',
      },
    ],
    [],
  );

  // Fetch pre-transfer check for HyperEVM activation fee
  const { data: preTransferCheck } = useRequest(
    async () => {
      if (!isHypeWithdraw || !currentPerpsAccount?.address) {
        return null;
      }
      const sdk = apisPerps.getPerpsSDK();
      return sdk.info.getPreTransferCheck(
        HYPE_EVM_BRIDGE_ADDRESS,
        currentPerpsAccount.address,
      );
    },
    { refreshDeps: [isHypeWithdraw, currentPerpsAccount?.address] },
  );
  const activationFee = Number(preTransferCheck?.fee || '0');

  // Calculate HyperEVM gas fee in USD
  const hypeGasFeeUsd = useMemo(() => {
    const hypePrice = Number(hypeMarkPx || 0);
    return new BigNumber(HYPE_GAS_FEE_IN_HYPE).times(hypePrice).toNumber();
  }, [hypeMarkPx]);

  // Effective balance after subtracting activation fee for HyperEVM
  const effectiveBalance = useMemo(() => {
    if (!isHypeWithdraw || activationFee <= 0) {
      return availableBalance;
    }
    return Math.max(
      0,
      new BigNumber(availableBalance)
        .minus(activationFee)
        .decimalPlaces(6, BigNumber.ROUND_DOWN)
        .toNumber(),
    );
  }, [isHypeWithdraw, availableBalance, activationFee]);

  useEffect(() => {
    const sub = Keyboard.addListener(
      IS_ANDROID ? 'keyboardDidHide' : 'keyboardWillHide',
      hideTip,
    );
    return () => sub.remove();
  }, [hideTip]);

  const {
    value: amount,
    displayedValue: displayedAmount,
    onChangeText: setAmount,
  } = useUsdInput();
  const { runAsync: handleWithdraw, loading } = useRequest(
    async () => {
      Keyboard.dismiss();
      const withdrawAmount = isHypeWithdraw
        ? new BigNumber(amount)
            .minus(hypeGasFeeUsd)
            .decimalPlaces(6, BigNumber.ROUND_DOWN)
            .toFixed()
        : amount;
      const targetAsset = isHypeWithdraw
        ? getTokenSymbol(selectedToken)
        : 'USDC';
      await onWithdraw?.(
        withdrawAmount,
        isHypeWithdraw,
        targetAsset as keyof typeof HYPE_SEND_ASSET_TOKEN_MAP,
      );
    },
    {
      manual: true,
    },
  );

  const amountValidation = React.useMemo(() => {
    const amountValue = Number(amount);
    if (amountValue === 0) {
      return { isValid: false, error: null };
    }

    if (Number.isNaN(+amount)) {
      return {
        isValid: false,
        error: 'invalid_number',
        errorMessage: t('page.perps.PerpsWithdrawPopup.invalidNumber'),
      };
    }

    if (amountValue > Number(effectiveBalance || 0)) {
      return {
        isValid: false,
        error: 'insufficient_balance',
        errorMessage: t('page.perps.PerpsWithdrawPopup.insufficientBalance'),
      };
    }
    if (amountValue < 2) {
      return {
        isValid: false,
        error: 'minimum_limit',
        errorMessage: t('page.perps.PerpsWithdrawPopup.minimumWithdrawSize'),
      };
    }

    return { isValid: true, error: null };
  }, [effectiveBalance, amount, t]);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      setAmount('');
      setSelectChainId(ARB_USDC_TOKEN_SERVER_CHAIN);
      setSelectedToken(ARB_USDC_TOKEN_ITEM as ITokenItem);
    }
  }, [setAmount, visible]);

  const decimalPlaces = 2;

  return (
    <>
      <AppBottomSheetModal
        ref={modalRef}
        {...makeBottomSheetProps({
          colors: colorsTurbo,
          linearGradientType: 'bg1',
        })}
        onDismiss={onClose}
        enableDynamicSizing
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore">
        <BottomSheetView style={[styles.container]}>
          <View>
            <Text style={styles.title}>
              {t('page.perps.PerpsWithdrawPopup.title')}
            </Text>
          </View>
          <View style={styles.formItem}>
            <Text style={styles.formItemLabel}>
              {t('page.perps.PerpsWithdrawPopup.chain')}
            </Text>
            <TouchableOpacity
              style={[styles.chainContainer]}
              onPress={() => {
                Keyboard.dismiss();
                setChainSelectVisible(true);
              }}>
              <View style={styles.left}>
                <ChainIconImage
                  size={24}
                  chainServerId={selectChainId}
                  isShowRPCStatus={true}
                />
                <Text style={[styles.chainName]}>
                  {findChainByServerID(selectChainId)?.name}
                </Text>
              </View>
              <View style={styles.iconContainer}>
                <ArrowDownSVG
                  width={16}
                  height={16}
                  style={styles.icon}
                  color={colorsTurbo['neutral-body']}
                />
              </View>
            </TouchableOpacity>
          </View>
          <View style={styles.formItem}>
            <View style={styles.formItemLabelRow}>
              <Text style={styles.formItemLabel}>
                {t('page.perps.PerpsWithdrawPopup.amount')}
              </Text>
              <View style={styles.availableRow}>
                {isHypeWithdraw && activationFee > 0 ? (
                  <Tip
                    isVisible={activationTipVisible}
                    onClose={() => setActivationTipVisible(false)}
                    contentTextStyle={tooltipTextStyle}
                    content={t(
                      'page.perps.PerpsWithdrawPopup.hypeActivationFeeTooltip',
                      {
                        fee: `$${new BigNumber(activationFee)
                          .decimalPlaces(decimalPlaces)
                          .toFixed()}`,
                      },
                    )}
                    placement="top">
                    <TouchableOpacity
                      onPress={() => {
                        Keyboard.dismiss();
                        setActivationTipVisible(true);
                      }}>
                      <RcIconInfoCC
                        color={colorsTurbo['neutral-secondary']}
                        width={16}
                        height={16}
                      />
                    </TouchableOpacity>
                  </Tip>
                ) : null}
                <Text style={styles.formItemDesc}>
                  {t('page.perps.PerpsDepositPopup.balance')}:{' '}
                  {formatPerpsUsdValue(
                    effectiveBalance || 0,
                    BigNumber.ROUND_DOWN,
                  )}
                </Text>
              </View>
            </View>
            <View style={styles.inputContainer}>
              <View style={styles.inputWrapper}>
                <BottomSheetTextInput
                  {...keyboard}
                  ref={inputRef}
                  cursorColor={inputColorProps?.cursorColor}
                  selectionColor={inputColorProps?.selectionColor}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    inputTextStyle,
                    !amountValidation.isValid && amount !== ''
                      ? styles.inputError
                      : null,
                  ]}
                  placeholderTextColor={colorsTurbo['neutral-info']}
                  placeholder="0"
                />
                <PerpsProInputAccessory
                  nativeID={keyboard.inputAccessoryViewID}
                />
              </View>
              <View style={styles.divider} />
              <TouchableOpacity
                style={styles.tokenContainer}
                onPress={() => {
                  Keyboard.dismiss();
                  setTokenSelectVisible(true);
                }}>
                <AssetAvatar
                  size={26}
                  chain={selectedToken?.chain}
                  logo={selectedToken?.logo_url}
                  chainSize={12}
                />
                <Text style={styles.tokenText}>
                  {getTokenSymbol(selectedToken)}
                </Text>
                <RcIconSwapBottomArrow />
              </TouchableOpacity>
            </View>
            <View style={styles.quickAmountRow}>
              {[
                { label: '25%', value: 0.25 },
                { label: '50%', value: 0.5 },
                { label: '75%', value: 0.75 },
              ].map(item => (
                <TouchableOpacity
                  key={item.label}
                  style={styles.quickAmountBtn}
                  onPress={() => {
                    const val = new BigNumber(effectiveBalance || 0)
                      .times(item.value)
                      .decimalPlaces(decimalPlaces, BigNumber.ROUND_DOWN)
                      .toFixed();
                    setAmount(val);
                  }}>
                  <Text style={styles.quickAmountText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.quickAmountBtn}
                onPress={() => {
                  setAmount(
                    new BigNumber(effectiveBalance || 0)
                      .decimalPlaces(decimalPlaces, BigNumber.ROUND_DOWN)
                      .toFixed(),
                  );
                }}>
                <Text style={styles.quickAmountText}>
                  {t('page.perps.PerpsWithdrawPopup.max')}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.errorContainer}>
              {amountValidation.errorMessage ? (
                <Text style={styles.errorMessage}>
                  {amountValidation.errorMessage}
                </Text>
              ) : null}
            </View>

            <Tip
              isVisible={tipVisible}
              onClose={hideTip}
              contentTextStyle={tooltipTextStyle}
              topAdjustment={IS_ANDROID ? -10 : 10}
              content={
                isHypeWithdraw
                  ? t('page.perps.PerpsWithdrawPopup.hypeGasFeeTooltip')
                  : t('page.perps.PerpsWithdrawPopup.feeTooltipDesc')
              }
              placement="top">
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setTipVisible(true);
                }}
                style={styles.feeContainer}>
                <View style={styles.feeRow}>
                  <Text style={styles.fee}>
                    {isHypeWithdraw
                      ? t('page.perps.PerpsWithdrawPopup.hypeFeeTip', {
                          fee: new BigNumber(hypeGasFeeUsd)
                            .decimalPlaces(6)
                            .toFixed(),
                        })
                      : t('page.perps.PerpsWithdrawPopup.feeTip')}
                  </Text>
                  <RcIconInfoCC
                    color={colorsTurbo['neutral-secondary']}
                    width={18}
                    height={18}
                  />
                </View>
              </TouchableOpacity>
            </Tip>
          </View>
          <Button
            type="hyperliquid"
            disabled={!amountValidation.isValid}
            title={t('page.perps.PerpsWithdrawPopup.withdrawBtn')}
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
            loading={loading}
            onPress={handleWithdraw}
          />
        </BottomSheetView>
      </AppBottomSheetModal>
      <PerpsWithdrawSelectChainPopup
        visible={chainSelectVisible}
        title={t('page.perps.PerpsWithdrawPopup.selectChain')}
        options={chainOptions}
        onClose={() => setChainSelectVisible(false)}
        onSelect={option => {
          setSelectChainId(option.serverChain as SelectChainType);
          const tokens = WITHDRAW_CHAIN_TOKENS[option.serverChain] || [];
          if (tokens.length > 0) {
            setSelectedToken(tokens[0] as ITokenItem);
          }
          setAmount('');
        }}
      />
      <PerpsWithdrawSelectTokenPopup
        visible={tokenSelectVisible}
        items={chainTokenItems}
        height={selectChainId === ARB_USDC_TOKEN_SERVER_CHAIN ? 220 : 460}
        onClose={() => setTokenSelectVisible(false)}
        onSelect={token => {
          setSelectedToken(token);
          setAmount('');
        }}
      />
    </>
  );
};

const getStyle = createGetStylesTurbo(ctx => {
  return {
    container: {
      backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
      paddingBottom: getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
      paddingHorizontal: 20,
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      display: 'flex',
      flexDirection: 'column',
    },
    chainContainer: {
      borderRadius: 16,
      borderCurve: 'continuous',
      marginTop: 12,
      marginBottom: 30,
      paddingHorizontal: 16,
      paddingVertical: 16,
      backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    chainName: {
      color: ctx.colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      fontWeight: '700',
      lineHeight: 20,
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
      backgroundColor: ctx.isLight
        ? 'rgba(0, 0, 0, 0.1)'
        : ctx.colorsTurbo['neutral-line'],
    },
    formItem: {
      flexShrink: 0,
    },
    formItemLabelRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    formItemLabel: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    formItemDesc: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    inputContainer: {
      height: 76,
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingVertical: 20,
      paddingHorizontal: 20,
      backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    input: {
      ...(Platform.OS === 'ios' && {
        fontFamily: 'SF Pro Rounded',
      }),
      fontSize: 28,
      lineHeight: 36,
      fontWeight: '700',
      color: ctx.colorsTurbo['neutral-title-1'],
      flex: 1,
      paddingLeft: 0,
      minHeight: 52,
      paddingTop: 0,
      paddingBottom: 0,
    },
    inputError: {
      color: ctx.colorsTurbo['red-default'],
    },
    errorContainer: {
      marginTop: 8,
      minHeight: 18,
    },
    errorMessage: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: ctx.colorsTurbo['red-default'],
      flexShrink: 0,
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: ctx.colorsTurbo['neutral-title-1'],
      marginBottom: 24,
      textAlign: 'center',
    },

    feeContainer: {
      marginTop: 20,
      marginBottom: 15,
    },
    feeRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    fee: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      fontFamily: 'SF Pro Rounded',
      color: ctx.colorsTurbo['neutral-secondary'],
    },
    availableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    divider: {
      width: 1,
      height: 28,
      backgroundColor: ctx.colorsTurbo['neutral-line'],
    },
    maxButtonWrapper: {
      padding: 4,
      backgroundColor: 'rgba(80, 210, 193, 0.12)',
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    maxButtonText: {
      color: '#50D2C1',
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 18,
      fontFamily: 'SF Pro Rounded',
    },
    tokenContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      padding: 4,
      backgroundColor: ctx.colorsTurbo['neutral-line'],
      borderRadius: 100,
      borderCurve: 'continuous',
      gap: 2,
    },
    tokenText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: ctx.colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    inputWrapper: {
      flex: 1,
    },
    tokenAmountHint: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '400',
      color: ctx.colorsTurbo['neutral-secondary'],
      marginTop: -4,
    },
    quickAmountRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 8,
    },
    quickAmountBtn: {
      flex: 1,
      height: 40,
      borderRadius: 8,
      borderCurve: 'continuous',
      backgroundColor: ctx.colorsTurbo['neutral-bg-5'],
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickAmountText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-body'],
    },
  };
});
