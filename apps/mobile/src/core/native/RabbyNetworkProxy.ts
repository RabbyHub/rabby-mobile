import NativeRabbyNetworkProxy from './specs/NativeRabbyNetworkProxy';
import { resolveNativeModule } from './utils';

const { RabbyNetworkProxy: nativeModule } = resolveNativeModule(
  'RabbyNetworkProxy',
  NativeRabbyNetworkProxy,
);

const RabbyNetworkProxy = Object.freeze({
  applyConfig: (configJson: string) => nativeModule.applyConfig(configJson),
  reloadFromMMKV: () => nativeModule.reloadFromMMKV(),
});

export default RabbyNetworkProxy;
