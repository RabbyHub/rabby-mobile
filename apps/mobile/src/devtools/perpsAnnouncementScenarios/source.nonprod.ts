import { isNonPublicProductionEnv } from '@/constant';
import { parsePerpsEvents } from '@/core/apis/perpsEvents';
import { zustandByMMKV } from '@/core/storage/mmkv';
import { perpsStore } from '@/hooks/perps/usePerpsStore';

import type {
  PerpsAnnouncementScenarioHandlers,
  PerpsAnnouncementScenarioSource,
} from './contracts';
import {
  findPerpsAnnouncementScenario,
  type PerpsAnnouncementScenarioContext,
} from './scenarios.nonprod';

type PerpsAnnouncementScenarioSetting = {
  enabled: boolean;
  scenarioId: string;
};

export const perpsAnnouncementScenarioSetting =
  zustandByMMKV<PerpsAnnouncementScenarioSetting>(
    '@PerpsAnnouncementScenarios',
    { enabled: false, scenarioId: 'priority' },
  );

let handlers: PerpsAnnouncementScenarioHandlers | null = null;

export const registerPerpsAnnouncementScenarioHandlers = (
  next: PerpsAnnouncementScenarioHandlers,
) => {
  handlers = next;
};

export const getPerpsAnnouncementScenarioContext =
  (): PerpsAnnouncementScenarioContext => {
    const state = perpsStore.getState();
    return {
      now: Math.floor(Date.now() / 1000),
      heldCoins: (state.currentClearinghouseState?.assetPositions ?? []).map(
        item => item.position.coin,
      ),
      hip3Coin:
        Object.keys(state.marketDataMap).find(coin => coin.includes(':')) ??
        null,
    };
  };

/** Null while the switch is off or the Live API scenario is picked. */
export const getPerpsAnnouncementScenarioSource =
  (): PerpsAnnouncementScenarioSource | null => {
    // Second gate: a selfhost-reg bundle installed under the production app
    // id still never serves mock announcements.
    if (!isNonPublicProductionEnv) {
      return null;
    }
    const { enabled, scenarioId } = perpsAnnouncementScenarioSetting.getState();
    const build = enabled
      ? findPerpsAnnouncementScenario(scenarioId)?.build
      : undefined;
    if (!build) {
      return null;
    }
    return {
      load: async () =>
        parsePerpsEvents(build(getPerpsAnnouncementScenarioContext())),
    };
  };

/** Applies a setting change and reloads the shared announcement list. */
export const updatePerpsAnnouncementScenarioSetting = (
  patch: Partial<PerpsAnnouncementScenarioSetting>,
) => {
  perpsAnnouncementScenarioSetting.setState(patch);
  return handlers?.refetch();
};

export const refetchPerpsAnnouncementScenario = () => handlers?.refetch();

export const resetPerpsAnnouncementDismissals = () =>
  handlers?.resetDismissed();
