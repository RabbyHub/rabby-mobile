import { useEffect, useState } from 'react';
import RNFileHelpers from '@/core/native/RNFileHelpers';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { logger } from '@/utils/logger';
import {
  BROWSER_TAB_THUMBNAIL_SUFFIX,
  getBrowserTabThumbnailFilePath,
  getBrowserTabThumbnailUri,
  getViewShotUri,
} from '@/utils/browser';

// A card screenshot is rendered inside a ~180x168pt tile with cover cropping.
// Capturing at screen resolution keeps the file small but makes first display
// decode a full-screen bitmap; a 540x504 thumbnail matches the largest 3x tile
// and avoids decoding the rest of the screen.
const THUMBNAIL_MAX_WIDTH = 540;
const THUMBNAIL_MAX_HEIGHT = 504;
const THUMBNAIL_QUALITY = 0.68;

const thumbnailTasks = new Map<string, Promise<string>>();
const readyThumbnails = new Set<string>();

function usesGeneratedThumbnail(viewShot?: string) {
  return !!viewShot && !viewShot.startsWith('data:');
}

function isThumbnailSource(viewShot?: string) {
  return !!viewShot && viewShot.endsWith(BROWSER_TAB_THUMBNAIL_SUFFIX);
}

function getDirectUri(viewShot?: string) {
  if (!viewShot) {
    return null;
  }
  if (!usesGeneratedThumbnail(viewShot) || isThumbnailSource(viewShot)) {
    return getViewShotUri(viewShot);
  }
  return null;
}

function getInitialUri(viewShot?: string) {
  if (!viewShot) {
    return null;
  }
  if (!usesGeneratedThumbnail(viewShot)) {
    return getViewShotUri(viewShot);
  }
  // A page captured by this version already derived its thumbnail. Starting
  // with that URI avoids waiting for a native existence check before FastImage
  // can begin decoding; missing legacy thumbnails fall back in the card.
  return getBrowserTabThumbnailUri(viewShot);
}

export function ensureBrowserTabThumbnail(viewShot: string) {
  if (!usesGeneratedThumbnail(viewShot) || isThumbnailSource(viewShot)) {
    return Promise.resolve(getViewShotUri(viewShot));
  }

  const existingTask = thumbnailTasks.get(viewShot);
  if (existingTask) {
    return existingTask;
  }

  const task = RNFileHelpers.createImageThumbnail({
    sourceUri: getViewShotUri(viewShot),
    outputPath: getBrowserTabThumbnailFilePath(viewShot),
    maxWidth: THUMBNAIL_MAX_WIDTH,
    maxHeight: THUMBNAIL_MAX_HEIGHT,
    quality: THUMBNAIL_QUALITY,
    mode: 'cover',
  })
    .then(uri => {
      readyThumbnails.add(viewShot);
      return uri;
    })
    .catch(error => {
      thumbnailTasks.delete(viewShot);
      if (isNonProductionDiagnosticsEnabled) {
        logger.warn(
          '[browser-tab-thumbnail]',
          JSON.stringify({
            viewShot,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
      throw error;
    });
  thumbnailTasks.set(viewShot, task);
  return task;
}

/**
 * Resolves the small display copy of a browser tab screenshot. Legacy tabs
 * store a full-screen capture, so the first display derives and caches a
 * thumbnail on a native worker; already-derived captures resolve directly.
 */
export function useBrowserTabThumbnailUri(viewShot?: string) {
  const [resolved, setResolved] = useState<{
    source?: string;
    uri: string | null;
  }>(() => {
    return {
      source: viewShot,
      uri: getInitialUri(viewShot),
    };
  });

  useEffect(() => {
    if (!viewShot) {
      setResolved(prev =>
        prev.source === undefined && prev.uri === null
          ? prev
          : { source: undefined, uri: null },
      );
      return;
    }

    const directUri = getDirectUri(viewShot);
    if (directUri) {
      setResolved(prev =>
        prev.source === viewShot && prev.uri === directUri
          ? prev
          : { source: viewShot, uri: directUri },
      );
      return;
    }

    if (readyThumbnails.has(viewShot)) {
      setResolved(prev =>
        prev.source === viewShot
          ? prev
          : { source: viewShot, uri: getInitialUri(viewShot) },
      );
      return;
    }

    let active = true;
    setResolved(prev =>
      prev.source === viewShot && prev.uri !== null
        ? prev
        : { source: viewShot, uri: getInitialUri(viewShot) },
    );
    ensureBrowserTabThumbnail(viewShot)
      .then(nextUri => {
        if (active) {
          setResolved(prev =>
            prev.source === viewShot && prev.uri === nextUri
              ? prev
              : { source: viewShot, uri: nextUri },
          );
        }
      })
      .catch(() => {
        if (active) {
          // Keep the card usable if the native thumbnail path is unavailable.
          setResolved({
            source: viewShot,
            uri: getViewShotUri(viewShot),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [viewShot]);

  return resolved.source === viewShot ? resolved.uri : null;
}
