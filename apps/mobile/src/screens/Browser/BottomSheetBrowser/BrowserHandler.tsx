import { RcIconClose1CC, RcIconMore1CC } from '@/assets2024/icons/browser';
import { IS_ANDROID } from '@/core/native/utils';
import {
  useBrowser,
  useBrowserActiveTabState,
} from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { EVENT_BROWSER_ACTION, eventBus } from '@/utils/events';
import { createGetStyles2024 } from '@/utils/styles';
import { urlUtils } from '@rabby-wallet/base-utils';
import { useMemoizedFn } from 'ahooks';
import React, { useMemo } from 'react';
import { Alert, Image, StyleSheet, View } from 'react-native';
import { DropdownMenuView } from '../BrowserScreen/components/BrowserTab/DropdownMenuView';
import { useTranslation } from 'react-i18next';
import {
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native-gesture-handler';
import { KeyboardController } from 'react-native-keyboard-controller';
import RcIconFavoriteCC from '@/assets2024/icons/browser/favorite-cc.svg';
import { useDapps } from '@/hooks/useDapps';
import { toast } from '@/components2024/Toast';
import { apisDapp } from '@/core/apis';
import { withBrowserDappServices } from '@/hooks/browser/browserServiceDependencies';
import { HISTORY_LIST_TITLE } from '@/screens/Transaction/historyListTitle';
import { BrowserHistoryEntryIcon } from './BrowserHistoryEntryIcon';
import { HyperliquidPerpsEntry } from './HyperliquidPerpsEntry';
import { isHyperliquidAppUrl } from './hyperliquidPerpsAccount';

const BrowserHandlerContent = () => {
  const { styles, isLight, colors2024 } = useTheme2024({
    getStyle,
  });
  const { t } = useTranslation();
  const {
    browserState,
    setPartialBrowserState,
    closeTab,
    onHideBrowser,
    activeTabId,
  } = useBrowser();
  const handleCloseBrowser = useMemoizedFn(() => {
    closeTab(activeTabId);
    setPartialBrowserState({
      isShowBrowser: false,
      isShowSearch: false,
      searchText: '',
      searchTabId: '',
      trigger: '',
    });
    // onHideBrowser();
  });

  const handleOpenHistory = useMemoizedFn(() => {
    // The page may hold the keyboard, which would stay above the layer.
    void KeyboardController.dismiss();
    setPartialBrowserState({ isShowHistory: true });
  });

  const [activeTabState] = useBrowserActiveTabState();
  const showHyperliquidEntry = isHyperliquidAppUrl(activeTabState.url);

  const handleAction = useMemoizedFn(
    (
      type:
        | 'refresh'
        | 'disconnect'
        | 'favorite'
        | 'contentMode'
        | 'clearCache',
    ) => {
      eventBus.emit(EVENT_BROWSER_ACTION, {
        type,
      });
    },
  );

  const { dapps } = useDapps();
  const connectedDapps = useMemo(() => {
    return Object.values(dapps).filter(item => item.isConnected);
  }, [dapps]);

  const handleDisconnectAll = useMemoizedFn(() => {
    Alert.alert(
      t('page.browser.disconnectAllAlert.title'),
      t('page.browser.disconnectAllAlert.desc', {
        count: connectedDapps.length,
      }),
      [
        {
          text: t('global.Cancel'),
          // style: 'cancel',
          onPress: () => {},
        },
        {
          text: t('global.Confirm'),
          // style: 'destructive',
          onPress: () => {
            void Promise.all(
              connectedDapps.map(dapp => apisDapp.disconnect(dapp.origin)),
            ).catch(console.error);
            toast.success(t('page.browser.disconnectAllAlert.success'));
          },
        },
      ],
    );
  });

  const menuConfigs = React.useMemo(() => {
    const urlInfo = urlUtils.canoicalizeDappUrl(activeTabState.url || '');

    const menuActions = [
      {
        title: t('page.browser.menu.refresh'),
        iosIconSource: isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_refresh.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_refresh_dark.png'),
        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: isLight
          ? 'ic_rabby_menu_refresh'
          : 'ic_rabby_menu_refresh_dark',
        key: 'refresh',
        onSelect: () => {
          handleAction('refresh');
        },
      },
      activeTabState.isDapp && {
        title: t('page.browser.menu.favorite'),
        iosIconSource: activeTabState.isBookmark
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite_filled.png')
          : isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_favorite_dark.png'),
        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: activeTabState.isBookmark
          ? 'ic_rabby_menu_favorite_filled'
          : isLight
          ? 'ic_rabby_menu_favorite'
          : 'ic_rabby_menu_favorite_dark',
        key: 'favorite',
        onSelect: () => {
          handleAction('favorite');
        },
      },
      {
        title:
          activeTabState.contentMode === 'desktop'
            ? t('page.browser.menu.contentModeMobile')
            : t('page.browser.menu.contentModeDesktop'),
        iosIconSource: isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_content_mode.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_content_mode_dark.png'),

        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: isLight
          ? 'ic_rabby_menu_content_mode'
          : 'ic_rabby_menu_content_mode_dark',
        key: 'contentMode',
        onSelect: () => {
          handleAction('contentMode');
        },
      },
      {
        title: t('page.browser.menu.clearCache'),
        iosIconSource: isLight
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_clear_cache.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_clear_cache_dark.png'),

        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: isLight
          ? 'ic_rabby_menu_clear_cache'
          : 'ic_rabby_menu_clear_cache_dark',
        key: 'clearCache',
        onSelect: () => {
          handleAction('clearCache');
        },
      },

      activeTabState.isConnected && {
        title: t('page.browser.menu.disconnect'),
        textColor: colors2024['red-dark'],
        iosIconSource: require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_disconnect.png'),
        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: 'ic_rabby_menu_disconnect',
        key: 'disconnect',
        onSelect: () => {
          handleAction('disconnect');
        },
      },

      connectedDapps?.length && {
        title: t('page.browser.menu.disconnectAll'),
        textColor: colors2024['red-dark'],
        iosIconSource: require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_disconnect_all.png'),
        androidIcon: { color: colors2024['neutral-body'] },
        androidIconName: 'ic_rabby_menu_disconnect_all',
        key: 'disconnectAll',
        onSelect: () => {
          handleDisconnectAll();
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
      menuActions: menuActions,
    } as React.ComponentProps<typeof DropdownMenuView>['menuConfig'];
  }, [
    activeTabState.contentMode,
    activeTabState.isBookmark,
    activeTabState.isConnected,
    activeTabState.isDapp,
    activeTabState.url,
    colors2024,
    connectedDapps?.length,
    handleAction,
    handleDisconnectAll,
    isLight,
    t,
  ]);

  return (
    <TouchableWithoutFeedback
      onPress={() => {
        // setPartialBrowserState({
        //   isShowBrowser: false,
        // });
      }}>
      {browserState.isShowBrowser &&
      !browserState.isShowSearch &&
      !browserState.isShowManage ? (
        <View style={styles.handleComponent}>
          <View style={styles.leadingGroup}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={HISTORY_LIST_TITLE}
              testID="browser-history-entry"
              hitSlop={HISTORY_ENTRY_HIT_SLOP}
              onPress={handleOpenHistory}>
              <View style={styles.historyEntry}>
                <BrowserHistoryEntryIcon />
              </View>
            </TouchableOpacity>
            {showHyperliquidEntry ? <HyperliquidPerpsEntry /> : null}
          </View>
          <View style={styles.handleComponentContainer}>
            {activeTabState.isDapp ? (
              <>
                <TouchableOpacity
                  onPress={() => {
                    handleAction('favorite');
                  }}
                  hitSlop={5}>
                  <View style={{ paddingLeft: 12 }}>
                    <RcIconFavoriteCC
                      color={
                        activeTabState.isBookmark
                          ? colors2024['orange-default']
                          : colors2024['neutral-line']
                      }
                      width={24}
                      height={24}
                    />
                  </View>
                </TouchableOpacity>
                <View style={styles.divider} />
              </>
            ) : null}

            {activeTabState.url ? (
              <DropdownMenuView menuConfig={menuConfigs}>
                <View
                  style={[
                    styles.handleItem,
                    !activeTabState.isDapp && styles.handleItemFirst,
                  ]}>
                  <RcIconMore1CC
                    width={24}
                    height={24}
                    color={colors2024['neutral-title-1']}
                  />
                </View>
              </DropdownMenuView>
            ) : (
              <View
                style={[
                  styles.handleItem,
                  !activeTabState.isDapp && styles.handleItemFirst,
                ]}>
                <RcIconMore1CC
                  width={24}
                  height={24}
                  color={colors2024['neutral-title-1']}
                />
              </View>
            )}
            <View style={styles.divider} />

            <TouchableOpacity onPress={handleCloseBrowser} hitSlop={5}>
              <View style={styles.handleItemLast}>
                <RcIconClose1CC
                  width={24}
                  height={24}
                  color={colors2024['neutral-title-1']}
                />
              </View>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.placeholder} />
      )}
    </TouchableWithoutFeedback>
  );
};

const BrowserHandlerWithServices = withBrowserDappServices(
  BrowserHandlerContent,
);

export const BrowserHandler = () => {
  const { styles } = useTheme2024({ getStyle });
  const { browserState } = useBrowser();

  return (
    <View style={styles.placeholder}>
      {browserState.isShowBrowser ? <BrowserHandlerWithServices /> : null}
    </View>
  );
};

const HANDLE_HEIGHT = 40;
const HANDLE_PADDING_BOTTOM = 7;
// Same height as the actions capsule, which fills the row.
const HISTORY_ENTRY_SIZE = HANDLE_HEIGHT - HANDLE_PADDING_BOTTOM;
const HISTORY_ENTRY_HIT_SLOP = { top: 5, bottom: 6, left: 6, right: 4 };
// keep the capsule off the screen edge when there is no status bar on top,
// e.g. on the iPhone Duo cover screen
const MIN_TOP_GAP = 10;

const getStyle = createGetStyles2024(
  ({ colors2024, isLight, safeAreaInsets }) => {
    const topGap = Math.max(0, MIN_TOP_GAP - safeAreaInsets.top);
    // Opaque: the page below the browser would show through behind the icons
    // (dark neutral-bg-5 is 50% alpha).
    const entryBackground = isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'];

    return {
      handleComponent: {
        display: 'flex',
        flexDirection: 'row',
        paddingTop: topGap,
        paddingBottom: HANDLE_PADDING_BOTTOM,
        justifyContent: 'space-between',
        gap: 8,
        paddingLeft: 16,
        // The sheet container is already inset to the content width on the
        // iPhone Duo outer screen, so only the regular edge gap is needed.
        paddingRight: 10,
        height: HANDLE_HEIGHT + topGap,
      },
      // Shrinks before the actions capsule does when the entries are wide.
      leadingGroup: {
        flexDirection: 'row',
        flexShrink: 1,
        gap: 8,
      },
      historyEntry: {
        width: HISTORY_ENTRY_SIZE,
        height: HISTORY_ENTRY_SIZE,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 17,
        borderCurve: 'continuous',
        backgroundColor: entryBackground,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors2024['neutral-contrast'],
      },
      handleComponentContainer: {
        display: 'flex',
        backgroundColor: entryBackground,
        alignItems: 'center',
        flexDirection: 'row',
        borderRadius: 19,
        borderCurve: 'continuous',
        gap: 8,

        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors2024['neutral-contrast'],
      },
      handleItemFirst: {
        paddingVertical: 4,
        paddingLeft: 12,
      },
      handleItem: {
        paddingVertical: 4,
      },
      handleItemLast: {
        paddingVertical: 4,
        paddingRight: 12,
      },
      divider: {
        // width: StyleSheet.hairlineWidth,
        width: 1,
        height: 20,
        backgroundColor: colors2024['neutral-line'],
      },
      placeholder: {
        height: HANDLE_HEIGHT + topGap,
      },
    };
  },
);
