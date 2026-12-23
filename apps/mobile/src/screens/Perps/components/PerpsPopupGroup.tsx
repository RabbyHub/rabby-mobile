import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useMemoizedFn } from 'ahooks';
import { UserAbstractionResp } from '@rabby-wallet/hyperliquid-sdk';
import { useShallow } from 'zustand/react/shallow';
import type { Account } from '@/core/startupServices/preference';
import { apisPerps } from '@/core/apis';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import type { HYPE_SEND_ASSET_TOKEN_MAP } from '@/constant/perps';
import { usePerpsPopupState } from '../hooks/usePerpsPopupState';
import { PerpsAccountSelectorPopup } from './PerpsAccountSelectorPopup';
import { PerpsAccountLogoutPopup } from './PerpsAccountLogoutPopup';
import { PerpsAgentsLimitModal } from './PerpsAgentsLimitModal';
import { PerpsGuidePopup } from './PerpsGuidePopup';
import { PerpsDepositPopup } from './PerpsDepositPopup';
import { PerpsWithdrawPopup } from './PerpsWithdrawPopup';
import { PerpsSpotSwapPopup } from './PerpsSpotSwapPopup';
import { PerpsRiskLevelPopup } from './PerpsPositionSection/PerpsRiskLevelPopup';
import { calculateDistanceToLiquidation } from './PerpsPositionSection/utils';
import { PerpsInvitePopup } from './PerpsInvitePopup';

export type RiskPopupData = {
  distanceLiquidation: number;
  isCross: boolean;
  direction: 'Long' | 'Short';
  currentPrice: number;
  pxDecimals: number;
  liquidationPrice: number;
};

const PerpsRiskLevelPopupHost: React.FC<{
  coin: string;
  onClose: () => void;
}> = ({ coin, onClose }) => {
  const { markPx, pxDecimals, position } = perpsStore(
    useShallow(s => {
      const market = s.marketDataMap[coin];
      const matched = s.currentClearinghouseState?.assetPositions?.find(
        item => item.position.coin === coin,
      );
      return {
        markPx: market?.markPx,
        pxDecimals: market?.pxDecimals,
        position: matched?.position,
      };
    }),
  );

  const riskPopupData = useMemo<RiskPopupData | null>(() => {
    if (!position) {
      return null;
    }
    const markPrice = Number(markPx || 0);
    const liquidationPrice = Number(position.liquidationPx || 0);
    const distanceLiquidation = calculateDistanceToLiquidation(
      position.liquidationPx,
      markPx,
    );
    return {
      distanceLiquidation,
      isCross: position.leverage.type === 'cross',
      direction: Number(position.szi || 0) > 0 ? 'Long' : 'Short',
      currentPrice: markPrice,
      pxDecimals: pxDecimals || 2,
      liquidationPrice,
    };
  }, [markPx, position, pxDecimals]);

  if (!riskPopupData) {
    return null;
  }

  return (
    <PerpsRiskLevelPopup
      isCross={riskPopupData.isCross}
      direction={riskPopupData.direction}
      visible={true}
      pxDecimals={riskPopupData.pxDecimals}
      onClose={onClose}
      distanceLiquidation={riskPopupData.distanceLiquidation}
      currentPrice={riskPopupData.currentPrice}
      liquidationPrice={riskPopupData.liquidationPrice}
    />
  );
};

type Props = {
  currentPerpsAccount: Account | null;
  onLogin: (account: Account) => Promise<void>;
  onLogout: () => void;
  onDeleteAgent: () => Promise<void>;
  onWithdraw: (
    amount: number | string,
    isHypeWithdraw: boolean,
    isUnifiedAccount: boolean,
    targetAsset: keyof typeof HYPE_SEND_ASSET_TOKEN_MAP,
  ) => Promise<boolean>;
  onSpotOrder: (...args: any[]) => any;
  onApproveStatus: (options?: { isHideToast?: boolean }) => Promise<void>;
  onSafeSetReference: () => Promise<void>;
  selectedRiskCoin: string | null;
  onCloseRiskPopup: () => void;
  isShowInvite: boolean | undefined;
  setIsShowInvite: (v: boolean) => void;
};

const PerpsPopupGroupComponent: React.FC<Props> = ({
  currentPerpsAccount,
  onLogin,
  onLogout,
  onDeleteAgent,
  onWithdraw,
  onSpotOrder,
  onApproveStatus,
  onSafeSetReference,
  selectedRiskCoin,
  onCloseRiskPopup,
  isShowInvite,
  setIsShowInvite,
}) => {
  const { t } = useTranslation();
  const isUnifiedAccount = perpsStore(
    s => s.userAbstraction === UserAbstractionResp.unifiedAccount,
  );
  const [popupState, setPopupState] = usePerpsPopupState();

  // Mount each bottom-sheet popup only once it is first opened, then keep it
  // mounted so programmatic close animations and internal caches (e.g. SpotSwap
  // quote TTL) remain intact. Hidden sheets are gated by StoreActivityBoundary
  // to pause activity-aware store updates while closed.
  const hasOpenedRef = useRef({
    login: false,
    logout: false,
    guide: false,
    deposit: false,
    withdraw: false,
    swap: false,
    invite: false,
  });
  if (popupState.isShowLoginPopup) {
    hasOpenedRef.current.login = true;
  }
  if (popupState.isShowLogoutPopup) {
    hasOpenedRef.current.logout = true;
  }
  if (popupState.isShowGuidePopup) {
    hasOpenedRef.current.guide = true;
  }
  if (popupState.isShowDepositPopup) {
    hasOpenedRef.current.deposit = true;
  }
  if (popupState.isShowWithdrawPopup) {
    hasOpenedRef.current.withdraw = true;
  }
  if (popupState.isShowSwapPopup) {
    hasOpenedRef.current.swap = true;
  }
  if (isShowInvite) {
    hasOpenedRef.current.invite = true;
  }

  const closeLogin = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowLoginPopup: false })),
  );
  const closeLogout = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowLogoutPopup: false })),
  );
  const closeDeleteAgent = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowDeleteAgentPopup: false })),
  );
  const confirmDeleteAgent = useMemoizedFn(() => {
    onDeleteAgent();
    closeDeleteAgent();
  });
  const closeGuide = useMemoizedFn(async () =>
    setPopupState(prev => ({ ...prev, isShowGuidePopup: false })),
  );
  const completeGuide = useMemoizedFn(() => {
    apisPerps.setHasDoneNewUserProcess(true);
    setPopupState(prev => ({ ...prev, isShowGuidePopup: false }));
  });
  const closeDeposit = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowDepositPopup: false })),
  );
  const closeWithdraw = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowWithdrawPopup: false })),
  );
  const handleWithdraw = useMemoizedFn(
    async (
      amount: string,
      isHypeWithdraw: boolean,
      targetAsset: keyof typeof HYPE_SEND_ASSET_TOKEN_MAP,
    ) => {
      await onWithdraw(amount, isHypeWithdraw, isUnifiedAccount, targetAsset);
      closeWithdraw();
    },
  );
  const closeSwap = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowSwapPopup: false })),
  );
  const openDepositFromSwap = useMemoizedFn(() =>
    setPopupState(prev => ({ ...prev, isShowDepositPopup: true })),
  );
  const closeInvite = useMemoizedFn(() => setIsShowInvite(false));
  const handleInvite = useMemoizedFn(async () => {
    await onApproveStatus({ isHideToast: true });
    await onSafeSetReference();
    setIsShowInvite(false);
  });

  return (
    <>
      {hasOpenedRef.current.login ? (
        <StoreActivityBoundary
          active={popupState.isShowLoginPopup}
          label="perps-simple-login-popup">
          <PerpsAccountSelectorPopup
            visible={popupState.isShowLoginPopup}
            onClose={closeLogin}
            value={currentPerpsAccount}
            onChange={onLogin}
            title={t('page.perps.selectAccountTitle')}
          />
        </StoreActivityBoundary>
      ) : null}
      {hasOpenedRef.current.logout ? (
        <PerpsAccountLogoutPopup
          visible={popupState.isShowLogoutPopup}
          onClose={closeLogout}
          onLogout={onLogout}
          account={currentPerpsAccount}
        />
      ) : null}
      <PerpsAgentsLimitModal
        visible={popupState.isShowDeleteAgentPopup}
        onCancel={closeDeleteAgent}
        onConfirm={confirmDeleteAgent}
      />
      {hasOpenedRef.current.guide ? (
        <PerpsGuidePopup
          visible={popupState.isShowGuidePopup}
          onClose={closeGuide}
          onComplete={completeGuide}
        />
      ) : null}
      {hasOpenedRef.current.deposit ? (
        <StoreActivityBoundary
          active={popupState.isShowDepositPopup}
          label="perps-simple-deposit-popup">
          <PerpsDepositPopup
            account={currentPerpsAccount}
            visible={popupState.isShowDepositPopup}
            onClose={closeDeposit}
          />
        </StoreActivityBoundary>
      ) : null}
      {hasOpenedRef.current.withdraw ? (
        <StoreActivityBoundary
          active={popupState.isShowWithdrawPopup}
          label="perps-simple-withdraw-popup">
          <PerpsWithdrawPopup
            visible={popupState.isShowWithdrawPopup}
            onWithdraw={handleWithdraw}
            onClose={closeWithdraw}
          />
        </StoreActivityBoundary>
      ) : null}
      {hasOpenedRef.current.swap ? (
        <StoreActivityBoundary
          active={popupState.isShowSwapPopup}
          label="perps-simple-swap-popup">
          <PerpsSpotSwapPopup
            visible={popupState.isShowSwapPopup}
            onClose={closeSwap}
            onSpotOrder={onSpotOrder}
            onSwapSuccess={() => {
              // Balance refreshed via WebSocket subscription
            }}
            onDepositPress={openDepositFromSwap}
          />
        </StoreActivityBoundary>
      ) : null}
      {selectedRiskCoin ? (
        <PerpsRiskLevelPopupHost
          coin={selectedRiskCoin}
          onClose={onCloseRiskPopup}
        />
      ) : null}
      {hasOpenedRef.current.invite ? (
        <PerpsInvitePopup
          visible={isShowInvite}
          onClose={closeInvite}
          onInvite={handleInvite}
        />
      ) : null}
    </>
  );
};

export const PerpsPopupGroup = React.memo(PerpsPopupGroupComponent);
