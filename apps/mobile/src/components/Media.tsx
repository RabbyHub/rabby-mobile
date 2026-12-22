import { IconPlay } from '@/assets/icons/nft';
import { AppColorsVariants } from '@/constant/theme';
import { useThemeColors } from '@/hooks/theme';
import { useSwitch } from '@/hooks/useSwitch';
import React, {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Platform,
  StyleSheet,
  TouchableOpacityProps,
  View,
  ViewStyle,
} from 'react-native';
import FastImage, { FastImageProps, ImageStyle } from 'react-native-fast-image';
import Video, { VideoRef } from 'react-native-video';
import { CustomTouchableOpacity } from './CustomTouchableOpacity';
import { NFTItem } from '@rabby-wallet/rabby-api/dist/types';
import { Skeleton } from '@rneui/themed';
import RNFS, {
  type SafeSvgResult,
  type SafeSvgVariant,
} from '@rabby-wallet/react-native-fs';
import {
  getTrustedSafeSvgUrl,
  isDebankMediaUrl,
} from '@/utils/trustedMediaUrl';
import { logger } from '@/utils/logger';
import { setLocalFileLoggingEnabled } from '@/utils/logging/settings';

const RESVG_PERF_PROBE_ENABLED =
  process.env.NODE_ENV !== 'test' &&
  (__DEV__ || process.env.RABBY_MOBILE_BUILD_ENV === 'regression');

export enum MEDIA_TYPE {
  IMAGE = 'image',
  IMAGE_URL = 'image_url',
  VIDEO_URL = 'video_url',
  AUDIO_URL = 'audio_url',
}

interface MediaProps {
  src?: string;
  thumbnail?: string;
  poster?: string;
  type?: MEDIA_TYPE | NFTItem['content_type'];
  failedPlaceholder?: ReactNode;
  /** Keep compact previews steady while SVG media is being resolved. */
  loadingPlaceholder?: ReactNode;
  style?: ViewStyle;
  mediaStyle?: ImageStyle;
  handleSuccess?(): void;
  handleError?(): void;
  playable?: boolean;
  playIconSize?: number;
  safeSvgVariant?: SafeSvgVariant;
}

const getValidLink = (link?: string) => {
  return link && link.startsWith('http') && isDebankMediaUrl(link)
    ? link
    : undefined;
};

const SUPPORT_IMAGE_TYPE = ['.png', '.jpg', '.jpeg', '.gif', '.ico'];

const checkImageLink = (link?: string) => {
  return getValidLink(link) &&
    SUPPORT_IMAGE_TYPE.some(x => link?.toLowerCase().endsWith(x))
    ? link
    : undefined;
};

type SafeSvgState =
  | { status: 'idle' }
  | { status: 'resolving' }
  | SafeSvgResult;

const SAFE_SVG_SKELETON_TIMEOUT_MS = 1500;

export const Media = ({
  type = MEDIA_TYPE.IMAGE_URL,
  src,
  poster,
  failedPlaceholder,
  loadingPlaceholder,
  handleSuccess,
  handleError,
  style,
  mediaStyle,
  playable = false,
  thumbnail,
  playIconSize,
  safeSvgVariant = 'thumbnail',
  onPress,
  resizeMode,
}: MediaProps &
  Pick<TouchableOpacityProps, 'onPress'> &
  Pick<FastImageProps, 'resizeMode'>) => {
  const colors = useThemeColors();
  const styles = useMemo(() => getStyle(colors), [colors]);
  // const isFocused = useIsFocused();

  const Component: typeof React.Component | React.FC = useMemo(
    () => (onPress ? CustomTouchableOpacity : View),
    [onPress],
  );

  const ref = useRef<VideoRef>(null);
  const { turnOff } = useSwitch(true);
  const {
    on: failed,
    turnOff: loadingSucceed,
    turnOn: loadingFail,
  } = useSwitch(false);
  const {
    on: pause,
    toggle,
    turnOn: pauseTurnOn,
    turnOff: pauseTurnOff,
  } = useSwitch(true);
  const [safeSvgState, setSafeSvgState] = useState<SafeSvgState>({
    status: 'idle',
  });
  const [showSafeSvgSkeleton, setShowSafeSvgSkeleton] = useState(false);
  const handleErrorRef = useRef(handleError);
  handleErrorRef.current = handleError;

  const reportError = useCallback(() => {
    handleErrorRef.current?.();
  }, []);

  const _src = useMemo(() => getValidLink(src), [src]);
  const _thumbnail = useMemo(() => checkImageLink(thumbnail), [thumbnail]);
  const _poster = useMemo(() => checkImageLink(poster), [poster]);

  const safeSvgUrl = useMemo(() => {
    if (type !== MEDIA_TYPE.IMAGE && type !== MEDIA_TYPE.IMAGE_URL) {
      return undefined;
    }
    // Keep the existing DeBank-host privacy boundary for every production
    // media fetch. Trusted SVGs are then validated and rasterized natively.
    return [thumbnail, src].map(getTrustedSafeSvgUrl).find(Boolean);
  }, [src, thumbnail, type]);
  const invalidImageSource =
    (type === MEDIA_TYPE.IMAGE || type === MEDIA_TYPE.IMAGE_URL) &&
    !safeSvgUrl &&
    !_src;

  useEffect(() => {
    if (invalidImageSource) {
      reportError();
    }
  }, [invalidImageSource, reportError]);

  useEffect(() => {
    let active = true;
    loadingSucceed();
    if (!safeSvgUrl) {
      setSafeSvgState({ status: 'idle' });
      setShowSafeSvgSkeleton(false);
      return () => {
        active = false;
      };
    }

    if (RESVG_PERF_PROBE_ENABLED) {
      setLocalFileLoggingEnabled(true);
    }
    setSafeSvgState({ status: 'resolving' });
    setShowSafeSvgSkeleton(true);
    const skeletonTimer = setTimeout(() => {
      if (active) {
        setShowSafeSvgSkeleton(false);
      }
    }, SAFE_SVG_SKELETON_TIMEOUT_MS);

    if (!RNFS.isSafeSvgRasterizationAvailable()) {
      setSafeSvgState({
        status: 'failed',
        reason: 'native_unavailable',
      });
      setShowSafeSvgSkeleton(false);
      reportError();
    } else {
      const perfStartedAt = Date.now();
      RNFS.resolveSvg({ url: safeSvgUrl, variant: safeSvgVariant })
        .then(result => {
          if (RESVG_PERF_PROBE_ENABLED) {
            logger.info('[resvg-perf]', {
              variant: safeSvgVariant,
              ms: Date.now() - perfStartedAt,
              status: result.status,
              width: result.status === 'ready' ? result.width : 0,
              height: result.status === 'ready' ? result.height : 0,
              cacheHit: result.status === 'ready' ? result.cacheHit : false,
              reason: result.status === 'failed' ? result.reason : undefined,
              urlTail: safeSvgUrl.slice(-48),
            });
          }
          if (active) {
            setSafeSvgState(result);
            if (result.status === 'failed') {
              setShowSafeSvgSkeleton(false);
              reportError();
            }
          }
        })
        .catch(() => {
          if (active) {
            setSafeSvgState({
              status: 'failed',
              reason: 'native_error',
            });
            setShowSafeSvgSkeleton(false);
            reportError();
          }
        });
    }

    return () => {
      active = false;
      clearTimeout(skeletonTimer);
    };
  }, [loadingSucceed, reportError, safeSvgUrl, safeSvgVariant]);

  const imageUrl = useMemo(
    () =>
      safeSvgState.status === 'ready'
        ? safeSvgState.uri
        : safeSvgUrl
        ? undefined
        : _thumbnail || _src,
    [_src, _thumbnail, safeSvgState, safeSvgUrl],
  );

  // for image
  const source = useMemo(
    () => ({
      uri: imageUrl,
    }),
    [imageUrl],
  );

  // for video
  const thumbnailSource = useMemo(
    () => ({
      uri: _thumbnail,
    }),
    [_thumbnail],
  );

  const srcSource = useMemo(() => ({ uri: _src }), [_src]);

  const onSuccess = useCallback(() => {
    turnOff();
    loadingSucceed();
    setShowSafeSvgSkeleton(false);
    handleSuccess && handleSuccess();
  }, [handleSuccess, loadingSucceed, turnOff]);

  const onError = useCallback(() => {
    turnOff();
    loadingFail();
    reportError();
  }, [loadingFail, reportError, turnOff]);

  const changePlay = useCallback(() => {
    // End of playback: seek back to the first frame and pause explicitly.
    // Toggling would restart the clip when the native player started it (the
    // custom button was never pressed, so `pause` could still be true).
    ref?.current?.seek(0);
    pauseTurnOn();
  }, [pauseTurnOn]);

  // Keep the custom overlay in sync with the native player's own play/pause
  // (e.g. the AVPlayer/ExoPlayer control bar), so the pause overlay does not
  // stay visible while the video is actually playing (and vice versa).
  const handlePlaybackStateChanged = useCallback(
    (e: { isPlaying?: boolean }) => {
      if (e?.isPlaying) {
        pauseTurnOff();
        return;
      }
      // Android's ExoPlayer also reports `isPlaying: false` while it buffers or
      // seeks, so only take the pause transition from iOS: turning `pause` on
      // there would hide the native controls mid-playback.
      if (Platform.OS === 'ios') {
        pauseTurnOn();
      }
    },
    [pauseTurnOff, pauseTurnOn],
  );
  const containerStyles = useMemo(
    () => StyleSheet.flatten([styles.view, style]),
    [styles.view, style],
  );
  const mediaContainerStyles = useMemo(
    () => StyleSheet.flatten([styles.media, mediaStyle]),
    [styles.media, mediaStyle],
  );

  const handleLoad = useCallback(
    () => !pause && onSuccess(),
    [pause, onSuccess],
  );

  const renderVideoNode = (controls: boolean) => (
    <>
      <Video
        style={mediaContainerStyles}
        source={srcSource}
        controls={controls}
        onLoad={handleLoad}
        onError={onError}
        paused={pause}
        ref={ref}
        onEnd={changePlay}
        poster={_poster}
        onPlaybackStateChanged={handlePlaybackStateChanged}
      />
      {pause ? (
        <CustomTouchableOpacity onPress={toggle} style={styles.detailPlayIcon}>
          <IconPlay width={72} height={72} />
        </CustomTouchableOpacity>
      ) : null}
    </>
  );

  const safeSvgFailed = safeSvgState.status === 'failed';
  if (failed || safeSvgFailed || invalidImageSource) {
    return <View style={containerStyles}>{failedPlaceholder}</View>;
  }

  return (
    <Component style={containerStyles} onPress={onPress}>
      {type === MEDIA_TYPE.IMAGE || type === MEDIA_TYPE.IMAGE_URL ? (
        <>
          {imageUrl ? (
            <FastImage
              source={source}
              style={mediaContainerStyles}
              onLoad={onSuccess}
              onError={onError}
              onLoadEnd={turnOff}
              resizeMode={resizeMode}
              fallback
            />
          ) : null}
          {safeSvgUrl && !showSafeSvgSkeleton && !imageUrl
            ? failedPlaceholder
            : null}
          {safeSvgUrl && showSafeSvgSkeleton ? (
            loadingPlaceholder != null ? (
              <View pointerEvents="none" style={styles.loading}>
                {loadingPlaceholder}
              </View>
            ) : (
              <Skeleton
                animation="pulse"
                width="100%"
                height="100%"
                style={styles.loading}
              />
            )
          ) : null}
        </>
      ) : null}
      {type === MEDIA_TYPE.VIDEO_URL ? (
        playable ? (
          Platform.OS === 'ios' ? (
            <View style={mediaContainerStyles}>{renderVideoNode(true)}</View>
          ) : (
            <CustomTouchableOpacity
              style={mediaContainerStyles}
              onPress={toggle}>
              {renderVideoNode(!pause)}
            </CustomTouchableOpacity>
          )
        ) : (
          <>
            {_thumbnail ? (
              <FastImage
                source={thumbnailSource}
                style={mediaContainerStyles}
                resizeMode="cover"
                onLoad={onSuccess}
                onError={onError}
                onLoadEnd={turnOff}
                fallback
              />
            ) : (
              <Video
                style={mediaContainerStyles}
                source={srcSource}
                onLoad={onSuccess}
                onError={onError}
                paused={pause}
                poster={_poster}
              />
            )}
            <IconPlay
              width={playIconSize || 16}
              height={playIconSize || 16}
              style={styles.playIcon}
            />
          </>
        )
      ) : null}
    </Component>
  );
};

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    view: {
      width: 100,
      height: 100,
      // borderRadius: 8,
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: colors['neutral-bg-1'],
    },
    media: {
      width: '100%',
      height: '100%',
      zIndex: 1,
    },
    loading: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100%',
      height: '100%',
      zIndex: 2,
    },
    playIcon: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      alignItems: 'center',
      zIndex: 1,
    },
    detailPlayIcon: {
      position: 'absolute',
      right: 6,
      bottom: 6,
      alignItems: 'center',
      width: 72,
      height: 72,
      zIndex: 1,
    },
  });
