import React from 'react';
import { GasLessActivityToSign } from '@/components/Approval/components/FooterBar/GasLessComponents/GasLessActivityToSign';
import { GasLessNotEnough } from '@/components/Approval/components/FooterBar/GasLessComponents/GasLessNotEnough';
import { GasAccountTips } from '@/components/Approval/components/FooterBar/GasLessComponents/GasAccountTips';
import type { DirectSignGasTipsProps } from './useDirectSignGasRow';
export const renderDirectSignGasTips = ({
  showGasLessToSign,
  useGasLess,
  handleToggleGasless,
  gasLessConfig,
  showGasLessNotEnoughTip,
  isGasNotEnough,
  canGotoUseGasAccount,
  canDepositUseGasAccount,
  handleChangeGasAccount,
  onDepositPopupVisibleChange,
  handleTopUpWaitResult,
  showGasAccountTip,
  noCustomRPC,
  gasAccountAddress,
  gasAccountCost,
}: DirectSignGasTipsProps) => (
  <>
    {showGasLessToSign ? (
      <GasLessActivityToSign
        gasLessEnable={useGasLess}
        handleFreeGas={() => {
          handleToggleGasless(true);
        }}
        gasLessConfig={gasLessConfig}
      />
    ) : null}

    {showGasLessNotEnoughTip ? (
      <GasLessNotEnough
        inShowMore
        nativeTokenInsufficient={isGasNotEnough}
        canGotoUseGasAccount={canGotoUseGasAccount}
        canDepositUseGasAccount={canDepositUseGasAccount}
        onChangeGasAccount={handleChangeGasAccount}
        gasAccountAddress={gasAccountAddress}
        gasAccountCost={gasAccountCost}
        onDepositPopupVisibleChange={onDepositPopupVisibleChange}
        onWaitDepositResult={handleTopUpWaitResult}
      />
    ) : null}

    {showGasAccountTip ? (
      <GasAccountTips
        inShowMore
        gasAccountAddress={gasAccountAddress}
        gasAccountCost={gasAccountCost}
        onChangeGasAccount={handleChangeGasAccount}
        isWalletConnect={false}
        noCustomRPC={noCustomRPC}
        nativeTokenInsufficient={isGasNotEnough}
        onDepositPopupVisibleChange={onDepositPopupVisibleChange}
        onWaitDepositResult={handleTopUpWaitResult}
      />
    ) : null}
  </>
);
