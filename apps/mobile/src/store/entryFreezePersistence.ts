import { zustandByMMKV } from '@/core/storage/mmkv';
import { APP_VERSIONS } from '@/constant';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

import { entryFreezeStore, type EntryFreezeSetting } from './entryFreeze';

type EntryFreezePersistedState = {
  entryFreeze: EntryFreezeSetting;
};

if (isNonProductionDiagnosticsEnabled) {
  const currentAppVersion = APP_VERSIONS?.fromJs ?? 'unknown';

  const persistedStore = zustandByMMKV<EntryFreezePersistedState>(
    '@EntryFreezeSettings',
    {
      entryFreeze: {
        appVersion: currentAppVersion,
        enabled: true,
      },
    },
  );

  entryFreezeStore
    .getState()
    .hydrate(persistedStore.getState().entryFreeze, currentAppVersion);

  // Write the version-resolved default back once, so an app version bump does
  // not leave the persisted slot on an old version forever.
  persistedStore.setState({
    entryFreeze: entryFreezeStore.getState().entryFreeze,
  });

  entryFreezeStore.subscribe(state => {
    persistedStore.setState({ entryFreeze: state.entryFreeze });
  });
}
