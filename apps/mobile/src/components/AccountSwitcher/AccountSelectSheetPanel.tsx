import React, { useCallback, useMemo } from 'react';
import {
  FlatList,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';

import RcIconRightCC from '@/assets2024/icons/common/right-cc.svg';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useTheme2024 } from '@/hooks/theme';
import { isSameAccount } from '@/utils/isSameAccount';
import { formatUsdValue } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';

import RcIconCorrectCC from './icons/correct-cc.svg';
import {
  buildApprovalSelectableAccounts,
  getAccountIdentityKey,
  resolveAccountDisplayName,
  resolveAccountSelectTitleKey,
  type AccountSelectPreset,
  type ApprovalSelectableAccount,
  type SelectableAccountBase,
} from './accountSelectHelpers';
import { StackedWalletAvatars } from './StackedWalletAvatars';

export type AccountSelectPanelMode = 'default' | 'approvals';
export type AccountSelectInteraction = 'switch' | 'entry';

export type AccountSelectSheetPanelProps<
  TAccount extends SelectableAccountBase = SelectableAccountBase,
> = {
  mode?: AccountSelectPanelMode;
  interaction?: AccountSelectInteraction;
  /** 置于 `@gorhom/bottom-sheet` 内时传 `true`（切至 BottomSheetFlatList 且不塌陷） */
  inBottomSheet?: boolean;
  titlePreset?: AccountSelectPreset;
  title?: string;
  hideTitle?: boolean;
  accounts: readonly TAccount[];
  selectedAccount?: SelectableAccountBase | null;
  isAllSelected?: boolean;
  allowAllAccounts?: boolean;
  allLabel?: string;
  address2ApprovalCount?: Record<string, number | undefined>;
  address2ApprovalAlertCount?: Record<string, number | undefined>;
  ListEmptyComponent?: React.ComponentType<any> | React.ReactElement | null;
  emptyText?: string;
  onSelectAll?: () => void;
  onSelectAccount: (account: TAccount) => void;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
};

const ROW_HEIGHT = 72;
const ROW_SEPARATOR_HEIGHT = 12;

const getItemLayout = (_data: unknown, index: number) => ({
  length: ROW_HEIGHT,
  offset: (ROW_HEIGHT + ROW_SEPARATOR_HEIGHT) * index,
  index,
});

type AccountSelectRowProps = {
  item: ApprovalSelectableAccount<SelectableAccountBase>;
  itemKey: string;
  mode: AccountSelectPanelMode;
  interaction: AccountSelectInteraction;
  isSelected: boolean;
  onSelectAccount: (account: SelectableAccountBase) => void;
  styles: ReturnType<typeof getStyle.getStyles>;
  rightIconColor: string;
  checkIconColor: string;
  approvalCountLabel?: string;
};

const areAccountSelectRowPropsEqual = (
  prev: AccountSelectRowProps,
  next: AccountSelectRowProps,
) =>
  prev.itemKey === next.itemKey &&
  prev.mode === next.mode &&
  prev.interaction === next.interaction &&
  prev.isSelected === next.isSelected &&
  prev.onSelectAccount === next.onSelectAccount &&
  prev.styles === next.styles &&
  prev.rightIconColor === next.rightIconColor &&
  prev.checkIconColor === next.checkIconColor &&
  prev.approvalCountLabel === next.approvalCountLabel &&
  prev.item.address === next.item.address &&
  prev.item.type === next.item.type &&
  prev.item.brandName === next.item.brandName &&
  prev.item.aliasName === next.item.aliasName &&
  prev.item.balance === next.item.balance &&
  prev.item.alertCount === next.item.alertCount &&
  prev.item.approvalCount === next.item.approvalCount;

const AccountSelectRow = React.memo(function AccountSelectRow({
  item,
  itemKey,
  mode,
  interaction,
  isSelected,
  onSelectAccount,
  styles,
  rightIconColor,
  checkIconColor,
  approvalCountLabel,
}: AccountSelectRowProps) {
  const alertCount =
    mode === 'approvals' &&
    typeof item.alertCount === 'number' &&
    Number.isFinite(item.alertCount) &&
    item.alertCount > 0
      ? item.alertCount
      : 0;
  const rightAddon =
    interaction === 'entry' && mode === 'approvals' ? (
      <RcIconRightCC width={16} height={16} color={rightIconColor} />
    ) : interaction === 'switch' && isSelected ? (
      <RcIconCorrectCC color={checkIconColor} width={18} height={18} />
    ) : null;

  const handlePress = useCallback(() => {
    onSelectAccount(item);
  }, [item, onSelectAccount]);

  return (
    <TouchableOpacity
      testID={`account-select-item-${itemKey}`}
      activeOpacity={0.75}
      style={[
        styles.rowCard,
        interaction === 'switch' && isSelected && styles.rowCardSelected,
      ]}
      onPress={handlePress}>
      <WalletIcon
        type={item.brandName || item.type}
        address={item.address}
        width={40}
        height={40}
        borderRadius={12}
      />
      <View style={styles.rowCenter}>
        <Text style={styles.aliasText} numberOfLines={1}>
          {resolveAccountDisplayName(item)}
        </Text>
        {mode === 'approvals' ? (
          approvalCountLabel !== undefined ? (
            <Text style={styles.subtitleBold} numberOfLines={1}>
              {approvalCountLabel}
            </Text>
          ) : (
            <View
              testID={`account-select-approval-loading-${itemKey}`}
              style={styles.approvalLoadingWrap}>
              <View style={styles.approvalLoadingSkeleton} />
            </View>
          )
        ) : (
          <Text style={styles.subtitleBold} numberOfLines={1}>
            {formatUsdValue(
              Number.isFinite(item.balance) ? (item.balance as number) : 0,
            )}
          </Text>
        )}
      </View>
      {alertCount > 0 || rightAddon ? (
        <View style={styles.rightArea}>
          {alertCount > 0 ? (
            <View
              testID={`account-select-alert-badge-${itemKey}`}
              style={[
                styles.alertBadge,
                alertCount > 9 && styles.alertBadgeWide,
              ]}>
              <Text style={styles.alertBadgeText}>
                {alertCount > 99 ? '99+' : alertCount}
              </Text>
            </View>
          ) : null}
          {rightAddon}
        </View>
      ) : null}
    </TouchableOpacity>
  );
},
areAccountSelectRowPropsEqual);

/** 通用账户选择列表面板（支持全屏 FlatList 与 bottom-sheet BottomSheetFlatList） */
export function AccountSelectSheetPanel<
  TAccount extends SelectableAccountBase = SelectableAccountBase,
>({
  mode = 'default',
  interaction = 'switch',
  inBottomSheet = false,
  titlePreset,
  title,
  hideTitle = false,
  accounts,
  selectedAccount,
  isAllSelected = false,
  allowAllAccounts = false,
  allLabel,
  address2ApprovalCount,
  address2ApprovalAlertCount,
  ListEmptyComponent,
  emptyText,
  onSelectAll,
  onSelectAccount,
  style,
  contentContainerStyle,
}: AccountSelectSheetPanelProps<TAccount>) {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  const cardSurfaceColor =
    colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'];
  const resolvedTitle =
    title ||
    t(
      resolveAccountSelectTitleKey(
        titlePreset ?? (mode === 'approvals' ? 'approvals' : 'default'),
      ),
    );
  const showAllOption =
    mode === 'default' &&
    allowAllAccounts &&
    Boolean(onSelectAll) &&
    accounts.length > 1;
  const isAllRowSelected = interaction === 'switch' && isAllSelected;

  const listData = useMemo(
    () =>
      mode === 'approvals'
        ? buildApprovalSelectableAccounts({
            accounts,
            address2Count: address2ApprovalCount,
            address2AlertCount: address2ApprovalAlertCount,
          })
        : (accounts as readonly ApprovalSelectableAccount<TAccount>[]),
    [accounts, address2ApprovalAlertCount, address2ApprovalCount, mode],
  );

  const allHeaderNode = useMemo<React.ReactElement | null>(
    () =>
      showAllOption ? (
        <TouchableOpacity
          testID="account-select-all-row"
          activeOpacity={0.75}
          style={[styles.rowCard, isAllRowSelected && styles.rowCardSelected]}
          onPress={onSelectAll}>
          <StackedWalletAvatars
            accounts={accounts}
            size={30}
            maxCount={3}
            borderColor={cardSurfaceColor}
          />
          <View style={styles.rowCenter}>
            <Text style={styles.allWalletsLabel} numberOfLines={1}>
              {allLabel || t('component.AccountSelector.allWallets')}
            </Text>
          </View>
          {isAllRowSelected ? (
            <RcIconCorrectCC
              color={colors2024['green-default']}
              width={18}
              height={18}
            />
          ) : null}
        </TouchableOpacity>
      ) : null,
    [
      accounts,
      allLabel,
      cardSurfaceColor,
      colors2024,
      isAllRowSelected,
      onSelectAll,
      showAllOption,
      styles,
      t,
    ],
  );

  const defaultEmptyNode = useMemo<React.ReactElement | null>(
    () =>
      showAllOption ? null : (
        <View testID="account-select-empty" style={styles.emptyContainer}>
          <Text style={styles.emptyText}>
            {emptyText || t('component.AccountSelectPopup.noAvailableAddress')}
          </Text>
        </View>
      ),
    [emptyText, showAllOption, styles, t],
  );

  const renderItem = useCallback(
    ({ item }: { item: ApprovalSelectableAccount<TAccount> }) => {
      const isSelected =
        !isAllSelected &&
        !!selectedAccount &&
        isSameAccount(item, selectedAccount);
      const itemKey = getAccountIdentityKey(item);
      const approvalCountLabel =
        mode === 'approvals' && typeof item.approvalCount === 'number'
          ? t('component.AccountSelector.approvalCount', {
              count: item.approvalCount,
            })
          : undefined;

      return (
        <AccountSelectRow
          item={item}
          itemKey={itemKey}
          mode={mode}
          interaction={interaction}
          isSelected={isSelected}
          onSelectAccount={
            onSelectAccount as (account: SelectableAccountBase) => void
          }
          styles={styles}
          rightIconColor={colors2024['neutral-foot']}
          checkIconColor={colors2024['green-default']}
          approvalCountLabel={approvalCountLabel}
        />
      );
    },
    [
      colors2024,
      interaction,
      isAllSelected,
      mode,
      onSelectAccount,
      selectedAccount,
      styles,
      t,
    ],
  );

  const renderSeparator = useCallback(
    () => <View style={styles.rowSeparator} />,
    [styles.rowSeparator],
  );

  const mergedContentContainerStyle = useMemo(
    () =>
      contentContainerStyle
        ? [styles.listContent, contentContainerStyle]
        : styles.listContent,
    [contentContainerStyle, styles.listContent],
  );

  const listProps = {
    data: listData as ApprovalSelectableAccount<TAccount>[],
    keyExtractor: getAccountIdentityKey,
    getItemLayout,
    renderItem,
    ListHeaderComponent: allHeaderNode,
    ListEmptyComponent:
      ListEmptyComponent !== undefined ? ListEmptyComponent : defaultEmptyNode,
    ItemSeparatorComponent: renderSeparator,
    ListHeaderComponentStyle: showAllOption ? styles.headerSpacing : null,
    contentContainerStyle: mergedContentContainerStyle,
    showsVerticalScrollIndicator: false,
  };

  return (
    <View
      style={[
        inBottomSheet ? styles.containerInBottomSheet : styles.container,
        style,
      ]}>
      {!hideTitle && !!resolvedTitle ? (
        <Text style={styles.title} numberOfLines={1}>
          {resolvedTitle}
        </Text>
      ) : null}
      {inBottomSheet ? (
        <BottomSheetFlatList {...listProps} />
      ) : (
        <FlatList {...listProps} />
      )}
    </View>
  );
}

const FONT = 'SF Pro Rounded';
const rowTextBase = {
  flexShrink: 1,
  minWidth: 0,
  fontFamily: FONT,
  fontSize: 16,
  lineHeight: 20,
} as const;

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  rowSeparator: { height: ROW_SEPARATOR_HEIGHT },
  container: { flex: 1, width: '100%' },
  containerInBottomSheet: { width: '100%', maxHeight: '100%', flexShrink: 1 },
  title: {
    fontFamily: FONT,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  headerSpacing: { marginBottom: 12 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: ROW_HEIGHT,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
  },
  rowCardSelected: {
    backgroundColor: colors2024['brand-light-1'],
    borderColor: colors2024['brand-light-2'],
  },
  rowCenter: { flex: 1, minWidth: 0, gap: 4 },
  aliasText: {
    ...rowTextBase,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  allWalletsLabel: {
    ...rowTextBase,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  subtitleBold: {
    ...rowTextBase,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  approvalLoadingWrap: { minHeight: 20, justifyContent: 'center' },
  approvalLoadingSkeleton: {
    width: 96,
    height: 14,
    borderRadius: 7,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-4'],
  },
  rightArea: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['red-default'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBadgeWide: { paddingHorizontal: 6 },
  alertBadgeText: {
    color: '#FFFFFF',
    fontFamily: FONT,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: false,
  },
  emptyContainer: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FONT,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colors2024['neutral-secondary'],
    textAlign: 'center',
  },
}));
