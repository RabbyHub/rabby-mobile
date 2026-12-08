import ImgEmpty from '@/assets2024/images/gasAccount/empty.png';
import ImgEmptyDark from '@/assets2024/images/gasAccount/empty-dark.png';
import { AssetAvatar } from '@/components';
import { AccountInfoInTokenRow } from '@/components/Token/AccountWidgets';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Text } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import type {
  GasAccountAvailableToken,
  GasAccountAvailableTokenRow,
} from '@/screens/GasAccount/hooks/useDepositTokenAvailability';
import { useTokenEntity } from '@/store/tokens';
import { ellipsisAddress } from '@/utils/address';
import { formatTokenAmount, formatUsdValue } from '@/utils/number';
import { findAccountByPriority } from '@/utils/account';
import { getTokenSymbol } from '@/utils/token';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { Skeleton } from '@rneui/themed';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Keyboard, View, useWindowDimensions } from 'react-native';
import { devLog } from '@/utils/logger';

const SHEET_MAX_OFFSET = 200;
const SHEET_BASE_HEIGHT = 138;
const TOKEN_ROW_HEIGHT = 74;
const TOKEN_ROW_GAP = 10;
const LIST_BOTTOM_PADDING = 36;
const EMPTY_STATE_HEIGHT = 270;
const LOADING_ROW_COUNT = 6;

type GasAccountDepositTokenPickerStyles = ReturnType<
  (typeof getStyles)['getStyles']
>;

export const getDepositTokenPickerSnapHeight = ({
  windowHeight,
  tokenCount,
  isCheckingAvailability = false,
}: {
  windowHeight: number;
  tokenCount: number;
  isCheckingAvailability?: boolean;
}) => {
  const maxHeight = windowHeight - SHEET_MAX_OFFSET;
  const listCount = isCheckingAvailability
    ? LOADING_ROW_COUNT
    : Math.max(tokenCount, 0);

  if (!listCount) {
    return Math.min(maxHeight, SHEET_BASE_HEIGHT + EMPTY_STATE_HEIGHT);
  }

  const listHeight =
    listCount * TOKEN_ROW_HEIGHT +
    Math.max(listCount - 1, 0) * TOKEN_ROW_GAP +
    LIST_BOTTOM_PADDING;

  return Math.min(maxHeight, SHEET_BASE_HEIGHT + listHeight);
};

export const GasAccountDepositTokenPicker: React.FC<{
  visible?: boolean;
  onClose?(): void;
  onSelect?(token: GasAccountAvailableToken): void;
  accounts: Account[];
  availableTokenRows: GasAccountAvailableTokenRow[];
  isCheckingAvailability?: boolean;
}> = ({
  visible,
  onClose,
  onSelect,
  accounts,
  availableTokenRows,
  isCheckingAvailability = false,
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo, isLight } = useThemeTurbo({
    getStyle: getStyles,
  });
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { height } = useWindowDimensions();
  const showLoadingState = isCheckingAvailability && !availableTokenRows.length;

  const snapHeight = useMemo(
    () =>
      getDepositTokenPickerSnapHeight({
        windowHeight: height,
        tokenCount: availableTokenRows.length,
        isCheckingAvailability: showLoadingState,
      }),
    [availableTokenRows.length, height, showLoadingState],
  );

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
      return;
    }
    Keyboard.dismiss();
    modalRef.current?.present();
  }, [visible]);

  const handleSelect = useCallback(
    (token: GasAccountAvailableToken) => {
      // Dismiss the presented modal explicitly before the parent unmounts this
      // component. The parent flips `tokenPickerVisible` and unmounts the picker
      // in the same commit, so the `visible === false` effect below never runs;
      // unmounting a presented BottomSheetModal alone is not guaranteed to pop
      // it from the provider stack, which left a stuck sheet behind.
      // NOTE: gorhom's `dismiss(arg)` forwards the argument to
      // `forceClose(animationConfigs)`, so it must be an animation config object
      // (or omitted) — passing a boolean throws `'duration' in config`.
      modalRef.current?.dismiss({ duration: 250 });
      onSelect?.(token);
      onClose?.();
    },
    [onClose, onSelect],
  );

  const loadingList = useMemo(
    () =>
      Array.from({ length: LOADING_ROW_COUNT }).map((_, index) => (
        <View key={index} style={styles.tokenCard}>
          <View style={styles.tokenCardLeft}>
            <Skeleton circle width={46} height={46} />
            <View style={styles.skeletonInfo}>
              <Skeleton width={60} height={16} />
              <Skeleton width={110} height={14} />
            </View>
          </View>
          <View style={styles.skeletonRight}>
            <Skeleton width={88} height={16} />
            <Skeleton width={60} height={14} />
          </View>
        </View>
      )),
    [styles],
  );

  return (
    <AppBottomSheetModal
      ref={modalRef}
      snapPoints={[snapHeight]}
      onDismiss={onClose}
      enableDismissOnClose
      {...makeBottomSheetProps({
        linearGradientType: isLight ? 'bg0' : 'bg1',
        colors: colorsTurbo,
      })}>
      <View style={styles.container}>
        <Text style={styles.title}>
          {t('page.gasAccount.depositPopup.selectToken')}
        </Text>
        {showLoadingState ? (
          <View style={styles.loadingWrapper}>{loadingList}</View>
        ) : availableTokenRows.length ? (
          <>
            <View style={styles.header}>
              <Text style={styles.headerText}>
                {t('page.gasAccount.depositPopup.suggestedToken')}
              </Text>
              <Text style={styles.headerText}>
                {t('page.gasTopUp.Balance')}
              </Text>
            </View>
            <BottomSheetFlatList
              data={availableTokenRows}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.list}
              keyExtractor={item =>
                `${item.tokenId}-${item.gasAccountDepositType}`
              }
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <GasAccountDepositTokenPickerRow
                  row={item}
                  accounts={accounts}
                  styles={styles}
                  onSelect={handleSelect}
                />
              )}
            />
          </>
        ) : (
          <View style={styles.emptyWrapper}>
            <Image
              source={isLight ? ImgEmpty : ImgEmptyDark}
              style={styles.emptyImage}
              resizeMode="contain"
            />
            <Text style={styles.emptyText}>
              {t('page.gasAccount.depositPopup.noAvailableToken')}
            </Text>
          </View>
        )}
      </View>
    </AppBottomSheetModal>
  );
};

const GasAccountDepositTokenPickerRow = React.memo(
  ({
    row,
    accounts,
    styles,
    onSelect,
  }: {
    row: GasAccountAvailableTokenRow;
    accounts: Account[];
    styles: GasAccountDepositTokenPickerStyles;
    onSelect(token: GasAccountAvailableToken): void;
  }) => {
    const token = useTokenEntity(row.tokenId);
    const availableToken = useMemo(() => {
      if (!token) {
        return null;
      }
      return {
        ...token,
        gasAccountDepositType: row.gasAccountDepositType,
      };
    }, [row.gasAccountDepositType, token]);
    const ownerAccount = useMemo(() => {
      if (!availableToken?.owner_addr) {
        return null;
      }
      return findAccountByPriority(
        accounts.filter(account =>
          isSameAddress(account.address, availableToken.owner_addr),
        ),
      );
    }, [accounts, availableToken?.owner_addr]);

    if (!availableToken) {
      return null;
    }

    if (!ownerAccount) {
      devLog(
        `Owner account not found for token ${availableToken.symbol} (${availableToken.owner_addr}) on chain ${availableToken.chain}`,
      );
      return null;
    }

    return (
      <CustomTouchableOpacity
        style={styles.tokenCard}
        onPress={() => onSelect(availableToken)}>
        <View style={styles.tokenCardLeft}>
          <AssetAvatar
            size={46}
            logo={availableToken.logo_url}
            chain={availableToken.chain}
            chainSize={18}
          />
          <View style={styles.tokenInfo}>
            <View style={styles.tokenInfoHeading}>
              <Text style={styles.tokenSymbol}>
                {getTokenSymbol(availableToken)}
              </Text>
            </View>
            <View style={styles.tokenInfoSubTitle}>
              <AccountInfoInTokenRow ownerAccount={ownerAccount} />
            </View>
          </View>
        </View>

        <View style={styles.tokenCardRight}>
          <Text style={styles.balanceUsd}>
            {formatUsdValue(availableToken.usd_value || 0)}
          </Text>
          <Text style={styles.balanceAmount}>
            {formatTokenAmount(availableToken.amount || 0)}
          </Text>
        </View>
      </CustomTouchableOpacity>
    );
  },
);

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    flex: 1,
    paddingTop: 18,
    paddingBottom: 24,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    marginBottom: 22,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  headerText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 36,
    gap: 10,
  },
  tokenCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  tokenCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  tokenInfo: {
    marginLeft: 8,
    flex: 1,
    gap: 4,
  },
  tokenInfoHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tokenInfoSubTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tokenCardRight: {
    alignItems: 'flex-end',
    marginLeft: 12,
    gap: 4,
  },
  tokenSymbol: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  balanceUsd: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  addressText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  balanceAmount: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  emptyWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 88,
  },
  emptyImage: {
    width: 163,
    height: 126,
  },
  emptyText: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 24,
    textAlign: 'center',
  },
  loadingWrapper: {
    paddingHorizontal: 16,
    gap: 10,
  },
  skeletonInfo: {
    marginLeft: 8,
    gap: 8,
  },
  skeletonRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
}));
