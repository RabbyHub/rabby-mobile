import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type NativeNetworkProxyApplyResult = {
  applied: boolean;
  closedWebSockets: number;
};

export interface Spec extends TurboModule {
  /**
   * Apply a validated JSON config immediately. The config string is the same
   * shape as the persisted MMKV value, without the zustand `{state, version}`
   * wrapper.
   */
  applyConfig(configJson: string): Promise<NativeNetworkProxyApplyResult>;

  /**
   * Read `@RabbyNetworkProxyConfig` from `mmkv.default` and apply it natively.
   * Used for startup and diagnostics so native does not have to wait for JS.
   */
  reloadFromMMKV(): Promise<NativeNetworkProxyApplyResult>;
}

export default TurboModuleRegistry.get<Spec>('RabbyNetworkProxy');
