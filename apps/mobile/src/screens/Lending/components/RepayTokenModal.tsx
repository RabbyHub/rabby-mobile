import React, { useCallback } from 'react';

import { useTranslation } from 'react-i18next';
import { Keyboard, TouchableOpacity, View } from 'react-native';

import AutoLockView from '@/components/AutoLockView';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useGetBinaryMode, useThemeTurbo } from '@/hooks/theme';
import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';

import TokenIcon from './TokenIcon';
import { formatAmountValueKMB } from '@/screens/TokenDetail/util';
import { Text } from '@/components/Typography';

export interface IAvailableRepayToken {
  address: string;
  symbol: string;
  aToken: boolean;
  balance: string;
  decimals: number;
}

export interface RepayTokenSelectModalProps {
  availableRepayTokens: IAvailableRepayToken[];
  onChange: (v: IAvailableRepayToken) => void;
}
const FOOTER_COMPONENT_HEIGHT = 32;

const AssetItem = ({
  token,
  onPress,
}: {
  token: IAvailableRepayToken;
  onPress: () => void;
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <TouchableOpacity style={styles.item} onPress={onPress}>
      <View style={styles.left}>
        <TokenIcon size={46} chainSize={0} tokenSymbol={token.symbol} />
        <View style={styles.symbolContainer}>
          <Text style={styles.symbol} numberOfLines={1} ellipsizeMode="tail">
            {token.symbol}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <Text style={styles.yourBalance}>
          {formatAmountValueKMB(token.balance || '0')}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export default function RepayTokenSelectModal({
  availableRepayTokens,
  onChange,
}: RepayTokenSelectModalProps) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const isDark = useGetBinaryMode() === 'dark';

  const ListHeaderComponent = useCallback(() => {
    return (
      <View style={styles.headerContainer}>
        <Text style={[styles.headerText, styles.assetsHeaderText]}>
          {t('page.Lending.repayWithAToken.header.assets')}
        </Text>
        <Text style={[styles.headerText, styles.borrowHeaderText]}>
          {t('page.Lending.repayWithAToken.header.balance')}
        </Text>
      </View>
    );
  }, [styles, t]);

  return (
    <AutoLockView
      style={{
        ...styles.container,
        backgroundColor: isDark
          ? colorsTurbo['neutral-bg-1']
          : colorsTurbo['neutral-bg-0'],
      }}>
      <BottomSheetHandlableView>
        <View style={{ ...styles.titleView, ...styles.titleViewWithText }}>
          <View style={styles.titleTextWrapper}>
            <Text style={styles.titleText}>
              {t('page.Lending.repayWithAToken.title')}
            </Text>
          </View>
        </View>
      </BottomSheetHandlableView>

      <View style={[styles.chainListWrapper]}>
        <BottomSheetFlatList<IAvailableRepayToken>
          data={availableRepayTokens}
          onScrollBeginDrag={() => {
            Keyboard.dismiss();
          }}
          style={styles.flatList}
          ListFooterComponent={
            <View style={{ height: FOOTER_COMPONENT_HEIGHT }} />
          }
          ListHeaderComponent={ListHeaderComponent}
          keyExtractor={item => item.address}
          renderItem={({ item, index }) => {
            const isSectionFirst = index === 0;
            const isSectionLast =
              index === (availableRepayTokens?.length || 0) - 1;
            return (
              <View
                style={[
                  isSectionFirst && styles.sectionFirst,
                  isSectionLast && styles.sectionLast,
                ]}>
                <AssetItem token={item} onPress={() => onChange(item)} />
              </View>
            );
          }}
        />
      </View>
    </AutoLockView>
  );
}

const RADIUS_VALUE = 24;

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    height: '100%',
    paddingHorizontal: 16,
  },
  titleText: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 20,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    lineHeight: 24,
  },
  titleTextWrapper: {
    flex: 1,
  },

  chainListWrapper: {
    flexShrink: 1,
    height: '100%',
  },

  titleView: {
    display: 'flex',
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },

  titleViewWithText: {
    marginBottom: 34,
  },
  flatList: {
    paddingHorizontal: 0,
  },
  sectionFirst: {
    borderTopLeftRadius: RADIUS_VALUE,
    borderTopRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
  sectionLast: {
    borderBottomLeftRadius: RADIUS_VALUE,
    borderBottomRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  headerText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  assetsHeaderText: {
    flex: 1,
  },
  borrowHeaderText: {
    flex: 0,
    marginLeft: 10,
    width: 80,
    textAlign: 'right',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
    justifyContent: 'space-between',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    marginTop: 8,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  right: {
    flex: 0,
    marginLeft: 10,
    width: 80,
  },
  symbolContainer: {
    gap: 2,
  },
  symbol: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    maxWidth: 80,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  yourBalance: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'right',
  },
}));
