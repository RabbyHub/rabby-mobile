import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockCreateImageThumbnail = jest.fn();

jest.mock('@/core/native/RNFileHelpers', () => ({
  __esModule: true,
  default: {
    createImageThumbnail: (...args: unknown[]) =>
      mockCreateImageThumbnail(...args),
  },
}));

jest.mock('@/utils/browser', () => ({
  BROWSER_TAB_THUMBNAIL_SUFFIX: '.thumb-cover.jpg',
  getViewShotUri: (fileName: string) =>
    fileName.startsWith('data:') ? fileName : `file:///documents/${fileName}`,
  getBrowserTabThumbnailFilePath: (fileName: string) =>
    `/documents/${fileName.replace(/\.jpg$/, '.thumb-cover.jpg')}`,
  getBrowserTabThumbnailUri: (fileName: string) =>
    `file:///documents/${fileName.replace(/\.jpg$/, '.thumb-cover.jpg')}`,
}));

import {
  ensureBrowserTabThumbnail,
  useBrowserTabThumbnailUri,
} from './useBrowserTabThumbnail';

describe('useBrowserTabThumbnailUri', () => {
  beforeEach(() => {
    mockCreateImageThumbnail.mockReset();
  });

  it('starts optimistically with the thumbnail uri and derives a legacy capture once', async () => {
    let resolveThumbnail: (uri: string) => void = () => {};
    mockCreateImageThumbnail.mockImplementation(
      () =>
        new Promise<string>(resolve => {
          resolveThumbnail = resolve;
        }),
    );
    const view = renderHook(() => useBrowserTabThumbnailUri('shot-1.jpg'));

    expect(view.result.current).toBe(
      'file:///documents/shot-1.thumb-cover.jpg',
    );
    expect(mockCreateImageThumbnail).toHaveBeenCalledWith({
      sourceUri: 'file:///documents/shot-1.jpg',
      outputPath: '/documents/shot-1.thumb-cover.jpg',
      maxWidth: 540,
      maxHeight: 504,
      quality: 0.68,
      mode: 'cover',
    });

    await act(async () => {
      resolveThumbnail('file:///documents/resolved-shot-1.thumb-cover.jpg');
      await Promise.resolve();
    });

    expect(view.result.current).toBe(
      'file:///documents/resolved-shot-1.thumb-cover.jpg',
    );
  });

  it('deduplicates concurrent thumbnail work for the same screenshot', async () => {
    mockCreateImageThumbnail.mockResolvedValue(
      'file:///documents/shot-2.thumb-cover.jpg',
    );

    const first = ensureBrowserTabThumbnail('shot-2.jpg');
    const second = ensureBrowserTabThumbnail('shot-2.jpg');

    expect(second).toBe(first);
    await expect(first).resolves.toBe(
      'file:///documents/shot-2.thumb-cover.jpg',
    );
    expect(mockCreateImageThumbnail).toHaveBeenCalledTimes(1);
  });

  it('falls back to the original screenshot when thumbnail generation fails', async () => {
    mockCreateImageThumbnail.mockRejectedValue(new Error('decode failed'));
    const view = renderHook(() => useBrowserTabThumbnailUri('shot-3.jpg'));

    await waitFor(() => {
      expect(view.result.current).toBe('file:///documents/shot-3.jpg');
    });
  });

  it('skips a native check once the thumbnail has already been derived', async () => {
    mockCreateImageThumbnail.mockResolvedValue(
      'file:///documents/shot-ready.thumb-cover.jpg',
    );
    await ensureBrowserTabThumbnail('shot-ready.jpg');
    mockCreateImageThumbnail.mockClear();

    const view = renderHook(() => useBrowserTabThumbnailUri('shot-ready.jpg'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(view.result.current).toBe(
      'file:///documents/shot-ready.thumb-cover.jpg',
    );
    expect(mockCreateImageThumbnail).not.toHaveBeenCalled();
  });

  it('uses direct uris without invoking the native thumbnailer', () => {
    const dataUri = 'data:image/png;base64,abc';
    const dataView = renderHook(() => useBrowserTabThumbnailUri(dataUri));
    const thumbnailView = renderHook(() =>
      useBrowserTabThumbnailUri('shot-4.thumb-cover.jpg'),
    );

    expect(dataView.result.current).toBe(dataUri);
    expect(thumbnailView.result.current).toBe(
      'file:///documents/shot-4.thumb-cover.jpg',
    );
    expect(mockCreateImageThumbnail).not.toHaveBeenCalled();
  });
});
