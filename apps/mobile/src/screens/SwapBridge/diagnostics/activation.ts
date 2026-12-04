import { useEffect, useRef } from 'react';
import type { SwapBridgeTab } from '@/navigation-type';
import { useFeatureActivationDiagnostics } from '@/hooks/useFeatureActivationDiagnostics';
import {
  ensureFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';

export function SwapBridgeActivationProbe({
  activeTab,
}: {
  activeTab: SwapBridgeTab;
}) {
  useFeatureActivationDiagnostics(activeTab);
  return null;
}

export function useSwapBridgeRouteRenderMark(initialTab: SwapBridgeTab) {
  const didMarkRouteRender = useRef(false);
  if (!didMarkRouteRender.current) {
    didMarkRouteRender.current = true;
    const cycleId = ensureFeatureActivation(
      initialTab,
      'swap_bridge_route_render_fallback',
    );
    markFeatureActivation(initialTab, 'route-render-start', {
      cycleId,
      reason: 'swap_bridge_route_render_started',
    });
  }
}

export function useSwapBridgeContentRenderMark(activeTab: SwapBridgeTab) {
  const didMarkContentRender = useRef(false);
  if (!didMarkContentRender.current) {
    didMarkContentRender.current = true;
    const activationCycleId = ensureFeatureActivation(
      activeTab,
      'swap_bridge_content_render_fallback',
    );
    markFeatureActivation(activeTab, 'content-render-start', {
      cycleId: activationCycleId,
      reason: 'swap_bridge_content_render_started',
    });
  }
}

export function SwapActivationDataProbe({
  currentAddress,
  payTokenChain,
  payTokenId,
  receiveTokenChain,
  receiveTokenId,
}: {
  currentAddress?: string;
  payTokenChain?: string;
  payTokenId?: string;
  receiveTokenChain?: string;
  receiveTokenId?: string;
}) {
  useEffect(() => {
    if (!currentAddress || !payTokenId || !receiveTokenId) {
      return;
    }

    const cycleId = ensureFeatureActivation('swap', 'swap_data_probe');
    markFeatureActivation('swap', 'data-ready', {
      cycleId,
      reason: 'swap_token_pair_ready',
      detail: `${payTokenChain}:${payTokenId}->${receiveTokenChain}:${receiveTokenId}`,
    });
  }, [
    currentAddress,
    payTokenChain,
    payTokenId,
    receiveTokenChain,
    receiveTokenId,
  ]);

  return null;
}

export function BridgeActivationDataProbe({
  currentAddress,
  fromChainReady,
  fromTokenChain,
  fromTokenId,
  toChainReady,
  toTokenChain,
  toTokenId,
}: {
  currentAddress?: string;
  fromChainReady: boolean;
  fromTokenChain?: string;
  fromTokenId?: string;
  toChainReady: boolean;
  toTokenChain?: string;
  toTokenId?: string;
}) {
  useEffect(() => {
    if (
      !currentAddress ||
      !fromChainReady ||
      !fromTokenId ||
      !toChainReady ||
      !toTokenId
    ) {
      return;
    }

    const cycleId = ensureFeatureActivation('bridge', 'bridge_data_probe');
    markFeatureActivation('bridge', 'data-ready', {
      cycleId,
      reason: 'bridge_token_pair_ready',
      detail: `${fromTokenChain}:${fromTokenId}->${toTokenChain}:${toTokenId}`,
    });
  }, [
    currentAddress,
    fromChainReady,
    fromTokenChain,
    fromTokenId,
    toChainReady,
    toTokenChain,
    toTokenId,
  ]);

  return null;
}
