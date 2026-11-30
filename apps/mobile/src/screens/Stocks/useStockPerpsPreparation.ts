import { useEffect, useRef } from 'react';
import { InteractionManager } from 'react-native';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
import { buildPerpsProMarket } from '@/screens/PerpsPro/model/market';

type IntentOwner =
  typeof import('@/screens/PerpsPro/scene/perpsProEntryIntent');

export function useStockPerpsPreparation(coin: string, active: boolean) {
  const intentOwner = useRef<IntentOwner | null>(null);
  const address = perpsStore(s => s.currentPerpsAccount?.address);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      void prepareTransactionNavigatorForPerpsNavigation().catch(
        () => undefined,
      );
      void import(
        '@/screens/PerpsPro/scene/perpsProZeroAddressLeverageBaseline'
      )
        .then(owner => {
          if (!cancelled)
            return owner.prefetchPerpsProLeverageSources(coin, address);
        })
        .catch(() => undefined);
      void import('@/screens/PerpsPro/scene/perpsProEntryIntent')
        .then(owner => {
          if (!cancelled) intentOwner.current = owner;
        })
        .catch(() => undefined);
    });
    return () => {
      cancelled = true;
      task.cancel();
      intentOwner.current = null;
    };
  }, [active, address, coin]);

  // Ownership transfers to the navigation host at click; unmounting this card
  // must not cancel the intent during the sheet's dismiss animation.
  return () => {
    const market = perpsStore.getState().marketDataMap[coin];
    return active && market && intentOwner.current
      ? intentOwner.current.prewarmPerpsProRealtimeIntent(
          buildPerpsProMarket(market),
        )
      : () => undefined;
  };
}
