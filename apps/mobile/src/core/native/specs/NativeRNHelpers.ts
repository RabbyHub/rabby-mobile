import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';
import { ExtractMethods } from './types';

export type ShareFileOptions = {
  filePath: string;
  mimeType?: string;
  title?: string;
  subject?: string;
};

export type NativeBuildInfo = {
  BUILD_GIT_HASH?: string;
  BUILD_GIT_HASH_TIME?: string;
  BUILD_TIME?: string;
  BUILD_GIT_COMMITOR?: string;
  METRO_CACHE_ENABLED?: boolean;
};

export type GestureResidueRecord = {
  id: number;
  event: string;
  viewClass?: string;
  reactTag?: number;
  staleHandlerTags: number[];
  newHandlerTag?: number;
  leakedHandlerTags: number[];
  message?: string;
  at: number;
};

export type GestureResidueSnapshot = {
  enabled: boolean;
  residues: GestureResidueRecord[];
};

export interface Spec extends TurboModule {
  getConstants(): { buildInfo?: NativeBuildInfo };
  forceExitApp(): void;
  getGestureResidueSnapshot(): Promise<GestureResidueSnapshot>;
  setGestureResidueProbeEnabled(enabled: boolean): void;
  measureViewRelativeTo(
    anchorTag: number,
    viewportTag: number,
  ): Promise<{ x: number; y: number; width: number; height: number }>;
  androidTraceInstant(name: string): void;
  androidTraceBeginSection(name: string): void;
  androidTraceEndSection(): void;
  androidTraceBeginAsyncSection(name: string, cookie: number): void;
  androidTraceEndAsyncSection(name: string, cookie: number): void;
  androidTraceCounter(name: string, value: number): void;
  moveTaskToBack(): Promise<boolean>;
  setSensitiveClipboard(text: string): Promise<void>;
  shareFile(options: ShareFileOptions): Promise<void>;
  iosExcludeFileFromBackup(filePath: string): Promise<boolean>;
  /**
   * Decode QR codes from a local image file on device. When `deleteAfterDecode`
   * is true, the file is removed afterwards only if it lives in the app's own
   * temporary/cache directory.
   */
  decodeQRCodeFromImageFile(
    fileUri: string,
    deleteAfterDecode: boolean,
  ): Promise<string[]>;
}

export default TurboModuleRegistry.get<Spec>('RNHelpers');

export type Methods = ExtractMethods<Spec>;
