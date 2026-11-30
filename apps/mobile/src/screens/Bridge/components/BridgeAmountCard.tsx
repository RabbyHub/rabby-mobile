import BigNumber from 'bignumber.js';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  useAmountForm,
  useAmountFormValue,
} from '@/screens/SwapBridge/state/amountForm';
import { trigger } from 'react-native-haptic-feedback';

import type { Account } from '@/core/startupServices/preference';
import { useValueFromSharedValue } from '@/hooks/reanimated';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';
import { CHAINS_ENUM } from '@debank/common';
import {
  tokenAmountBn,
  type SliderAmountResult,
} from '@/screens/SwapBridge/state/swapFormMath';
import { shouldReplayPendingSlider } from '@/screens/Swap/hooks/pendingSlider';

import BridgeToken from './BridgeToken';

const HAPTIC_STEPS = [0, 50, 100];

type BridgeAmountCardProps = {
  sceneActive?: boolean;
  disabled?: boolean;
  account: Account | null;
  chain?: CHAINS_ENUM;
  token?: TokenItemMaybeWithOwner;
  isMaxRef?: React.MutableRefObject<boolean>;
  clickMaxBtnCount?: number;
  handleMax: () => void;
  onSliderScrollEnabledChange?: (enabled: boolean) => void;
  onChangeToken: (token: TokenItemMaybeWithOwner) => void;
  onChangeChain: (chain: CHAINS_ENUM) => void;
  onInputChange: (value: string) => void;
  excludeChains?: CHAINS_ENUM[];
  resolveSliderAmount: (value: number) => SliderAmountResult | null;
};

export const BridgeAmountCard = React.memo(function BridgeAmountCard(
  props: BridgeAmountCardProps,
) {
  const { store: bridgeAmountStore, control: bridgeAmountControl } =
    useAmountForm();
  const active = props.sceneActive ?? true;
  const sliderValue = useValueFromSharedValue(bridgeAmountControl, active);
  const isDragging = useAmountFormValue(state => state.isDragging);
  const draft = useAmountFormValue(state => state.draft);
  const pendingSlider = useAmountFormValue(state => state.pendingSlider);
  const actions = bridgeAmountStore.getState().actions;
  const { resolveSliderAmount, token } = props;

  const displayValue = isDragging
    ? resolveSliderAmount(sliderValue)?.amount ?? ''
    : draft;

  const insufficient = useMemo(() => {
    const amount = new BigNumber(displayValue || 0);
    if (!props.token) {
      return new BigNumber(0).lt(amount);
    }
    return tokenAmountBn(props.token).lt(amount);
  }, [displayValue, props.token]);

  const previousSliderRef = useRef(0);
  useEffect(() => {
    if (!isDragging) {
      return;
    }
    if (
      sliderValue !== previousSliderRef.current &&
      HAPTIC_STEPS.includes(sliderValue)
    ) {
      trigger('impactLight', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    previousSliderRef.current = sliderValue;
  }, [isDragging, sliderValue]);

  const handleGestureStart = useCallback(() => {
    previousSliderRef.current = sliderValue;
    actions.beginSlider();
  }, [actions, sliderValue]);

  const commitSliderValue = useCallback(
    (value: number) => {
      const resolved = resolveSliderAmount(value);
      if (!resolved) {
        return false;
      }
      if (tokenAmountBn(token).isZero()) {
        actions.resetAmount();
        return true;
      }
      actions.endSlider({
        draft: resolved.amount,
        isMax: value === 100,
        passGasPrice: resolved.useGasPrice,
      });
      return true;
    },
    [actions, resolveSliderAmount, token],
  );

  const handleGestureComplete = useCallback(
    (value: number) => {
      if (!bridgeAmountStore.getState().isDragging) {
        return;
      }
      // The from token (and its balance) may not be loaded yet when the page is
      // just opened. The gesture still moves the slider, so remember it instead
      // of dropping it, and commit it as soon as the token is available.
      if (!commitSliderValue(value)) {
        actions.deferSlider({
          value,
          tokenId: token?.id,
          chainId: token?.chain,
        });
      }
    },
    [actions, commitSliderValue, bridgeAmountStore, token?.chain, token?.id],
  );

  useEffect(() => {
    if (
      !pendingSlider ||
      !token ||
      bridgeAmountStore.getState().pendingSlider !== pendingSlider
    ) {
      return;
    }
    if (!shouldReplayPendingSlider(pendingSlider, token)) {
      actions.clearPendingSlider();
      return;
    }
    commitSliderValue(pendingSlider.value);
  }, [actions, pendingSlider, bridgeAmountStore, token, commitSliderValue]);

  return (
    <BridgeToken
      type={'from'}
      sceneActive={props.sceneActive}
      disabled={props.disabled}
      account={props.account}
      chain={props.chain}
      token={props.token}
      isMaxRef={props.isMaxRef}
      clickMaxBtnCount={props.clickMaxBtnCount}
      handleMax={props.handleMax}
      onSliderScrollEnabledChange={props.onSliderScrollEnabledChange}
      onChangeToken={props.onChangeToken}
      onChangeChain={props.onChangeChain}
      value={displayValue}
      onInputChange={props.onInputChange}
      excludeChains={props.excludeChains}
      inSufficient={insufficient}
      slider={sliderValue}
      controlValue={active ? bridgeAmountControl : undefined}
      onGestureStart={handleGestureStart}
      onGestureComplete={handleGestureComplete}
    />
  );
});
