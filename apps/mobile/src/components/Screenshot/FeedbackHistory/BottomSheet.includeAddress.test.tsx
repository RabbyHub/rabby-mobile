import React from 'react';
import {
  AppState,
  Image,
  ScrollView as RNScrollView,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { openapi } from '@/core/request';
import { getScreenshotFeedbackExtraSafely } from '../hooks';
import {
  FeedbackHistoryScreen,
  resetFeedbackMessagesCacheForTest,
} from './BottomSheet';

// 客服页回复框地址勾选与全屏生命周期单测
const CHECKBOX_TEST_ID = 'feedback-chat-include-address';

let mockRefreshKey = 0;
let mockIsFocused = true;

jest.mock('../openFeedbackChat', () => ({
  useFeedbackChatRefreshKey: () => mockRefreshKey,
}));

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));
jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => {
  const { View } = require('react-native');
  const { createElement } = require('react');
  return {
    __esModule: true,
    default: ({
      type,
      children,
    }: {
      type?: string;
      children?: React.ReactNode;
    }) =>
      createElement(
        View,
        { testID: 'normal-screen-container', accessibilityHint: type },
        children,
      ),
  };
});

// The remembered choice is a small store here; its persistence is covered with
// the real hook in ../SubmitFeedback/ShareAddressCheckbox.test.tsx.
jest.mock('../hooks', () => {
  const includeAddressStore = require('zustand').create(() => ({
    includeAddress: true,
  }));
  return {
    includeAddressStore,
    getScreenshotFeedbackExtraSafely: jest.fn(async () => ({ app: 'extra' })),
    useScreenshotFeedbackIncludeAddress: () => ({
      includeAddress: includeAddressStore(
        (s: { includeAddress: boolean }) => s.includeAddress,
      ),
      setIncludeAddress: (includeAddress: boolean) =>
        includeAddressStore.setState({ includeAddress }),
    }),
  };
});
jest.mock('./MediaPreview', () => {
  const { View } = require('react-native');
  const { createElement } = require('react');
  return {
    FeedbackMediaPreview: ({ media }: { media: { uri: string } }) =>
      createElement(View, {
        testID: 'feedback-media-preview',
        accessibilityLabel: media.uri,
      }),
  };
});
jest.mock('@/core/request', () => ({
  openapi: {
    getClientFeedbackMessages: jest.fn(async () => ({
      messages: [],
      total_count: 0,
    })),
    getClientFeedbackUnread: jest.fn(async () => ({ unread_count: 0 })),
    postClientFeedbackMessage: jest.fn(async () => ({})),
    uploadClientFeedback: jest.fn(),
  },
}));
jest.mock('@/core/apis/device', () => ({
  makeDeviceUUID: () => ({ deviceUUID: 'device-1' }),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));
jest.mock('@/components2024/Button', () => {
  const { Text, TouchableOpacity } = require('react-native');
  const { createElement } = require('react');
  return {
    Button: ({ title, onPress, disabled }: any) =>
      createElement(
        TouchableOpacity,
        { testID: 'reply-submit', onPress, disabled },
        createElement(Text, null, title),
      ),
  };
});
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colors2024 = new Proxy({}, { get: () => '#000000' });
    const ctx = {
      colors2024,
      isLight: true,
      safeAreaInsets: { top: 0, right: 0, bottom: 34, left: 0 },
    };
    return { styles: getStyle(ctx), colors2024, isLight: true };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/constant/theme', () => ({
  ThemeColors2024: { light: { 'neutral-bg-1': '#ffffff' } },
}));
jest.mock('@/components/Typography', () => {
  const { Text, TextInput } = require('react-native');
  return { Text, TextInput };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
}));
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return {
    KeyboardProvider: ({ children }: { children: React.ReactNode }) => children,
    KeyboardAwareScrollView: ScrollView,
  };
});
jest.mock('react-native-compressor', () => ({
  getFileSize: jest.fn(),
  Image: { compress: jest.fn() },
  Video: { compress: jest.fn(), cancelCompression: jest.fn() },
}));
jest.mock('react-native-fast-image', () => require('react-native').Image);
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));
jest.mock('react-native-video', () => () => null);
jest.mock('../../AutoLockView', () => require('react-native').View);
jest.mock('@/assets/icons/feedback/close.svg', () => () => null);
jest.mock('@/assets/icons/feedback/close-dark.svg', () => () => null);
jest.mock('@/assets/icons/feedback/rabby-avatar.svg', () => () => null);
jest.mock('@/assets/icons/feedback/rabby-avatar-dark.svg', () => () => null);
jest.mock('@/assets/icons/feedback/user-avatar.svg', () => () => null);
jest.mock('@/assets/icons/feedback/user-avatar-dark.svg', () => () => null);
jest.mock(
  '@/assets2024/icons/common/checkbox-round-checked-cc.svg',
  () => () => null,
);
jest.mock(
  '@/assets2024/icons/common/checkbox-round-empty-cc.svg',
  () => () => null,
);

const getExtra = jest.mocked(getScreenshotFeedbackExtraSafely);
const postFeedback = jest.mocked(openapi.postClientFeedbackMessage);
const rememberedChoice = () =>
  (
    jest.requireMock('../hooks') as {
      includeAddressStore: {
        getState: () => { includeAddress: boolean };
        setState: (state: { includeAddress: boolean }) => void;
      };
    }
  ).includeAddressStore;

// The sheet schedules scroll-to-bottom work (setTimeout + rAF) after loads and
// sends. Let it run before the test ends so no timer outlives the environment.
const SCROLL_TIMERS_DRAIN_MS = 400;
let unmountChat: (() => void) | null = null;

async function renderChat() {
  const view = render(<FeedbackHistoryScreen />);
  unmountChat = view.unmount;
  await waitFor(() =>
    expect(openapi.getClientFeedbackMessages).toHaveBeenCalled(),
  );
  const checkbox = () => view.getByTestId(CHECKBOX_TEST_ID);
  const isChecked = () => checkbox().props.accessibilityState?.checked;
  const sendReply = async (text: string) => {
    fireEvent.changeText(
      view.getByPlaceholderText(
        'component.feedbackHistoryModal.replyPlaceholder',
      ),
      text,
    );
    await act(async () => {
      fireEvent.press(view.getByTestId('reply-submit'));
    });
    await waitFor(() => expect(postFeedback).toHaveBeenCalled());
  };
  return { view, checkbox, isChecked, sendReply };
}

describe('FeedbackHistoryScreen address sharing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFeedbackMessagesCacheForTest();
    mockIsFocused = true;
    mockRefreshKey = 0;
    rememberedChoice().setState({ includeAddress: true });
  });

  afterEach(async () => {
    unmountChat?.();
    unmountChat = null;
    await act(
      () =>
        new Promise<void>(resolve =>
          setTimeout(resolve, SCROLL_TIMERS_DRAIN_MS),
        ),
    );
  });

  it('sends a reply with addresses by default', async () => {
    const { view, isChecked, sendReply } = await renderChat();

    expect(
      view.getByText('component.screenshotModal.includeAddress'),
    ).toBeTruthy();
    expect(isChecked()).toBe(true);

    await sendReply('still broken');

    expect(getExtra).toHaveBeenCalledWith({ includeAddress: true });
    expect(postFeedback).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'still broken',
        extra: { app: 'extra' },
      }),
    );
  });

  it('sends without addresses once unchecked and keeps it unchecked after sending', async () => {
    const { checkbox, isChecked, sendReply } = await renderChat();

    fireEvent.press(checkbox());
    expect(isChecked()).toBe(false);
    expect(rememberedChoice().getState().includeAddress).toBe(false);

    await sendReply('still broken');

    expect(getExtra).toHaveBeenCalledWith({ includeAddress: false });
    expect(isChecked()).toBe(false);
  });

  it('opens with the remembered choice', async () => {
    rememberedChoice().setState({ includeAddress: false });
    const { isChecked, sendReply } = await renderChat();

    expect(isChecked()).toBe(false);

    await sendReply('still broken');

    expect(getExtra).toHaveBeenCalledWith({ includeAddress: false });
  });
});

describe('FeedbackHistoryScreen lifecycle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFeedbackMessagesCacheForTest();
    mockIsFocused = true;
    mockRefreshKey = 0;
    rememberedChoice().setState({ includeAddress: true });
  });

  afterEach(async () => {
    unmountChat?.();
    unmountChat = null;
    await act(
      () =>
        new Promise<void>(resolve =>
          setTimeout(resolve, SCROLL_TIMERS_DRAIN_MS),
        ),
    );
  });

  it('使用 NormalScreenContainer2024(bg1) 包裹，并将底部安全区留白放在滚动内容区', async () => {
    const view = render(<FeedbackHistoryScreen />);
    unmountChat = view.unmount;

    await waitFor(() =>
      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
    );

    const container = view.getByTestId('normal-screen-container');
    expect(container.props.accessibilityHint).toBe('bg1');

    const fullscreen = view.getByTestId('feedback-history-fullscreen');
    expect(
      StyleSheet.flatten(fullscreen.props.style).paddingBottom,
    ).toBeUndefined();

    const scrollView = view.UNSAFE_getByType(
      require('react-native').ScrollView,
    );
    expect(
      StyleSheet.flatten(scrollView.props.contentContainerStyle).paddingBottom,
    ).toBe(34);
  });

  it('失焦再重新聚焦时保留未发送草稿，且不重复拉取消息；失焦期间的 refreshKey 在重聚焦后补拉', async () => {
    const view = render(<FeedbackHistoryScreen />);
    unmountChat = view.unmount;

    await waitFor(() =>
      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
    );

    const input = view.getByPlaceholderText(
      'component.feedbackHistoryModal.replyPlaceholder',
    );
    fireEvent.changeText(input, 'unsent draft');
    expect(
      view.getByTestId('reply-submit').props.accessibilityState?.disabled,
    ).toBe(false);

    // 失焦后再聚焦（refreshKey 未变）：草稿保留、不重建输入框、不重复请求
    mockIsFocused = false;
    view.rerender(<FeedbackHistoryScreen />);
    mockIsFocused = true;
    view.rerender(<FeedbackHistoryScreen />);

    expect(
      view.getByPlaceholderText(
        'component.feedbackHistoryModal.replyPlaceholder',
      ),
    ).toBe(input);
    expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1);
    expect(
      view.getByTestId('reply-submit').props.accessibilityState?.disabled,
    ).toBe(false);

    await act(async () => {
      fireEvent.press(view.getByTestId('reply-submit'));
    });
    await waitFor(() =>
      expect(postFeedback).toHaveBeenCalledWith(
        expect.objectContaining({ content: 'unsent draft' }),
      ),
    );

    // 失焦期间 refreshKey 递增，回到聚焦后补拉一次
    jest.mocked(openapi.getClientFeedbackMessages).mockClear();
    mockIsFocused = false;
    mockRefreshKey = 1;
    view.rerender(<FeedbackHistoryScreen />);
    expect(openapi.getClientFeedbackMessages).not.toHaveBeenCalled();

    mockIsFocused = true;
    view.rerender(<FeedbackHistoryScreen />);
    await waitFor(() =>
      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
    );
  });

  it('首屏不发 t=0 未读请求，10s 后才开始未读轮询，并在失焦时停止', async () => {
    const originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    jest.useFakeTimers();
    try {
      jest
        .mocked(openapi.getClientFeedbackUnread)
        .mockResolvedValue({ unread_count: 2, status: null });

      const view = render(<FeedbackHistoryScreen />);
      unmountChat = view.unmount;

      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
      );
      expect(openapi.getClientFeedbackUnread).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(10 * 1000);
      });
      await waitFor(() =>
        expect(openapi.getClientFeedbackUnread).toHaveBeenCalledTimes(1),
      );
      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(2),
      );

      // 失焦后停止未读轮询
      mockIsFocused = false;
      view.rerender(<FeedbackHistoryScreen />);
      await act(async () => {
        jest.advanceTimersByTime(20 * 1000);
      });
      expect(openapi.getClientFeedbackUnread).toHaveBeenCalledTimes(1);

      // 卸载时清理待执行的 200ms 滚动定时器，卸载后不应再触发 scrollToEnd
      const scrollToEndSpy = jest.spyOn(RNScrollView.prototype, 'scrollToEnd');
      mockIsFocused = true;
      mockRefreshKey = 1;
      view.rerender(<FeedbackHistoryScreen />);
      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(3),
      );
      scrollToEndSpy.mockClear();
      view.unmount();
      unmountChat = null;
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(scrollToEndSpy).not.toHaveBeenCalled();
      scrollToEndSpy.mockRestore();
    } finally {
      jest.useRealTimers();
      Object.defineProperty(AppState, 'currentState', {
        configurable: true,
        writable: true,
        value: originalAppState as AppStateStatus,
      });
    }
  });

  it('消息拉取在途时收到新的 refreshKey 会排队补拉，不会静默丢弃', async () => {
    const originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    try {
      let resolveFirst!: (value: {
        messages: never[];
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          }),
      );

      const view = render(<FeedbackHistoryScreen />);
      unmountChat = view.unmount;

      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1);

      // 首轮请求尚在途时触发 refreshKey（如页内截屏提交反馈）
      mockRefreshKey = 1;
      view.rerender(<FeedbackHistoryScreen />);
      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolveFirst({ messages: [], total_count: 0 });
      });

      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(2),
      );
    } finally {
      Object.defineProperty(AppState, 'currentState', {
        configurable: true,
        writable: true,
        value: originalAppState as AppStateStatus,
      });
    }
  });

  it('排队补拉期间失焦或切到后台时不再发出第 2 次拉消息请求', async () => {
    const originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    try {
      let resolveFirst!: (value: {
        messages: never[];
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          }),
      );

      const view = render(<FeedbackHistoryScreen />);
      unmountChat = view.unmount;

      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1);

      mockRefreshKey = 1;
      view.rerender(<FeedbackHistoryScreen />);

      // 首轮尚未返回时页面失焦，第 2 轮排队请求不应在后台发出
      mockIsFocused = false;
      view.rerender(<FeedbackHistoryScreen />);

      await act(async () => {
        resolveFirst({ messages: [], total_count: 0 });
      });

      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(AppState, 'currentState', {
        configurable: true,
        writable: true,
        value: originalAppState as AppStateStatus,
      });
    }
  });

  it('非聚焦挂载时不提前拉消息，聚焦后才拉取；失焦时自动关闭媒体预览 Modal', async () => {
    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValue({
      messages: [
        {
          id: 'msg-img-1',
          conversation_id: 'conv-1',
          sender: 'ops',
          ops_user_id: 'ops-1',
          content: '',
          image_url_list: ['https://example.com/demo.png'],
          video_url_list: [],
          source: '',
          create_at: 1700000000,
        },
      ],
      total_count: 1,
    });

    mockIsFocused = false;
    const view = render(<FeedbackHistoryScreen />);
    unmountChat = view.unmount;

    expect(openapi.getClientFeedbackMessages).not.toHaveBeenCalled();

    mockIsFocused = true;
    view.rerender(<FeedbackHistoryScreen />);
    await waitFor(() =>
      expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
    );

    const imageNode = await waitFor(() => {
      const matched = view
        .UNSAFE_getAllByType(Image)
        .find(
          node => node.props.source?.uri === 'https://example.com/demo.png',
        );
      expect(matched).toBeTruthy();
      return matched!;
    });
    fireEvent.press(imageNode.parent!);
    expect(view.getByTestId('feedback-media-preview')).toBeTruthy();

    // 失焦后自动关闭预览 Modal
    mockIsFocused = false;
    view.rerender(<FeedbackHistoryScreen />);
    expect(view.queryByTestId('feedback-media-preview')).toBeNull();
  });

  it('从后台或失焦状态切回客服页时立刻检查一次未读消息，不干等 10s', async () => {
    const originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    try {
      jest
        .mocked(openapi.getClientFeedbackUnread)
        .mockResolvedValue({ unread_count: 1, status: null });

      const view = render(<FeedbackHistoryScreen />);
      unmountChat = view.unmount;

      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(1),
      );
      expect(openapi.getClientFeedbackUnread).not.toHaveBeenCalled();

      // 切走再切回（refreshKey 未变）：立刻查一次未读并拉取新回复
      mockIsFocused = false;
      view.rerender(<FeedbackHistoryScreen />);
      mockIsFocused = true;
      view.rerender(<FeedbackHistoryScreen />);

      await waitFor(() =>
        expect(openapi.getClientFeedbackUnread).toHaveBeenCalledTimes(1),
      );
      await waitFor(() =>
        expect(openapi.getClientFeedbackMessages).toHaveBeenCalledTimes(2),
      );
    } finally {
      Object.defineProperty(AppState, 'currentState', {
        configurable: true,
        writable: true,
        value: originalAppState as AppStateStatus,
      });
    }
  });

  it('冷启动首次进入在接口返回前先展示 1 条 Rabby 欢迎语，返回后不重复展示', async () => {
    let resolveInitial!: (value: {
      messages: Array<{
        id: string;
        conversation_id: string;
        sender: 'user' | 'ops';
        ops_user_id: string | null;
        content: string;
        image_url_list: string[];
        video_url_list: string[];
        source: string;
        create_at: number;
      }>;
      total_count: number;
    }) => void;
    jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveInitial = resolve;
        }),
    );

    const view = render(<FeedbackHistoryScreen />);
    unmountChat = view.unmount;

    const welcomeText =
      'Need help? Share your feedback directly with the Rabby team in this chat.';
    expect(view.getAllByText(welcomeText)).toHaveLength(1);

    await act(async () => {
      resolveInitial({
        messages: [
          {
            id: 'msg-first-1',
            conversation_id: 'conv-1',
            sender: 'user',
            ops_user_id: null,
            content: 'hello rabby',
            image_url_list: [],
            video_url_list: [],
            source: '',
            create_at: 1700000001,
          },
        ],
        total_count: 1,
      });
    });

    await waitFor(() => expect(view.getByText('hello rabby')).toBeTruthy());
    expect(view.getAllByText(welcomeText)).toHaveLength(1);
  });

  it('退出再重进全屏客服页时首帧立刻展示缓存的历史消息与欢迎语，接口返回后无缝更新', async () => {
    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
      messages: [
        {
          id: 'msg-cached-1',
          conversation_id: 'conv-1',
          sender: 'user',
          ops_user_id: null,
          content: 'previous feedback',
          image_url_list: [],
          video_url_list: [],
          source: '',
          create_at: 1700000001,
        },
      ],
      total_count: 1,
    });

    const firstView = render(<FeedbackHistoryScreen />);
    unmountChat = firstView.unmount;
    await waitFor(() =>
      expect(firstView.getByText('previous feedback')).toBeTruthy(),
    );
    expect(
      firstView.getByText(
        'Need help? Share your feedback directly with the Rabby team in this chat.',
      ),
    ).toBeTruthy();

    // 退出页面卸载
    firstView.unmount();
    unmountChat = null;

    // 第二次重新进入：接口尚未返回前，应直接展示缓存的欢迎语和历史消息
    let resolveReload!: (value: {
      messages: Array<{
        id: string;
        conversation_id: string;
        sender: 'user' | 'ops';
        ops_user_id: string | null;
        content: string;
        image_url_list: string[];
        video_url_list: string[];
        source: string;
        create_at: number;
      }>;
      total_count: number;
    }) => void;
    jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveReload = resolve;
        }),
    );

    const secondView = render(<FeedbackHistoryScreen />);
    unmountChat = secondView.unmount;

    expect(
      secondView.getByText(
        'Need help? Share your feedback directly with the Rabby team in this chat.',
      ),
    ).toBeTruthy();
    expect(secondView.getByText('previous feedback')).toBeTruthy();

    // 接口返回最新消息后无缝更新
    await act(async () => {
      resolveReload({
        messages: [
          {
            id: 'msg-cached-1',
            conversation_id: 'conv-1',
            sender: 'user',
            ops_user_id: null,
            content: 'previous feedback',
            image_url_list: [],
            video_url_list: [],
            source: '',
            create_at: 1700000001,
          },
          {
            id: 'msg-new-2',
            conversation_id: 'conv-1',
            sender: 'ops',
            ops_user_id: 'ops-1',
            content: 'latest reply',
            image_url_list: [],
            video_url_list: [],
            source: '',
            create_at: 1700000002,
          },
        ],
        total_count: 2,
      });
    });

    await waitFor(() =>
      expect(secondView.getByText('latest reply')).toBeTruthy(),
    );
  });

  it('缓存重进时在首帧滚底前隐藏列表、布局后立即同步滚底并在首轮加载完成后再开启位置锚定', async () => {
    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
      messages: [
        {
          id: 'msg-scroll-1',
          conversation_id: 'conv-1',
          sender: 'user',
          ops_user_id: null,
          content: 'cached message',
          image_url_list: [],
          video_url_list: [],
          source: '',
          create_at: 1700000001,
        },
      ],
      total_count: 1,
    });

    const firstView = render(<FeedbackHistoryScreen />);
    unmountChat = firstView.unmount;
    await waitFor(() =>
      expect(firstView.getByText('cached message')).toBeTruthy(),
    );
    firstView.unmount();
    unmountChat = null;

    jest.useFakeTimers();
    const scrollToEndSpy = jest.spyOn(RNScrollView.prototype, 'scrollToEnd');
    try {
      let resolveReload!: (value: {
        messages: Array<{
          id: string;
          conversation_id: string;
          sender: 'user' | 'ops';
          ops_user_id: string | null;
          content: string;
          image_url_list: string[];
          video_url_list: string[];
          source: string;
          create_at: number;
        }>;
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveReload = resolve;
          }),
      );

      const secondView = render(<FeedbackHistoryScreen />);
      unmountChat = secondView.unmount;

      const scrollView = secondView.getByTestId('feedback-history-scroll-view');
      expect(StyleSheet.flatten(scrollView.props.style).opacity).toBe(0);
      expect(scrollView.props.maintainVisibleContentPosition).toBeUndefined();

      scrollToEndSpy.mockClear();
      act(() => {
        fireEvent(scrollView, 'contentSizeChange', 375, 1200);
      });
      // 无需等待 200ms 定时器，onContentSizeChange 立即同步滚到底部
      expect(scrollToEndSpy).toHaveBeenCalledWith({ animated: false });

      act(() => {
        jest.advanceTimersByTime(32);
      });
      expect(
        StyleSheet.flatten(
          secondView.getByTestId('feedback-history-scroll-view').props.style,
        ).opacity,
      ).toBeUndefined();

      await act(async () => {
        resolveReload({
          messages: [
            {
              id: 'msg-scroll-1',
              conversation_id: 'conv-1',
              sender: 'user',
              ops_user_id: null,
              content: 'cached message',
              image_url_list: [],
              video_url_list: [],
              source: '',
              create_at: 1700000001,
            },
          ],
          total_count: 1,
        });
      });
      act(() => {
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'contentSizeChange',
          375,
          1200,
        );
        jest.advanceTimersByTime(32);
      });

      expect(
        secondView.getByTestId('feedback-history-scroll-view').props
          .maintainVisibleContentPosition,
      ).toEqual({ minIndexForVisible: 0 });
    } finally {
      scrollToEndSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('缓存重进且远端消息与缓存一致时，向上分页加载历史消息不会触发强制滚回底部', async () => {
    const latestMessage = {
      id: 'msg-latest',
      conversation_id: 'conv-1',
      sender: 'user' as const,
      ops_user_id: null,
      content: 'latest message',
      image_url_list: [],
      video_url_list: [],
      source: '',
      create_at: 1700000002,
    };
    const olderMessage = {
      id: 'msg-older',
      conversation_id: 'conv-1',
      sender: 'ops' as const,
      ops_user_id: 'ops-1',
      content: 'older history',
      image_url_list: [],
      video_url_list: [],
      source: '',
      create_at: 1700000001,
    };

    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
      messages: [latestMessage],
      total_count: 2,
    });

    const firstView = render(<FeedbackHistoryScreen />);
    unmountChat = firstView.unmount;
    await waitFor(() =>
      expect(firstView.getByText('latest message')).toBeTruthy(),
    );
    firstView.unmount();
    unmountChat = null;

    jest.useFakeTimers();
    const scrollToEndSpy = jest.spyOn(RNScrollView.prototype, 'scrollToEnd');
    try {
      let resolveReload!: (value: {
        messages: Array<typeof latestMessage>;
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveReload = resolve;
          }),
      );

      const secondView = render(<FeedbackHistoryScreen />);
      unmountChat = secondView.unmount;

      const scrollView = secondView.getByTestId('feedback-history-scroll-view');
      act(() => {
        fireEvent(scrollView, 'contentSizeChange', 375, 1200);
        jest.advanceTimersByTime(32);
      });

      await act(async () => {
        resolveReload({
          messages: [latestMessage],
          total_count: 2,
        });
      });
      act(() => {
        jest.advanceTimersByTime(32);
      });

      scrollToEndSpy.mockClear();

      jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
        messages: [olderMessage],
        total_count: 2,
      });

      await act(async () => {
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'scrollEndDrag',
          { nativeEvent: { contentOffset: { x: 0, y: 0 } } },
        );
      });

      await waitFor(() =>
        expect(secondView.getByText('older history')).toBeTruthy(),
      );

      act(() => {
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'contentSizeChange',
          375,
          1800,
        );
        jest.advanceTimersByTime(32);
      });

      expect(scrollToEndSpy).not.toHaveBeenCalled();
    } finally {
      scrollToEndSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('缓存重进且远端消息与缓存一致时，用户开始拖动后再发生内容高度变化不会触发强制滚回底部', async () => {
    const cachedMessage = {
      id: 'msg-drag-1',
      conversation_id: 'conv-1',
      sender: 'user' as const,
      ops_user_id: null,
      content: 'cached drag message',
      image_url_list: [],
      video_url_list: [],
      source: '',
      create_at: 1700000001,
    };

    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
      messages: [cachedMessage],
      total_count: 1,
    });

    const firstView = render(<FeedbackHistoryScreen />);
    unmountChat = firstView.unmount;
    await waitFor(() =>
      expect(firstView.getByText('cached drag message')).toBeTruthy(),
    );
    firstView.unmount();
    unmountChat = null;

    jest.useFakeTimers();
    const scrollToEndSpy = jest.spyOn(RNScrollView.prototype, 'scrollToEnd');
    try {
      let resolveReload!: (value: {
        messages: Array<typeof cachedMessage>;
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveReload = resolve;
          }),
      );

      const secondView = render(<FeedbackHistoryScreen />);
      unmountChat = secondView.unmount;

      const scrollView = secondView.getByTestId('feedback-history-scroll-view');
      act(() => {
        fireEvent(scrollView, 'contentSizeChange', 375, 1200);
        jest.advanceTimersByTime(32);
      });

      await act(async () => {
        resolveReload({
          messages: [cachedMessage],
          total_count: 1,
        });
      });
      act(() => {
        jest.advanceTimersByTime(32);
      });

      scrollToEndSpy.mockClear();

      act(() => {
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'scrollBeginDrag',
        );
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'contentSizeChange',
          375,
          1400,
        );
        jest.advanceTimersByTime(32);
      });

      expect(scrollToEndSpy).not.toHaveBeenCalled();
    } finally {
      scrollToEndSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('远端消息返回后下一帧滚底执行前用户开始拖动，仍会保留位置锚定并取消待执行的滚底', async () => {
    const cachedMessage = {
      id: 'msg-race-1',
      conversation_id: 'conv-1',
      sender: 'user' as const,
      ops_user_id: null,
      content: 'race message',
      image_url_list: [],
      video_url_list: [],
      source: '',
      create_at: 1700000001,
    };

    jest.mocked(openapi.getClientFeedbackMessages).mockResolvedValueOnce({
      messages: [cachedMessage],
      total_count: 2,
    });

    const firstView = render(<FeedbackHistoryScreen />);
    unmountChat = firstView.unmount;
    await waitFor(() =>
      expect(firstView.getByText('race message')).toBeTruthy(),
    );
    firstView.unmount();
    unmountChat = null;

    jest.useFakeTimers();
    const scrollToEndSpy = jest.spyOn(RNScrollView.prototype, 'scrollToEnd');
    try {
      let resolveReload!: (value: {
        messages: Array<typeof cachedMessage>;
        total_count: number;
      }) => void;
      jest.mocked(openapi.getClientFeedbackMessages).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveReload = resolve;
          }),
      );

      const secondView = render(<FeedbackHistoryScreen />);
      unmountChat = secondView.unmount;

      const scrollView = secondView.getByTestId('feedback-history-scroll-view');
      act(() => {
        fireEvent(scrollView, 'contentSizeChange', 375, 1200);
        jest.advanceTimersByTime(32);
      });

      await act(async () => {
        resolveReload({
          messages: [cachedMessage],
          total_count: 2,
        });
      });

      scrollToEndSpy.mockClear();

      // 在 requestAnimationFrame 执行前用户开始拖动
      act(() => {
        fireEvent(
          secondView.getByTestId('feedback-history-scroll-view'),
          'scrollBeginDrag',
        );
      });

      expect(
        secondView.getByTestId('feedback-history-scroll-view').props
          .maintainVisibleContentPosition,
      ).toEqual({ minIndexForVisible: 0 });

      act(() => {
        jest.advanceTimersByTime(32);
      });
      expect(scrollToEndSpy).not.toHaveBeenCalled();
    } finally {
      scrollToEndSpy.mockRestore();
      jest.useRealTimers();
    }
  });
});
