import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  StyleProp,
  TextStyle,
  View,
  ViewStyle,
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { NavigationContext, useFocusEffect } from '@react-navigation/native';
import { IS_IOS } from '@/core/native/utils';

import { useTheme2024 } from '@/hooks/theme';
import { HeaderBackButton } from '@/hooks/navigation';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { createGetStyles2024 } from '@/utils/styles';

import { AssetAvatar } from '@/components';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { getTokenSymbol } from '@/utils/token';
import { useAssetsRefreshing } from '@/screens/Search/useAssets';
import LoadingCircle from '@/components2024/RotateLoadingCircle';
import RcIconCopyCC from '@/assets2024/singleHome/copy-cc.svg';
import { trigger } from 'react-native-haptic-feedback';
import { toastCopyAddressSuccess } from '@/components/AddressViewer/CopyAddress';
import { findChain } from '@/utils/chain';
import { ITokenItem } from '@/store/tokens';
import { useRemovedTokens } from '@/hooks/useRemovedTokens';
import { useTriggerTagAssets } from '@/screens/Home/hooks/refresh';
import { RightMore } from './RightMore';
import { isLpToken } from '@/utils/lpToken';
import LpTokenIcon from '@/screens/Home/components/LpTokenIcon';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import { ellipsisAddress } from '@/utils/address';
import Clipboard from '@react-native-clipboard/clipboard';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { Button } from '@/components2024/Button';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { BOTTOM_BUTTON_DOUBLE_HEIGHT } from '@/constant/layout';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { useAccountSceneVisible } from '@/components/AccountSwitcher/hooks';
import { usePreFetchBeforeEnterScene } from '@/hooks/accountsSwitcher';
import { useTokenDetailSceneAccount } from '../useTokenDetailSceneAccount';

// iOS reserves ~65pt for the native back item (44pt item + bar inset/spacing),
// so the title row is sized to the remaining width and its content flows from
// the left, right after the back button.
// The width is resolved per render (not at module scope) so a foldable window
// change - or the safe-area-driven width published by SafeWindowFrame - is
// picked up without remounting the screen.
const getHeaderRowWidth = (windowWidth: number): ViewStyle['width'] =>
  IS_IOS ? Math.max(0, windowWidth - 65) : '100%';

// Fixed width for the header-right slot so hiding the menu never re-flows the row.
const RIGHT_SLOT_STYLE = {
  width: '100%',
  // Fill the header row: the trailing action's tap target must be at least the
  // row height, not just the 24pt icon (QA 1328 tap-area rule).
  height: '100%',
  alignItems: 'flex-end',
  justifyContent: 'center',
} as const;

interface Props {
  token: ITokenItem;
  style?: StyleProp<ViewStyle>;
  tokenSize?: number;
  chainSize?: number;
  borderChain?: boolean;
  title?: string;
  titleStyle?: StyleProp<TextStyle>;
  rootStyle?: StyleProp<ViewStyle>;
  disableRefresh?: boolean;
  showCopyIcon?: boolean;
  /** Render as a plain full-width row (used inside the custom header). */
  embedded?: boolean;
}
export const TokenDetailHeaderArea: React.FC<Props> = ({
  token,
  style,
  tokenSize = 35,
  chainSize = 16,
  borderChain = false,
  title,
  titleStyle,
  rootStyle,
  disableRefresh = false,
  showCopyIcon = false,
  embedded = false,
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { width: windowWidth } = useWindowDimensions();
  const headerRowStyle = useMemo<ViewStyle>(
    () => ({ width: embedded ? '100%' : getHeaderRowWidth(windowWidth) }),
    [embedded, windowWidth],
  );
  const { refreshing } = useAssetsRefreshing();
  const { t } = useTranslation();
  const [copyConfirmVisible, setCopyConfirmVisible] = useState(false);
  const closeCopyConfirm = useCallback(() => setCopyConfirmVisible(false), []);

  // This presentation component is also rendered in the account-switcher
  // portal, outside the screen's navigation context.
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    const unsubscribe = navigation?.addListener('blur', closeCopyConfirm);
    return () => {
      unsubscribe?.();
      closeCopyConfirm();
    };
  }, [navigation, closeCopyConfirm]);

  const isNativeToken = useMemo(() => {
    const chain = findChain({ serverId: token?.chain });
    return token?.id === chain?.nativeTokenAddress;
  }, [token?.id, token?.chain]);

  const handleCopyAddress = useCallback(
    (evt?: GestureResponderEvent) => {
      evt?.stopPropagation?.();
      if (!token?.id || isNativeToken) {
        return;
      }
      trigger('impactLight', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
      Clipboard.setString(token.id);
      setCopyConfirmVisible(true);
      toastCopyAddressSuccess({
        title: t('page.tokenDetail.copyCA'),
      });
    },
    [isNativeToken, t, token.id],
  );

  const displayCopy = useMemo(
    () => showCopyIcon && !isNativeToken,
    [isNativeToken, showCopyIcon],
  );

  return (
    <View style={[styles.root, headerRowStyle, rootStyle]}>
      <View style={[styles.container, style]}>
        <View style={styles.token}>
          <AssetAvatar
            logo={token?.logo_url}
            // style={mediaStyle}
            size={tokenSize}
            chain={token?.chain}
            chainSize={chainSize}
            innerChainStyle={borderChain ? styles.chainLogo : undefined}
          />
          <View style={styles.middleContainer}>
            <View style={styles.titleContainer}>
              <Text
                style={[
                  displayCopy ? styles.showCopySymbol : styles.tokenSymbol,
                  titleStyle,
                ]}
                numberOfLines={1}
                ellipsizeMode="tail">
                {title || getTokenSymbol(token)}
              </Text>
              {isLpToken(token) && (
                <View style={styles.lpTokenIconContainer}>
                  <LpTokenIcon protocolId={token.protocol_id || ''} />
                </View>
              )}
            </View>
            {displayCopy && (
              <CustomTouchableOpacity
                as="RNGHTouchableOpacity"
                style={styles.touchBox}
                onPress={handleCopyAddress}>
                <Text
                  style={styles.contractAddress}
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {ellipsisAddress(token.id)}
                </Text>
                <RcIconCopyCC style={styles.copy} />
              </CustomTouchableOpacity>
            )}
          </View>
          {!disableRefresh && refreshing && <LoadingCircle />}
        </View>
      </View>
      {displayCopy && (
        <CopyConfirmModal
          modalId={MODAL_GATE_IDS.tokenContractCopyConfirm}
          visible={copyConfirmVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onClose={closeCopyConfirm}>
          <View style={styles.copyConfirmOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeCopyConfirm}
              accessible={false}
            />
            <View style={styles.copyConfirmDialog} accessibilityViewIsModal>
              <Text style={styles.copyConfirmTitle}>
                {t('page.tokenDetail.copyCAWarning')}
              </Text>
              <Button
                title={t('global.confirm')}
                height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
                titleStyle={styles.copyConfirmButtonTitle}
                onPress={closeCopyConfirm}
              />
            </View>
          </View>
        </CopyConfirmModal>
      )}
    </View>
  );
};

/**
 * Header right slot shared by the token detail and token market detail routes.
 *
 * The slot keeps the same width even when the menu is hidden, so the title row
 * (and with it the back chevron and avatar) never shifts when the "..." action
 * appears. It is mounted from the navigator options, so the slot already exists
 * on the first frame of the push (QA 1343).
 */
const TokenDetailHeaderRight = ({
  token,
  isCustomTestnetToken = false,
  compact = false,
}: {
  token?: ITokenItem;
  isCustomTestnetToken?: boolean;
  compact?: boolean;
}) => {
  const { tokenRefresh, singleTokenRefresh } = useTriggerTagAssets();
  const isTestnet = useMemo(() => {
    if (!token?.chain) return false;
    return !!findChain({ serverId: token.chain })?.isTestnet;
  }, [token?.chain]);
  const isRemoved = useRemovedTokens(state =>
    token?.chain && token?.id
      ? !isCustomTestnetToken &&
        !isTestnet &&
        state.isTokenRemoved({ chainId: token.chain, tokenId: token.id })
      : false,
  );
  const refreshTags = useCallback(() => {
    singleTokenRefresh();
    tokenRefresh();
  }, [singleTokenRefresh, tokenRefresh]);
  const showMore = !!token && !isCustomTestnetToken && !isTestnet && !isRemoved;

  if (compact) {
    return showMore ? (
      <RightMore
        token={token as ITokenItem}
        refreshTags={refreshTags}
        compact
      />
    ) : null;
  }

  return (
    <View style={RIGHT_SLOT_STYLE}>
      {showMore ? (
        <RightMore token={token as ITokenItem} refreshTags={refreshTags} />
      ) : null}
    </View>
  );
};

/** 仅在 Token 余额详情页挂载的顶部右侧地址切换胶囊，避免 Token 行情页产生额外订阅 */
const TokenDetailHeaderAccountPill = ({
  initialAccount,
  routeVisitToken,
  disableSwitch = false,
}: {
  initialAccount?: KeyringAccountWithAlias | null;
  routeVisitToken?: unknown;
  disableSwitch?: boolean;
}) => {
  const { effectiveAccount } = useTokenDetailSceneAccount(
    initialAccount,
    routeVisitToken,
  );
  const { isVisible, toggleSceneVisible } =
    useAccountSceneVisible('TokenDetail');
  const { preFetchData } = usePreFetchBeforeEnterScene();

  const handlePress = useCallback(() => {
    const nextOpen = !isVisible;
    toggleSceneVisible('TokenDetail', nextOpen);
    if (nextOpen) {
      preFetchData();
    }
  }, [isVisible, preFetchData, toggleSceneVisible]);

  return (
    <AccountHeaderPill
      variant="compact"
      account={effectiveAccount}
      isOpen={!!isVisible}
      disabled={disableSwitch}
      onPress={handlePress}
      testID="token-detail-header-account"
    />
  );
};

function CopyConfirmModal({
  onClose,
  ...props
}: React.ComponentProps<typeof TrackedModal> & {
  onClose: () => void;
}) {
  useFocusEffect(useCallback(() => onClose, [onClose]));

  return <TrackedModal {...props} onRequestClose={onClose} />;
}

// Fixed insets for the custom header row; the content row begins at the page
// content's left edge, so the back glyph and the logo land at the same place on
// every device instead of inheriting the native title-slot origin (QA 1343).
const TOKEN_HEADER_HORIZONTAL_INSET = 14;
const TOKEN_HEADER_CONTENT_HEIGHT = 48;

/**
 * Fully custom header for the token detail and token market detail routes.
 *
 * The navigator owns it from the first descriptor. Leading/middle/trailing
 * areas are laid out by us with fixed widths, so changing the centre content
 * (loading, account switch, more-menu visibility) never moves the back button.
 */
export const TokenDetailHeader = ({
  token,
  account,
  routeParams,
  isCustomTestnetToken = false,
  showAccountSwitcher = false,
  onBack,
}: {
  token?: ITokenItem;
  account?: KeyringAccountWithAlias | null;
  routeParams?: unknown;
  isCustomTestnetToken?: boolean;
  showAccountSwitcher?: boolean;
  /** Defaults to going back in the app's root navigation. */
  onBack?: () => void;
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle: getHeaderStyles });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

  return (
    <View style={[styles.headerOuter, { paddingTop: headerTop }]}>
      <View
        testID="token-detail-header-row"
        style={[
          styles.headerRow,
          {
            paddingLeft: TOKEN_HEADER_HORIZONTAL_INSET + columnInset.left,
            paddingRight: TOKEN_HEADER_HORIZONTAL_INSET + columnInset.right,
          },
        ]}>
        <View style={styles.headerBackSlot}>
          <HeaderBackButton
            style={[styles.headerBackTouch]}
            // The box already fills the row height and the free space on the
            // left; keep the default 10pt slop from reaching into the logo.
            hitSlop={{ left: 0, right: 0, top: 0, bottom: 0 }}
            onPress={onBack}
            tintColor={colors2024['neutral-title-1']}
          />
        </View>
        <View style={styles.headerContent}>
          <TokenDetailHeaderArea
            embedded
            token={token as ITokenItem}
            tokenSize={33}
            chainSize={15}
            borderChain
            showCopyIcon
          />
        </View>
        {showAccountSwitcher ? (
          <View
            testID="token-detail-header-right-group"
            style={styles.headerRightGroup}>
            <TokenDetailHeaderRight
              token={token}
              isCustomTestnetToken={isCustomTestnetToken}
              compact
            />
            <TokenDetailHeaderAccountPill
              initialAccount={account}
              routeVisitToken={routeParams}
              disableSwitch={isCustomTestnetToken}
            />
          </View>
        ) : (
          <View style={styles.headerRightSlot}>
            <TokenDetailHeaderRight
              token={token}
              isCustomTestnetToken={isCustomTestnetToken}
            />
          </View>
        )}
      </View>
    </View>
  );
};

const getHeaderStyles = createGetStyles2024(() => ({
  headerOuter: {
    backgroundColor: 'transparent',
  },
  headerRow: {
    height: TOKEN_HEADER_CONTENT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TOKEN_HEADER_HORIZONTAL_INSET,
  },
  headerBackSlot: {
    width: 24,
    // The icon stays 24x24; the tap target fills the row height.
    height: TOKEN_HEADER_CONTENT_HEIGHT,
    alignItems: 'flex-start',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Fill the row height and everything to the left of the icon, stopping at the
  // icon's right edge because the logo follows immediately (QA 1328 rule).
  // `marginLeft: -TOKEN_HEADER_HORIZONTAL_INSET` keeps the row layout intact.
  headerBackTouch: {
    width: 24 + TOKEN_HEADER_HORIZONTAL_INSET,
    height: '100%',
    marginLeft: -TOKEN_HEADER_HORIZONTAL_INSET,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerContent: {
    flex: 1,
    minWidth: 0,
  },
  headerRightSlot: {
    // 44x48 tap target: the slot spills 20pt into the free space on its left and
    // `marginLeft: -20` keeps the row layout unchanged, so the `...` icon stays
    // on the content's right edge.
    width: 44,
    marginLeft: -20,
    height: TOKEN_HEADER_CONTENT_HEIGHT,
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerRightGroup: {
    height: TOKEN_HEADER_CONTENT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
    flexShrink: 0,
  },
}));

const getStyles = createGetStyles2024(({ isLight, colors2024 }) => ({
  copyConfirmOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  copyConfirmDialog: {
    width: 352,
    maxWidth: '100%',
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 24,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    backgroundColor: colors2024['neutral-bg-1'],
  },
  copyConfirmTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 22,
    textAlign: 'center',
    color: colors2024['neutral-title-1'],
  },
  copyConfirmButtonTitle: {
    fontSize: 20,
  },
  // The header title row fills the native title container. iOS lays the title
  // view out in the space left over by the bar items, so an explicitly sized
  // row (window minus the leading back-item slot) starts right after the back
  // button and lets the content flow from the left. The width itself is applied
  // at render time so foldable window changes are honoured.
  root: {},
  container: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  token: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    gap: 8,
  },
  lpTokenIconContainer: {
    marginLeft: 0,
    flexShrink: 0,
    justifyContent: 'flex-start',
  },
  tokenSymbol: {
    flexShrink: 1,
    minWidth: 0,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    // Android's default font padding pushes the glyphs below the avatar's
    // centre (QA: header title sits low); pin the line box instead.
    lineHeight: 24,
    includeFontPadding: false,
    // Keep the Rounded Heavy weight from the 1388 sweep while keeping the
    // pinned line box from the header centring fix.
    fontWeight: '800',
    flexWrap: 'nowrap',
  },
  chainLogo: {
    borderWidth: 1.5,
    overflow: 'hidden',
    borderColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
  },
  touchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    maxWidth: '100%',
    minWidth: 0,
  },
  middleContainer: {
    flexShrink: 1,
    flex: 1,
    minWidth: 0,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  copy: {
    width: 12,
    height: 12,
    flexShrink: 0,
  },
  contractAddress: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  showCopySymbol: {
    flexShrink: 1,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    fontWeight: '700',
    flexWrap: 'nowrap',
  },
}));
