import React, { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import BottomArrowCC from '@/assets2024/icons/home/bottomArrow.svg';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';

export const ScamTokenHeader = memo(
  ({
    total,
    style,
    onPress,
    logoUrls,
  }: {
    total: number;
    style?: ViewStyle;
    onPress?(): void;
    logoUrls?: string[];
  }) => {
    const { styles, colorsTurbo } = useThemeTurbo({
      getStyle: getStyles,
    });
    const { t } = useTranslation();

    const onPressToken = useCallback(() => {
      return onPress?.();
    }, [onPress]);

    const logoSize = useMemo(() => ({ width: 28, height: 28 }), []);

    return (
      <TouchableOpacity
        style={StyleSheet.flatten([styles.tokenRowWrap, style])}
        onPress={onPressToken}>
        <View style={styles.left}>
          <View style={styles.logo}>
            {Array.from({ length: Math.min(3, total) }).map((_, index) => (
              <AssetAvatar
                key={index}
                logo={logoUrls?.[index] || ''}
                size={28}
                style={{ ...logoSize, marginLeft: index === 0 ? 0 : -19.5 }}
              />
            ))}
          </View>
          <Text style={styles.title}>
            {t('page.multiAddressAssets.lowValueTokenHeader')}
          </Text>
        </View>

        <View style={styles.right}>
          <Text style={styles.total}>{total}</Text>
          <BottomArrowCC color={colorsTurbo['neutral-secondary']} />
        </View>
      </TouchableOpacity>
    );
  },
);

const getStyles = createGetStylesTurbo(ctx => ({
  tokenRowWrap: {
    // height: ASSETS_ITEM_HEIGHT_NEW,
    width: '100%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ctx.isLight
      ? ctx.colorsTurbo['neutral-bg-1']
      : ctx.colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingLeft: 12,
    paddingRight: 16,
  },
  logo: {
    flexDirection: 'row',
  },
  title: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: ctx.colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  total: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: ctx.colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
}));
