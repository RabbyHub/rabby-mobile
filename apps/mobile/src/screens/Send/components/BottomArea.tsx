import React, { useEffect } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useSendTokenRisks } from '../hooks/useSendTokenRisks';
import { View } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import {
  apiSendToken,
  SendTokenEvents,
  subscribeEvent,
  useSendTokenCanSubmit,
  useSendTokenFormValuesSelector,
  useSendTokenInternalShallowSelector,
  useSendTokenScreenChainToken,
  useSendTokenScreenStateShallowSelector,
} from '../hooks/useSendToken';
import { createGetStyles2024 } from '@/utils/styles';
import { ModalConfirmAllowTransfer } from '@/components/Address/SheetModalConfirmAllowTransfer';
import { ModalAddToContacts } from '@/components/Address/SheetModalAddToContacts';
import { apiBalance } from '@/core/apis';
import { Button } from '@/components2024/Button';
import { useTranslation } from 'react-i18next';

import { DirectSignBtn } from '@/components2024/DirectSignBtn';
import { useSignatureStore } from '@/components2024/MiniSignV2/state/useSignatureStore';
import { BottomRiskTip } from '@/components/SendLike/BottomRiskTip';
import { resolveBgColorByType } from '@/components2024/ScreenContainer/LinearGradientContainer';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { isGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

function BottomArea() {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const isFocused = useIsFocused();
  const canSubmit = useSendTokenCanSubmit();
  const to = useSendTokenFormValuesSelector(values => values.to);

  const {
    addressToAddAsContacts,
    toAddrDesc,
    toAddrDescFor,
    buildTxsCount,
    initialTokenReady,
    isSubmitLoading,
  } = useSendTokenScreenStateShallowSelector(state => ({
    addressToAddAsContacts: state.addressToAddAsContacts,
    toAddrDesc: state.toAddrDesc,
    toAddrDescFor: state.toAddrDescFor,
    buildTxsCount: state.buildTxsCount,
    initialTokenReady: state.initialTokenReady,
    isSubmitLoading: state.isSubmitLoading,
  }));

  const {
    account,
    canShowDirectSign,
    directSignBtnRef,
    disableItemCheck,
    fetchContactAccounts,
    formValuesRef,
    riskStore,
    handleIgnoreGasFeeChange,
    onBottomAreaLayout,
    onGasInfoDebouncedLoaded,
    saveCurrentFormValuesSnapshot,
    sendTokenEvents,
    submitForm,
    submitFormForConfirmation,
    toAddressInContactBook,
    toAddressPositiveTips,
  } = useSendTokenInternalShallowSelector(ctx => ({
    account: ctx.computed.account,
    canShowDirectSign: ctx.computed.canDirectSign,
    directSignBtnRef: ctx.directSignBtnRef,
    disableItemCheck: ctx.fns.disableItemCheck,
    fetchContactAccounts: ctx.fns.fetchContactAccounts,
    formValuesRef: ctx.formValuesRef,
    riskStore: ctx.riskStore,
    handleIgnoreGasFeeChange: ctx.callbacks.handleIgnoreGasFeeChange,
    onBottomAreaLayout: ctx.callbacks.onBottomAreaLayout,
    onGasInfoDebouncedLoaded: ctx.callbacks.onGasInfoDebouncedLoaded,
    saveCurrentFormValuesSnapshot: ctx.callbacks.saveCurrentFormValuesSnapshot,
    sendTokenEvents: ctx.sendTokenEvents,
    submitForm: ctx.callbacks.submitForm,
    submitFormForConfirmation: ctx.callbacks.submitFormForConfirmation,
    toAddressInContactBook: ctx.computed.toAddressInContactBook,
    toAddressPositiveTips: ctx.computed.toAddressPositiveTips,
  }));

  const { currentToken: screenCurrentToken } = useSendTokenScreenChainToken();
  const currentToken = initialTokenReady ? screenCurrentToken : null;

  const [isAllowTransferModalVisible, setIsAllowTransferModalVisible] =
    React.useState(false);

  const signatureStatus = useSignatureStore(state => state.status);
  const signatureDisabledProcess = useSignatureStore(
    state => !!state.ctx?.disabledProcess,
  );
  const signatureGasFeeTooHigh = useSignatureStore(
    state => !!state.ctx?.gasFeeTooHigh,
  );
  const txsCalcLength = useSignatureStore(state => state.ctx?.txsCalc?.length);
  const debouncedCalcCount = useDebouncedValue(txsCalcLength, 300);
  useEffect(() => {
    if (!debouncedCalcCount) {
      return;
    }
    if (debouncedCalcCount > 0) {
      onGasInfoDebouncedLoaded();
    }
  }, [debouncedCalcCount, onGasInfoDebouncedLoaded]);

  const isDirectSigning = signatureStatus === 'signing';
  const canDirectSign = !signatureDisabledProcess;
  const showRiskTipsForMiniSign = signatureGasFeeTooHigh;

  const addressDesc = isSameAddress(toAddrDescFor, to) ? toAddrDesc : undefined;
  const tokenCheck =
    addressDesc && currentToken && disableItemCheck(currentToken);
  const {
    warning,
    checked,
    setChecked,
    canSubmit: risksConfirmed,
    forceSignTx,
    refresh: fetchRisks,
    loading: loadingRisks,
  } = useSendTokenRisks({
    store: riskStore,
    account,
    to,
    token: currentToken,
    active: isFocused && initialTokenReady,
    hasPositiveTips: !!toAddressPositiveTips?.hasPositiveTips,
    addressDesc,
    tokenRisk: tokenCheck?.disable ? tokenCheck.simpleReason : undefined,
  });

  useEffect(() => {
    if (!isFocused) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const dispose = subscribeEvent(
      sendTokenEvents,
      SendTokenEvents.ON_SIGNED_SUCCESS,
      () => {
        if (isGasAccountDepositFlowActive()) {
          return;
        }
        fetchRisks();
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!isGasAccountDepositFlowActive()) {
            fetchRisks();
          }
        }, 5000);
      },
    );

    return () => {
      dispose();
      clearTimeout(timer);
    };
  }, [fetchRisks, sendTokenEvents, isFocused]);

  const disableSubmitDueToBasic =
    !canSubmit || !risksConfirmed || isSubmitLoading;

  return (
    <View onLayout={onBottomAreaLayout} style={[styles.bottomDockArea]}>
      <BottomRiskTip
        loadingRisks={loadingRisks && !warning}
        mostImportantRisks={warning ? [warning] : []}
        agreeRequiredChecked={checked}
        onToggleAgreeRequiredChecked={setChecked}
      />
      {canShowDirectSign && !forceSignTx ? (
        <DirectSignBtn
          ref={directSignBtnRef}
          // refresh  risk check
          key={buildTxsCount + ''}
          showTextOnLoading
          loadingType="circle"
          authTitle={t('page.whitelist.confirmPassword')}
          title={t('global.confirm')}
          onFinished={p => {
            handleIgnoreGasFeeChange(p?.ignoreGasFee || false);
            submitForm();
          }}
          onBeforeAuth={() => {
            // Disable input during authentication to prevent autofill
            // Save amount snapshot before authentication starts
            saveCurrentFormValuesSnapshot();
          }}
          onCancel={() => {
            formValuesRef.current.clear();
          }}
          onAuthModalDismiss={() => {
            formValuesRef.current.clear();
          }}
          disabled={
            disableSubmitDueToBasic || !canDirectSign || isDirectSigning
          }
          loading={isSubmitLoading}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE}
          type={'primary'}
          syncUnlockTime
          account={account}
          showHardWalletProcess
          showRiskTips={showRiskTipsForMiniSign && canSubmit}
          {...makeTestIDProps(E2E_ID.send.confirmButton)}
        />
      ) : (
        <Button
          disabled={disableSubmitDueToBasic}
          type="primary"
          title={'Send'}
          loading={isSubmitLoading}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
          onPress={() => {
            saveCurrentFormValuesSnapshot();
            submitFormForConfirmation();
          }}
          {...makeTestIDProps(E2E_ID.send.confirmButton)}
        />
      )}

      <ModalConfirmAllowTransfer
        toAddr={to}
        visible={isAllowTransferModalVisible}
        showAddToWhitelist={toAddressInContactBook}
        onFinished={() => {
          apiSendToken.putScreenState({ temporaryGrant: true });
          setIsAllowTransferModalVisible(false);
        }}
        onCancel={() => {
          setIsAllowTransferModalVisible(false);
        }}
      />

      <ModalAddToContacts
        addrToAdd={addressToAddAsContacts || ''}
        onFinished={async result => {
          apiSendToken.putScreenState({ addressToAddAsContacts: null });
          fetchContactAccounts();

          // trigger get balance of address
          apiBalance.getAddressBalance(result.contactAddrAdded, {
            force: true,
          });
        }}
        onCancel={() => {
          apiSendToken.putScreenState({ addressToAddAsContacts: null });
        }}
      />
    </View>
  );
}

export default React.memo(BottomArea);

const SIZES = {
  containerPt: BOTTOM_BUTTON_TOP_OFFSET,
  // height: 220,
};

const getStyle = createGetStyles2024(
  ({ safeAreaInsets, isLight, colors, colors2024 }) => {
    return {
      bottomDockArea: {
        bottom: 0,
        width: '100%',
        paddingHorizontal: 20,
        position: 'absolute',
        paddingTop: SIZES.containerPt,
        paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
        backgroundColor: resolveBgColorByType('bg1', {
          isLight: isLight ?? true,
          colors,
          colors2024,
        }),
        // ...makeDebugBorder(),
        // ...makeDevOnlyStyle({
        //   backgroundColor: 'blue',
        // }),
        // height: SIZES.height,
      },
    };
  },
);
