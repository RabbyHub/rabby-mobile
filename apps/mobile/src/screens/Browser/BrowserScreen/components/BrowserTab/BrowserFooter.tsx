import React from 'react';
import { TouchableOpacity, View } from 'react-native';

import {
  RcIconBackCC,
  RcIconForwardCC,
  RcIconMoreCC,
  RcIconRefreshCC,
  RcIconTabsCC,
  ReactIconHome,
} from '@/assets2024/icons/browser';
import { IS_ANDROID } from '@/core/native/utils';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo, makeDebugBorder } from '@/utils/styles';
import { urlUtils } from '@rabby-wallet/base-utils';
import { DropdownMenuView } from './DropdownMenuView';
import { WebViewProps } from 'react-native-webview';
import { Text } from '@/components/Typography';

export function BrowserFooter({
  isConnected,
  canGoBack,
  canGoForward,
  canReload,
  canViewMore,
  tabsCount,
  isBookmark,
  url,
  contentMode,
  onGoBack,
  onGoForward,
  onReload,
  onViewTabs,
  onBookmark,
  onDisconnect,
  onContentModeChange,
  onGoHome,
  isDapp,
}: {
  isBookmark?: boolean;
  isConnected?: boolean;
  canReload?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  url?: string;
  tabsCount?: number;
  canViewMore?: boolean;
  contentMode?: WebViewProps['contentMode'];
  isDapp?: boolean;

  onGoBack?(): void;
  onGoForward?(): void;
  onReload?(): void;
  onViewTabs?(): void;
  onBookmark?(): void;
  onDisconnect?(): void;
  onContentModeChange?(v: WebViewProps['contentMode']): void;
  onGoHome?(): void;
}) {
  const { colorsTurbo, styles, isLight } = useThemeTurbo({
    getStyle,
  });

  const menuConfigs = React.useMemo(() => {
    const urlInfo = urlUtils.canoicalizeDappUrl(url || '');

    const menuActions = [
      isDapp && {
        title: 'Favorite',
        iosIconSource: isBookmark
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite_filled.png')
          : isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite_dark.png'),
        androidIconName: isBookmark
          ? 'ic_rabby_menu_favorite_filled'
          : isLight
          ? 'ic_rabby_menu_favorite'
          : 'ic_rabby_menu_favorite_dark',
        key: 'favorite',
        onSelect: () => {
          onBookmark?.();
        },
      },
      {
        title:
          contentMode === 'desktop'
            ? 'Request Mobile Site'
            : 'Request DeskTop Site',
        iosIconSource: isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_content_mode.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_content_mode_dark.png'),

        androidIconName: isLight
          ? 'ic_rabby_menu_content_mode'
          : 'ic_rabby_menu_content_mode_dark',
        key: 'contentMode',
        onSelect: () => {
          onContentModeChange?.(
            contentMode === 'desktop' ? 'mobile' : 'desktop',
          );
        },
      },

      isConnected && {
        title: 'Close and Disconnect',
        textColor: colorsTurbo['red-dark'],
        iosIconSource: require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_close.png'),
        androidIconName: 'ic_rabby_menu_close',
        key: 'disconnect',
        onSelect: () => {
          onDisconnect?.();
        },
      },
    ].filter(Boolean);

    if (IS_ANDROID) {
      return {
        menuActions: [
          // patch for Android
          {
            title: urlInfo.hostname,
            key: 'hostname',
            disabled: true,
            onSelect: () => void 0,
          },
          ...menuActions,
        ],
      } as React.ComponentProps<typeof DropdownMenuView>['menuConfig'];
    }

    return {
      iosMenuTitle: urlInfo.hostname,
      menuActions: menuActions.reverse(),
    } as React.ComponentProps<typeof DropdownMenuView>['menuConfig'];
  }, [
    url,
    isDapp,
    isBookmark,
    isLight,
    contentMode,
    isConnected,
    colorsTurbo,
    onBookmark,
    onContentModeChange,
    onDisconnect,
  ]);

  return (
    <View style={[styles.navControls]}>
      <TouchableOpacity style={[styles.navControlItem]} onPress={onGoHome}>
        <ReactIconHome
          width={44}
          height={44}
          color={colorsTurbo['neutral-title-1']}
          backgroundColor={colorsTurbo['neutral-bg-5']}
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.navControlItem]}
        disabled={!canGoBack}
        onPress={onGoBack}>
        <RcIconBackCC
          width={44}
          height={44}
          color={
            canGoBack
              ? colorsTurbo['neutral-body']
              : colorsTurbo['neutral-info']
          }
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.navControlItem]}
        disabled={!canGoForward}
        onPress={onGoForward}>
        <RcIconForwardCC
          width={44}
          height={44}
          color={
            canGoForward
              ? colorsTurbo['neutral-body']
              : colorsTurbo['neutral-info']
          }
        />
      </TouchableOpacity>
      <TouchableOpacity
        disabled={!canReload}
        style={[styles.navControlItem]}
        onPress={onReload}>
        <RcIconRefreshCC
          width={44}
          height={44}
          color={
            canReload
              ? colorsTurbo['neutral-body']
              : colorsTurbo['neutral-info']
          }
        />
      </TouchableOpacity>
      {canViewMore ? (
        <View style={[styles.navControlItem]}>
          <DropdownMenuView menuConfig={menuConfigs}>
            <RcIconMoreCC
              width={44}
              height={44}
              color={colorsTurbo['neutral-body']}
            />
          </DropdownMenuView>
        </View>
      ) : (
        <View style={[styles.navControlItem]}>
          <RcIconMoreCC
            width={44}
            height={44}
            color={colorsTurbo['neutral-info']}
          />
        </View>
      )}
    </View>
  );
}
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  navControls: {
    width: '100%',
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    // ...makeDebugBorder(),
  },
  navControlItem: {
    height: '100%',
    width: '100%',
    flexShrink: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    // ...makeDebugBorder('orange'),
  },
  tabIconContainer: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  tabCountContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,

    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCount: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '700',
  },
}));
