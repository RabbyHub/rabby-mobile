import { resolveNativeModule } from './utils';
import NativeRNFileHelpers from './specs/NativeRNFileHelpers';
import type {
  NativeAccessibleVisualMediaList,
  NativeAccessibleVisualMediaQueryOptions,
  NativeFileCapabilityRequestOptions,
  NativeFileCapabilitySnapshot,
  NativeImageThumbnailOptions,
} from './fileCapability';

const { RNFileHelpers: nativeModule } = resolveNativeModule(
  'RNFileHelpers',
  NativeRNFileHelpers,
);

const RNFileHelpers = Object.freeze({
  getFileCapabilitySnapshot:
    nativeModule.getFileCapabilitySnapshot ||
    ((): Promise<NativeFileCapabilitySnapshot> =>
      Promise.reject(
        new Error('RNFileHelpers.getFileCapabilitySnapshot is not available'),
      )),
  requestVisualMediaAccess:
    nativeModule.requestVisualMediaAccess ||
    ((_options?: NativeFileCapabilityRequestOptions) =>
      Promise.reject(
        new Error('RNFileHelpers.requestVisualMediaAccess is not available'),
      )),
  listAccessibleVisualMedia:
    nativeModule.listAccessibleVisualMedia ||
    ((_options?: NativeAccessibleVisualMediaQueryOptions) =>
      Promise.reject(
        new Error('RNFileHelpers.listAccessibleVisualMedia is not available'),
      )),
  createImageThumbnail:
    nativeModule.createImageThumbnail ||
    ((_options: NativeImageThumbnailOptions) =>
      Promise.reject(
        new Error('RNFileHelpers.createImageThumbnail is not available'),
      )),
});

export default RNFileHelpers;
