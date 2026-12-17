import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  View,
} from 'react-native';

import {
  getScreenshotFeedbackExtraSafely,
  useScreenshotFeedbackIncludeAddress,
} from '../hooks';
import { useFeedbackChatRefreshKey } from '../openFeedbackChat';
import {
  FeedbackMediaPreview,
  type FeedbackPreviewMedia,
} from './MediaPreview';

import RcCloseIconLight from '@/assets/icons/feedback/close.svg';
import RcCloseIconDark from '@/assets/icons/feedback/close-dark.svg';
import RcRabbyAvatarLight from '@/assets/icons/feedback/rabby-avatar.svg';
import RcRabbyAvatarDark from '@/assets/icons/feedback/rabby-avatar-dark.svg';
import RcUserAvatarLight from '@/assets/icons/feedback/user-avatar.svg';
import RcUserAvatarDark from '@/assets/icons/feedback/user-avatar-dark.svg';
import { Text, TextInput } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { toast } from '@/components2024/Toast';
import { makeDeviceUUID } from '@/core/apis/device';
import { openapi } from '@/core/request';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import type { ClientFeedbackMessage } from '@rabby-wallet/rabby-api/dist/types';
import { useCreation, useInfiniteScroll, useRequest } from 'ahooks';
import { sortBy, uniqBy } from 'lodash';
import {
  getFileSize,
  Image as ImageCompressor,
  Video as VideoCompressor,
} from 'react-native-compressor';
import FastImage from 'react-native-fast-image';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { launchImageLibrary, type Asset } from 'react-native-image-picker';
import {
  KeyboardAwareScrollView,
  KeyboardProvider,
} from 'react-native-keyboard-controller';
import Video from 'react-native-video';
import AutoLockView from '../../AutoLockView';
import { ShareAddressCheckbox } from '../SubmitFeedback/ShareAddressCheckbox';
import { ThemeColors2024 } from '@/constant/theme';

const ONE_MB = 1024 * 1024;
const MAX_IMAGE_FILE_SIZE = 5 * ONE_MB;
const MAX_VIDEO_FILE_SIZE = 50 * ONE_MB;
const FEEDBACK_HISTORY_PAGE_SIZE = 50;
const FEEDBACK_UNREAD_POLLING_INTERVAL = 10 * 1000;
const LOAD_MORE_TOP_THRESHOLD = 40;
const INITIAL_SCROLL_REVEAL_FALLBACK_MS = 120;

type PickedFeedbackMedia = Asset;
type UploadedFeedbackMediaUrls = {
  imageUrlList?: string[];
  videoUrlList?: string[];
};
type FeedbackMessagesPage = {
  list: ClientFeedbackMessage[];
  totalCount: number;
};

type CachedFeedbackMessagesPage = FeedbackMessagesPage & {
  deviceId: string;
};

// 仅在进程内存中缓存最近一次最新页（最多 50 条），重进全屏客服页时首帧即可展示历史消息与欢迎语，
// 避免退出卸载后每次重进都先只剩输入框、等接口返回才把对话顶出来。
let cachedFeedbackMessagesPage: CachedFeedbackMessagesPage | null = null;

/** 供单测在用例间重置内存缓存 */
export function resetFeedbackMessagesCacheForTest() {
  cachedFeedbackMessagesPage = null;
}

const DEFAULT_FEEDBACK_MESSAGE: ClientFeedbackMessage = {
  id: 'default-feedback-message',
  conversation_id: '',
  sender: 'ops',
  ops_user_id: null,
  content:
    'Need help? Share your feedback directly with the Rabby team in this chat.',
  image_url_list: [],
  video_url_list: [],
  source: '',
  create_at: 0,
};

function isVideoMedia(media?: PickedFeedbackMedia | null) {
  const filename = media?.fileName || media?.uri || '';
  return (
    media?.type?.startsWith('video/') ||
    /\.(mp4|mov|m4v|webm|3gp)$/i.test(filename)
  );
}

function getUploadFilename(media: PickedFeedbackMedia) {
  if (media.fileName) {
    return media.fileName;
  }

  return isVideoMedia(media) ? 'feedback-video.mp4' : 'feedback-image.jpg';
}

function getUploadMimeType(media: PickedFeedbackMedia) {
  if (media.type) {
    return media.type;
  }

  return isVideoMedia(media) ? 'video/mp4' : 'image/jpeg';
}

function getCompressedFilename(media: PickedFeedbackMedia, extension: string) {
  const fallbackName =
    extension === 'mp4' ? 'feedback-video' : 'feedback-image';
  const filenameWithoutExtension =
    media.fileName?.replace(/\.[^/.]+$/, '') || fallbackName;

  return `${filenameWithoutExtension}.${extension}`;
}

function getMediaExtension(uri: string, fallback: string) {
  const uriWithoutQuery = uri.split(/[?#]/)[0] || '';
  return (
    uriWithoutQuery.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || fallback
  );
}

function getImageCompressionOutput(media: PickedFeedbackMedia): 'jpg' | 'png' {
  const sourceExtension = getMediaExtension(
    media.fileName || media.uri || '',
    'jpg',
  );

  return media.type === 'image/png' || sourceExtension === 'png'
    ? 'png'
    : 'jpg';
}

function getCompressedMimeType(media: PickedFeedbackMedia, extension: string) {
  const mimeTypes: Record<string, string> = {
    heic: 'image/heic',
    heif: 'image/heif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    m4v: 'video/x-m4v',
    mov: 'video/quicktime',
    mp4: 'video/mp4',
    png: 'image/png',
    webm: 'video/webm',
  };

  return (
    mimeTypes[extension] ||
    media.type ||
    (isVideoMedia(media) ? 'video/mp4' : 'image/jpeg')
  );
}

function getMediaSizeLimitError(media: PickedFeedbackMedia) {
  if (!media.fileSize) {
    return null;
  }

  if (isVideoMedia(media)) {
    return media.fileSize > MAX_VIDEO_FILE_SIZE
      ? 'Video size must be 50 MB or smaller.'
      : null;
  }

  return media.fileSize > MAX_IMAGE_FILE_SIZE
    ? 'Image size must be 5 MB or smaller.'
    : null;
}

function getFeedbackErrorMessage(error: unknown, fallback: string) {
  const maybeError = error as {
    message?: unknown;
    response?: {
      data?: {
        message?: unknown;
        error?: unknown;
      };
    };
  };
  const message =
    maybeError?.response?.data?.message ||
    maybeError?.response?.data?.error ||
    maybeError?.message;

  if (typeof message === 'string' && message.trim()) {
    return message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

async function compressFeedbackMedia(
  media: PickedFeedbackMedia,
  onVideoCancellationId: (cancellationId: string) => void,
): Promise<PickedFeedbackMedia> {
  if (!media.uri) {
    throw new Error('No selected feedback media uri');
  }

  const video = isVideoMedia(media);
  const imageOutput = getImageCompressionOutput(media);
  const compressedUri = video
    ? await VideoCompressor.compress(media.uri, {
        compressionMethod: 'auto',
        maxSize: 960,
        minimumFileSizeForCompress: 0,
        getCancellationId: onVideoCancellationId,
      })
    : await ImageCompressor.compress(media.uri, {
        compressionMethod: 'auto',
        output: imageOutput,
        returnableOutputType: 'uri',
      });
  const compressedFileSize = Number(await getFileSize(compressedUri));
  const compressedExtension = getMediaExtension(
    compressedUri,
    video ? 'mp4' : imageOutput,
  );

  return {
    ...media,
    uri: compressedUri,
    fileName: getCompressedFilename(media, compressedExtension),
    fileSize: Number.isFinite(compressedFileSize)
      ? compressedFileSize
      : undefined,
    type: getCompressedMimeType(media, compressedExtension),
  };
}

async function compressFeedbackMediaWithFallback(
  media: PickedFeedbackMedia,
  onVideoCancellationId: (cancellationId: string) => void,
) {
  try {
    return await compressFeedbackMedia(media, onVideoCancellationId);
  } catch (error) {
    console.warn(
      'feedback media compression failed, uploading original media',
      error,
    );
    return media;
  }
}

async function uploadFeedbackMedia(media: PickedFeedbackMedia) {
  if (!media.uri) {
    throw new Error('No selected feedback media uri');
  }

  const formData = new FormData();
  formData.append('file', {
    uri: media.uri,
    type: getUploadMimeType(media),
    name: getUploadFilename(media),
  } as unknown as Blob);

  const res = await openapi.uploadClientFeedback(formData, true);
  return res;
}

function getUploadedFeedbackMediaUrls(uploadResult?: {
  image_url?: string;
  video_url?: string;
}): UploadedFeedbackMediaUrls {
  return {
    imageUrlList: uploadResult?.image_url
      ? [uploadResult.image_url]
      : undefined,
    videoUrlList: uploadResult?.video_url
      ? [uploadResult.video_url]
      : undefined,
  };
}

function hasUploadedFeedbackMediaUrls(urls?: UploadedFeedbackMediaUrls | null) {
  return !!urls?.imageUrlList?.length || !!urls?.videoUrlList?.length;
}

/** 全屏客服聊天主体 */
const FeedbackHistoryChat: React.FC<{
  active: boolean;
  refreshKey: number;
}> = ({ active, refreshKey }) => {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [selectedMedia, setSelectedMedia] =
    useState<PickedFeedbackMedia | null>(null);
  const [uploadedMediaUrls, setUploadedMediaUrls] =
    useState<UploadedFeedbackMediaUrls | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<FeedbackPreviewMedia | null>(
    null,
  );
  const replyTextRef = useRef('');
  const [hasReplyText, setHasReplyText] = useState(false);
  // Address sharing is checked by default. The last choice is remembered and
  // shared with the screenshot submit modal.
  const { includeAddress, setIncludeAddress } =
    useScreenshotFeedbackIncludeAddress();
  const [replyInputResetKey, setReplyInputResetKey] = useState(0);
  const deviceId = useCreation(() => {
    return makeDeviceUUID().deviceUUID;
  }, []);
  const cachedInitialPage = useMemo(
    () =>
      cachedFeedbackMessagesPage?.deviceId === deviceId
        ? cachedFeedbackMessagesPage
        : null,
    [deviceId],
  );
  const hasCachedHistory = !!cachedInitialPage?.list.length;
  const [isInitialScrollReady, setIsInitialScrollReady] = useState(
    !hasCachedHistory,
  );
  const [hasSettledInitialScroll, setHasSettledInitialScroll] = useState(false);
  const hasLoadedRemoteMessagesRef = useRef(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const pendingScrollToBottomRef = useRef(false);
  const shouldScrollAfterReloadRef = useRef(false);
  const loadingMoreGuardRef = useRef(false);
  const isReloadingFeedbackMessagesRef = useRef(false);
  const queuedReloadFeedbackMessagesRef = useRef(false);
  const scrollToBottomRafRef = useRef<number | null>(null);
  const mediaUploadRequestIdRef = useRef(0);
  const videoCompressionCancellationIdRef = useRef<string | null>(null);
  const clearPendingScrollToBottom = useCallback(() => {
    pendingScrollToBottomRef.current = false;
    if (scrollToBottomRafRef.current !== null) {
      cancelAnimationFrame(scrollToBottomRafRef.current);
      scrollToBottomRafRef.current = null;
    }
  }, []);
  const handleReplyTextChange = useCallback((text: string) => {
    replyTextRef.current = text;
    setHasReplyText(!!text.trim());
  }, []);
  const clearReplyText = useCallback(() => {
    replyTextRef.current = '';
    setHasReplyText(false);
    setReplyInputResetKey(key => key + 1);
  }, []);
  const scrollToBottom = useCallback(() => {
    if (scrollToBottomRafRef.current !== null) {
      cancelAnimationFrame(scrollToBottomRafRef.current);
    }
    scrollToBottomRafRef.current = requestAnimationFrame(() => {
      scrollToBottomRafRef.current = null;
      scrollViewRef.current?.scrollToEnd({ animated: false });
      setIsInitialScrollReady(true);
      if (hasLoadedRemoteMessagesRef.current) {
        setHasSettledInitialScroll(true);
      }
    });
  }, []);
  const requestScrollToBottomAfterLayout = useCallback(() => {
    pendingScrollToBottomRef.current = true;
    scrollToBottom();
  }, [scrollToBottom]);
  const handleScrollViewContentSizeChange = useCallback(() => {
    if (!active || !pendingScrollToBottomRef.current) {
      return;
    }

    scrollViewRef.current?.scrollToEnd({ animated: false });
    pendingScrollToBottomRef.current = false;
    scrollToBottom();
  }, [active, scrollToBottom]);

  useEffect(() => {
    if (!active || isInitialScrollReady) {
      return;
    }

    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: false });
      setIsInitialScrollReady(true);
    }, INITIAL_SCROLL_REVEAL_FALLBACK_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [active, isInitialScrollReady]);

  const resetSelectedMedia = useCallback(() => {
    mediaUploadRequestIdRef.current += 1;
    if (videoCompressionCancellationIdRef.current) {
      VideoCompressor.cancelCompression(
        videoCompressionCancellationIdRef.current,
      );
      videoCompressionCancellationIdRef.current = null;
    }
    setSelectedMedia(null);
    setUploadedMediaUrls(null);
    setIsUploadingMedia(false);
  }, []);

  const uploadSelectedMedia = useCallback(
    async (media: PickedFeedbackMedia, requestId: number) => {
      setIsUploadingMedia(true);
      setUploadedMediaUrls(null);

      try {
        const mediaToUpload = await compressFeedbackMediaWithFallback(
          media,
          cancellationId => {
            if (requestId === mediaUploadRequestIdRef.current) {
              videoCompressionCancellationIdRef.current = cancellationId;
            }
          },
        );

        if (requestId !== mediaUploadRequestIdRef.current) {
          return;
        }
        videoCompressionCancellationIdRef.current = null;

        const limitError = getMediaSizeLimitError(mediaToUpload);
        if (limitError) {
          throw new Error(limitError);
        }

        const uploadResult = await uploadFeedbackMedia(mediaToUpload);
        const mediaUrls = getUploadedFeedbackMediaUrls(uploadResult);

        if (!hasUploadedFeedbackMediaUrls(mediaUrls)) {
          throw new Error('Feedback media upload did not return a media url');
        }

        if (requestId !== mediaUploadRequestIdRef.current) {
          return;
        }

        setUploadedMediaUrls(mediaUrls);
      } catch (error) {
        if (requestId !== mediaUploadRequestIdRef.current) {
          return;
        }

        console.error('feedback media upload error', error);
        toast.error(getFeedbackErrorMessage(error, 'Upload failed.'));
        setSelectedMedia(null);
        setUploadedMediaUrls(null);
      } finally {
        if (requestId === mediaUploadRequestIdRef.current) {
          videoCompressionCancellationIdRef.current = null;
          setIsUploadingMedia(false);
        }
      }
    },
    [],
  );

  const handlePickMedia = useCallback(async () => {
    const result = await launchImageLibrary({
      mediaType: 'mixed',
      selectionLimit: 1,
    });

    if (result.didCancel) {
      return;
    }

    if (result.errorCode) {
      console.error(
        'launchImageLibrary error',
        result.errorCode,
        result.errorMessage,
      );
      toast.error(result.errorMessage || 'Failed to open photo library.');
      return;
    }

    const media = result.assets?.find(asset => !!asset.uri);
    if (media) {
      const limitError = getMediaSizeLimitError(media);
      if (limitError) {
        toast.error(limitError);
        return;
      }

      const requestId = mediaUploadRequestIdRef.current + 1;
      mediaUploadRequestIdRef.current = requestId;
      setSelectedMedia(media);
      setUploadedMediaUrls(null);
      void uploadSelectedMedia(media, requestId);
    }
  }, [uploadSelectedMedia]);

  const handleRemoveMedia = useCallback(() => {
    resetSelectedMedia();
  }, [resetSelectedMedia]);
  const handleOpenMediaPreview = useCallback((media: FeedbackPreviewMedia) => {
    setPreviewMedia(media);
  }, []);
  const handleCloseMediaPreview = useCallback(() => {
    setPreviewMedia(null);
  }, []);

  const {
    data: feedbackMessagesData,
    loadingMore,
    loadMore,
    noMore,
    reloadAsync: reloadFeedbackMessagesAsync,
  } = useInfiniteScroll<FeedbackMessagesPage>(
    async currentData => {
      const start = currentData?.list.length || 0;
      const res = await openapi.getClientFeedbackMessages({
        device_id: deviceId,
        start,
        limit: FEEDBACK_HISTORY_PAGE_SIZE,
      });

      const page = {
        list: res.messages,
        totalCount: res.total_count,
      };
      if (start === 0) {
        cachedFeedbackMessagesPage = {
          deviceId,
          ...page,
        };
      }

      return page;
    },
    {
      manual: true,
      isNoMore: data =>
        !!data && data.list.length >= Math.max(data.totalCount, 0),
      onSuccess: () => {
        hasLoadedRemoteMessagesRef.current = true;
        if (shouldScrollAfterReloadRef.current) {
          shouldScrollAfterReloadRef.current = false;
          requestScrollToBottomAfterLayout();
        } else {
          setIsInitialScrollReady(true);
          setHasSettledInitialScroll(true);
        }
      },
      onError: error => {
        shouldScrollAfterReloadRef.current = false;
        console.error('feedback history loading error', error);
      },
    },
  );

  const reloadFeedbackMessages = useCallback(async () => {
    if (isReloadingFeedbackMessagesRef.current) {
      queuedReloadFeedbackMessagesRef.current = true;
      return;
    }

    isReloadingFeedbackMessagesRef.current = true;
    try {
      do {
        queuedReloadFeedbackMessagesRef.current = false;
        shouldScrollAfterReloadRef.current = true;
        try {
          await reloadFeedbackMessagesAsync();
        } catch {
          // useInfiniteScroll's onError handles logging and resets scroll state.
        }
      } while (
        queuedReloadFeedbackMessagesRef.current &&
        isPollingActiveRef.current
      );
    } finally {
      isReloadingFeedbackMessagesRef.current = false;
    }
  }, [reloadFeedbackMessagesAsync]);

  const [isAppActive, setIsAppActive] = useState(
    () => AppState.currentState === 'active',
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setIsAppActive(nextState === 'active');
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const isPollingActive = active && isAppActive;
  const isPollingActiveRef = useRef(isPollingActive);
  isPollingActiveRef.current = isPollingActive;
  const isUnreadPollingInFlightRef = useRef(false);
  const hasEnteredPollingOnceRef = useRef(false);
  const lastLoadedRefreshKeyRef = useRef<number | null>(null);
  const hasScrolledInitialMessagesRef = useRef(false);

  const { run: runUnreadPolling, cancel: cancelUnreadPolling } = useRequest(
    async () => {
      isUnreadPollingInFlightRef.current = true;
      try {
        return await openapi.getClientFeedbackUnread({
          device_id: deviceId,
        });
      } finally {
        isUnreadPollingInFlightRef.current = false;
      }
    },
    {
      manual: true,
      onSuccess: data => {
        if (!isPollingActiveRef.current) {
          return;
        }
        if (data.unread_count > 0) {
          reloadFeedbackMessages();
        }
      },
      onError: error => {
        console.error('feedback unread polling error', error);
      },
    },
  );

  // 首次聚焦拉取完整历史消息，后续仅在 refreshKey 变化时补拉（失焦期间挂起待重聚焦补拉，不清空草稿）；
  // 放在轮询 effect 之前，确保 refreshKey 已触发全量刷新时不会再叠加一次切回前台的未读检查。
  useEffect(() => {
    if (!active || lastLoadedRefreshKeyRef.current === refreshKey) {
      return;
    }

    lastLoadedRefreshKeyRef.current = refreshKey;
    reloadFeedbackMessages();
    requestScrollToBottomAfterLayout();
  }, [
    active,
    refreshKey,
    reloadFeedbackMessages,
    requestScrollToBottomAfterLayout,
  ]);

  // 首屏进页已拉取完整消息，首轮轮询延后一个周期再开始避免 t=0 撞车；
  // 后续从后台或二级页切回时立刻检查一次未读，离开或切入后台时立即停表并取消在途请求。
  useEffect(() => {
    if (!isPollingActive) {
      return;
    }

    if (hasEnteredPollingOnceRef.current) {
      if (
        !isReloadingFeedbackMessagesRef.current &&
        !isUnreadPollingInFlightRef.current
      ) {
        runUnreadPolling();
      }
    } else {
      hasEnteredPollingOnceRef.current = true;
    }

    const timer = setInterval(() => {
      if (!isPollingActiveRef.current || isUnreadPollingInFlightRef.current) {
        return;
      }
      runUnreadPolling();
    }, FEEDBACK_UNREAD_POLLING_INTERVAL);

    return () => {
      clearInterval(timer);
      cancelUnreadPolling();
    };
  }, [cancelUnreadPolling, isPollingActive, runUnreadPolling]);

  useEffect(() => {
    if (!loadingMore) {
      loadingMoreGuardRef.current = false;
    }
  }, [loadingMore]);

  const cancelPendingScrollForUserInteraction = useCallback(() => {
    shouldScrollAfterReloadRef.current = false;
    clearPendingScrollToBottom();
    setIsInitialScrollReady(true);
    if (hasLoadedRemoteMessagesRef.current) {
      setHasSettledInitialScroll(true);
    }
  }, [clearPendingScrollToBottom]);

  const handleListReachTop = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = event.nativeEvent;

      if (
        contentOffset.y > LOAD_MORE_TOP_THRESHOLD ||
        loadingMoreGuardRef.current ||
        loadingMore ||
        !feedbackMessagesData ||
        noMore
      ) {
        return;
      }

      cancelPendingScrollForUserInteraction();
      loadingMoreGuardRef.current = true;
      loadMore();
    },
    [
      cancelPendingScrollForUserInteraction,
      feedbackMessagesData,
      loadMore,
      loadingMore,
      noMore,
    ],
  );

  const effectiveFeedbackMessagesData =
    feedbackMessagesData ?? cachedInitialPage;
  const effectiveNoMore = feedbackMessagesData
    ? noMore
    : cachedInitialPage
    ? cachedInitialPage.list.length >= Math.max(cachedInitialPage.totalCount, 0)
    : true;

  const feedbackMessages = useMemo(() => {
    return [
      ...(effectiveNoMore ? [DEFAULT_FEEDBACK_MESSAGE] : []),
      ...sortBy(
        uniqBy(
          effectiveFeedbackMessagesData?.list || [],
          message => message.id,
        ),
        message => message.create_at,
      ),
    ];
  }, [effectiveFeedbackMessagesData?.list, effectiveNoMore]);

  const {
    runAsync: handleSubmitReply,
    loading: isSubmittingReply,
    cancel: cancelSubmitReply,
  } = useRequest(
    async () => {
      const content = replyTextRef.current.trim();
      if (!content && !selectedMedia) {
        throw new Error('Feedback message or media is required.');
      }

      if (selectedMedia && isUploadingMedia) {
        throw new Error('Feedback media is still uploading.');
      }

      if (selectedMedia && !hasUploadedFeedbackMediaUrls(uploadedMediaUrls)) {
        throw new Error('No uploaded feedback media url');
      }
      Keyboard.dismiss();

      const extraInfo = await getScreenshotFeedbackExtraSafely({
        includeAddress,
      });

      await openapi.postClientFeedbackMessage({
        device_id: deviceId,
        content: content || undefined,
        image_url_list: uploadedMediaUrls?.imageUrlList,
        video_url_list: uploadedMediaUrls?.videoUrlList,
        extra: extraInfo,
      });
    },
    {
      manual: true,
      onSuccess: async () => {
        clearReplyText();
        resetSelectedMedia();
        toast.success(t('component.submitFeedbackSuccessModal.desc'), {
          hideOnPress: true,
        });
        await reloadFeedbackMessages();
        requestScrollToBottomAfterLayout();
      },
      onError: error => {
        toast.error(getFeedbackErrorMessage(error, 'Upload failed.'));
      },
    },
  );

  // 卸载时取消进行中的提交、媒体上传与滚动定时器
  useEffect(() => {
    return () => {
      queuedReloadFeedbackMessagesRef.current = false;
      clearPendingScrollToBottom();
      cancelSubmitReply();
      resetSelectedMedia();
    };
  }, [cancelSubmitReply, clearPendingScrollToBottom, resetSelectedMedia]);

  // 页面失焦被压栈覆盖时关闭媒体预览 Modal，避免浮在新页面之上
  useEffect(() => {
    if (!active) {
      setPreviewMedia(null);
    }
  }, [active]);

  const hasMessage = useMemo(() => {
    return !!feedbackMessages.length;
  }, [feedbackMessages.length]);

  useEffect(() => {
    if (active && hasMessage && !hasScrolledInitialMessagesRef.current) {
      hasScrolledInitialMessagesRef.current = true;
      requestScrollToBottomAfterLayout();
    }
  }, [active, hasMessage, requestScrollToBottomAfterLayout]);

  return (
    <View style={styles.screenContainer} testID="feedback-history-fullscreen">
      <AutoLockView style={styles.container}>
        <KeyboardProvider>
          <KeyboardAwareScrollView
            testID="feedback-history-scroll-view"
            ref={scrollViewRef}
            style={[
              styles.messageList,
              !isInitialScrollReady && styles.messageListHidden,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bottomOffset={146}
            onContentSizeChange={handleScrollViewContentSizeChange}
            onScrollBeginDrag={cancelPendingScrollForUserInteraction}
            onScrollEndDrag={handleListReachTop}
            onMomentumScrollEnd={handleListReachTop}
            maintainVisibleContentPosition={
              hasSettledInitialScroll ? { minIndexForVisible: 0 } : undefined
            }
            contentContainerStyle={styles.messageListContent}>
            {loadingMore ? (
              <ActivityIndicator
                style={styles.historyLoadingIndicator}
                color={colors2024['brand-default']}
              />
            ) : null}

            {feedbackMessages.map(message => (
              <FeedbackMessageItem
                key={message.id}
                message={message}
                onPreviewMedia={handleOpenMediaPreview}
              />
            ))}

            <ReplyComposer
              key="reply-composer"
              inputResetKey={replyInputResetKey}
              onChangeText={handleReplyTextChange}
              hasReplyText={hasReplyText}
              selectedMedia={selectedMedia}
              mediaUploadReady={hasUploadedFeedbackMediaUrls(uploadedMediaUrls)}
              uploadingMedia={isUploadingMedia}
              onPickMedia={handlePickMedia}
              onRemoveMedia={handleRemoveMedia}
              onPreviewMedia={handleOpenMediaPreview}
              onSubmit={handleSubmitReply}
              submitting={isSubmittingReply}
              includeAddress={includeAddress}
              onIncludeAddressChange={setIncludeAddress}
            />
          </KeyboardAwareScrollView>
        </KeyboardProvider>
      </AutoLockView>

      {previewMedia ? (
        <FeedbackMediaPreview
          media={previewMedia}
          onClose={handleCloseMediaPreview}
        />
      ) : null}
    </View>
  );
};

/** 客服全屏页面入口（注册在 SettingsNavigator 下） */
export const FeedbackHistoryScreen: React.FC = () => {
  const isFocused = useIsFocused();
  const refreshKey = useFeedbackChatRefreshKey();

  return (
    <NormalScreenContainer2024 type="bg1">
      <FeedbackHistoryChat active={isFocused} refreshKey={refreshKey} />
    </NormalScreenContainer2024>
  );
};

const Avatar: React.FC<{
  isUser?: boolean;
}> = ({ isUser }) => {
  const { styles, isLight } = useTheme2024({ getStyle });
  if (isUser) {
    return isLight ? (
      <RcUserAvatarLight style={styles.avatar} />
    ) : (
      <RcUserAvatarDark style={styles.avatar} />
    );
  }
  return isLight ? (
    <RcRabbyAvatarLight style={styles.avatar} />
  ) : (
    <RcRabbyAvatarDark style={styles.avatar} />
  );
};

function FeedbackMessageItem({
  message,
  onPreviewMedia,
}: {
  message: ClientFeedbackMessage;
  onPreviewMedia: (media: FeedbackPreviewMedia) => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  const isSupport = message.sender === 'ops';

  return (
    <View
      style={[
        styles.messageRow,
        isSupport ? styles.supportMessageRow : styles.userMessageRow,
      ]}>
      {isSupport ? <Avatar /> : null}
      <View
        style={[
          styles.messageBubble,
          isSupport ? styles.supportBubble : styles.userBubble,
        ]}>
        {!!message.content && (
          <Text
            selectable
            style={[
              styles.messageText,
              isSupport ? styles.supportMessageText : styles.userMessageText,
            ]}>
            {message.content}
          </Text>
        )}
        {message.image_url_list?.length ? (
          <View style={styles.fileList}>
            {message.image_url_list.map((imageUri, index) => (
              <TouchableOpacity
                key={index}
                activeOpacity={0.85}
                onPress={() =>
                  onPreviewMedia({ type: 'image', uri: imageUri })
                }>
                <FastImage
                  source={{ uri: imageUri }}
                  style={styles.feedbackImage}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {message.video_url_list?.length ? (
          <View style={styles.fileList}>
            {message.video_url_list.map((videoUri, index) => (
              <TouchableOpacity
                key={index}
                activeOpacity={0.85}
                onPress={() =>
                  onPreviewMedia({ type: 'video', uri: videoUri })
                }>
                <View>
                  <Video
                    source={{ uri: videoUri }}
                    style={styles.feedbackImage}
                    resizeMode="cover"
                    paused
                    muted
                  />
                  <View style={styles.videoPlayBadge}>
                    <View style={styles.videoPlayTriangle} />
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
      {!isSupport ? <Avatar isUser /> : null}
    </View>
  );
}

function ReplyComposer({
  inputResetKey,
  onChangeText,
  hasReplyText,
  selectedMedia,
  onPickMedia,
  onRemoveMedia,
  onPreviewMedia,
  onSubmit,
  submitting,
  uploadingMedia,
  mediaUploadReady,
  includeAddress,
  onIncludeAddressChange,
}: {
  inputResetKey: number;
  onChangeText: (text: string) => void;
  hasReplyText?: boolean;
  selectedMedia?: PickedFeedbackMedia | null;
  mediaUploadReady?: boolean;
  uploadingMedia?: boolean;
  onPickMedia: () => void | Promise<void>;
  onRemoveMedia: () => void;
  onPreviewMedia: (media: FeedbackPreviewMedia) => void;
  onSubmit?: (() => void) | (() => Promise<void>);
  submitting?: boolean;
  includeAddress: boolean;
  onIncludeAddressChange: (includeAddress: boolean) => void;
}) {
  const { styles, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const selectedMediaUri = selectedMedia?.uri;
  const isSelectedVideo = isVideoMedia(selectedMedia);
  const handlePreviewSelectedMedia = useCallback(() => {
    if (uploadingMedia) {
      return;
    }

    if (!selectedMediaUri) {
      return;
    }

    onPreviewMedia({
      type: isSelectedVideo ? 'video' : 'image',
      uri: selectedMediaUri,
    });
  }, [isSelectedVideo, onPreviewMedia, selectedMediaUri, uploadingMedia]);

  return (
    <View style={[styles.messageRow, styles.userMessageRow]}>
      <View
        style={[styles.messageBubble, styles.userBubble, styles.replyBubble]}>
        <View style={styles.replyContent}>
          <TextInput
            key={inputResetKey}
            onChangeText={onChangeText}
            multiline
            textAlignVertical="top"
            placeholder={t('component.feedbackHistoryModal.replyPlaceholder', {
              defaultValue: 'Enter a new reply... (optional)',
            })}
            placeholderTextColor={styles.replyInputPlaceholder.color}
            style={styles.replyInput}
            // enterKeyHint="send"
            // onSubmitEditing={() => {
            //   if (
            //     !uploadingMedia &&
            //     (hasReplyText || (selectedMedia && mediaUploadReady))
            //   ) {
            //     onSubmit?.();
            //   }
            // }}
          />
          {selectedMediaUri ? (
            <View style={styles.mediaPreviewContainer}>
              <TouchableOpacity
                activeOpacity={uploadingMedia ? 1 : 0.85}
                disabled={uploadingMedia}
                onPress={handlePreviewSelectedMedia}>
                {isSelectedVideo ? (
                  <View>
                    <Video
                      source={{ uri: selectedMediaUri }}
                      style={styles.mediaPreview}
                      resizeMode="cover"
                      paused
                      muted
                    />
                    {!uploadingMedia ? (
                      <View style={styles.videoPlayBadge}>
                        <View style={styles.videoPlayTriangle} />
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <FastImage
                    source={{ uri: selectedMediaUri }}
                    style={styles.mediaPreview}
                    resizeMode="cover"
                  />
                )}
              </TouchableOpacity>

              {uploadingMedia ? (
                <View pointerEvents="none" style={styles.mediaUploadMask}>
                  <ActivityIndicator size="small" color="#fff" />
                </View>
              ) : null}
              <View style={styles.removeMediaButton}>
                <TouchableOpacity onPress={onRemoveMedia} disabled={submitting}>
                  {isLight ? (
                    <RcCloseIconLight width={21} height={21} />
                  ) : (
                    <RcCloseIconDark width={21} height={21} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.mediaPlaceholderContainer}>
              <TouchableOpacity onPress={onPickMedia} disabled={submitting}>
                <View style={styles.mediaPlaceholder}>
                  <Text style={styles.mediaPlaceholderText}>+</Text>
                  <Text style={styles.mediaPlaceholderText}>
                    {t('component.feedbackHistoryModal.mediaPlaceholder', {
                      defaultValue: 'Image/Video',
                    })}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}
          <Button
            title={t('component.screenshotModal.submitButtonText')}
            type="primary"
            height={32}
            onPress={onSubmit}
            loading={submitting}
            disabled={
              submitting ||
              uploadingMedia ||
              (!hasReplyText && (!selectedMediaUri || !mediaUploadReady))
            }
            containerStyle={styles.replySubmitButtonContainer}
            buttonStyle={styles.replySubmitButton}
            titleStyle={styles.replySubmitButtonTitle}
          />
        </View>
        <View style={styles.replyDivider} />
        <ShareAddressCheckbox
          testID="feedback-chat-include-address"
          checked={includeAddress}
          onChange={onIncludeAddressChange}
          disabled={submitting}
          style={styles.replyIncludeAddress}
          textStyle={styles.replyIncludeAddressText}
        />
      </View>
      <Avatar isUser />
    </View>
  );
}

const getStyle = createGetStyles2024(
  ({ colors2024, safeAreaInsets, isLight }) => ({
    screenContainer: {
      flex: 1,
      backgroundColor: colors2024['neutral-bg-1'],
    },
    container: {
      flex: 1,
    },
    messageList: {
      flex: 1,
      width: '100%',
    },
    messageListHidden: {
      opacity: 0,
    },
    messageListContent: {
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: Math.max(safeAreaInsets.bottom, 24),
    },
    historyLoadingIndicator: {
      marginBottom: 12,
    },
    messageRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 12,
    },
    userMessageRow: {
      justifyContent: 'flex-end',
      paddingLeft: 44,
    },
    supportMessageRow: {
      justifyContent: 'flex-start',
      paddingRight: 44,
    },
    avatar: {
      width: 36,
      height: 36,
      flexShrink: 0,
    },
    messageBubble: {
      borderRadius: 12,
      borderCurve: 'continuous',
      padding: 12,
      minWidth: 0,
      flex: 1,
    },
    userBubble: {
      backgroundColor: colors2024['neutral-bg-2'],
    },
    supportBubble: {
      backgroundColor: isLight
        ? colors2024['brand-light-1']
        : colors2024['brand-light-2'],
    },
    messageText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-title-1'],
    },
    userMessageText: {
      // fontWeight: FontWeightEnum.bold,
    },
    supportMessageText: {
      // fontWeight: FontWeightEnum.medium,
    },
    fileList: {
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 7,
    },
    feedbackImage: {
      width: 80,
      height: 80,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-5'],
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
    },
    videoPlayBadge: {
      position: 'absolute',
      top: 31,
      left: 31,
      width: 20,
      height: 20,
      borderRadius: 20,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.40)',
      borderWidth: 1,
      borderColor: ThemeColors2024.light['neutral-bg-1'],
    },
    videoPlayTriangle: {
      width: 0,
      height: 0,
      marginLeft: 2,
      borderTopWidth: 4,
      borderBottomWidth: 4,
      borderLeftWidth: 7,
      borderTopColor: 'transparent',
      borderBottomColor: 'transparent',
      borderLeftColor: ThemeColors2024.light['neutral-bg-1'],
    },
    replyBubble: {
      // Full-bleed divider: horizontal padding moves to the content blocks.
      paddingHorizontal: 0,
      paddingBottom: 0,
    },
    replyContent: {
      paddingHorizontal: 12,
    },
    replyDivider: {
      height: 1,
      marginTop: 12,
      backgroundColor: colors2024['neutral-line'],
      opacity: 0.5,
    },
    replyIncludeAddress: {
      paddingTop: 10,
      paddingBottom: 12,
    },
    replyIncludeAddressText: {
      color: colors2024['neutral-info'],
    },
    replyInput: {
      // height: 42,
      width: '100%',
      padding: 0,
      // fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: colors2024['neutral-title-1'],
      marginBottom: 12,
    },
    replyInputPlaceholder: {
      color: colors2024['neutral-secondary'],
    },
    mediaPlaceholderContainer: {
      display: 'flex',
      flexDirection: 'row',
      justifyContent: 'flex-start',
    },
    mediaPlaceholder: {
      width: 80,
      height: 80,
      borderRadius: 8,
      borderCurve: 'continuous',
      marginTop: 0,
      alignSelf: 'flex-start',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors2024['neutral-bg-5'],
    },
    mediaPreviewContainer: {
      position: 'relative',
      alignSelf: 'flex-start',
    },
    mediaPreview: {
      width: 80,
      height: 80,
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
      borderRadius: 12,
      borderCurve: 'continuous',
      overflow: 'hidden',
      backgroundColor: colors2024['neutral-bg-5'],
    },
    removeMediaButton: {
      position: 'absolute',
      top: -5,
      right: -2,
      width: 21,
      height: 21,
      borderRadius: 21,
      borderCurve: 'continuous',
    },
    mediaUploadMask: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      width: 80,
      height: 80,
      borderRadius: 12,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },
    mediaPlaceholderText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      textAlign: 'center',
      color: colors2024['neutral-secondary'],
    },
    replySubmitButtonContainer: {
      width: 80,
      height: 32,
      alignSelf: 'flex-end',
      marginTop: 7,
    },
    replySubmitButton: {
      height: 32,
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    replySubmitButtonTitle: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
    },
  }),
);
