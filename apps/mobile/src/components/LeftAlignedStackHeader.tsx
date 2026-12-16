import React from 'react';
import { Platform, View } from 'react-native';

import { default as RcIconHeaderBack } from '@/assets/icons/header/back-cc.svg';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { HeaderBackButton, navBack } from '@/components/NavigationHeaderBack';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { Text } from '@/components/Typography';
import { GlassSurface, hasGlass } from '@/components2024/GlassSurface';
import { ScreenLayouts } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { createGetStyles2024 } from '@/utils/styles';

const LEFT_ALIGNED_HEADER_HORIZONTAL_INSET = 16;

type LeftAlignedStackHeaderProps = {
  title?: string;
  /** 右侧操作区内容 */
  right?: React.ReactNode;
  /** 仅在 iOS 26+ 支持液态玻璃时启用返回按钮圆形毛玻璃效果；Android 与 iOS < 26 保持现状 */
  glassBackButton?: boolean;
  backButtonTestID?: string;
  testID?: string;
  rowTestID?: string;
};

/**
 * 路由级自定义左对齐 JS 顶栏底座：
 * 统一封装状态栏安全区、Duo/折叠屏内容列边距、返回按钮与 Android CJK 安全标题排版。
 */
export const LeftAlignedStackHeader = ({
  title,
  right,
  glassBackButton = false,
  backButtonTestID,
  testID,
  rowTestID,
}: LeftAlignedStackHeaderProps) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();
  const useGlassBack = Boolean(glassBackButton && hasGlass);

  return (
    <View
      testID={testID}
      style={[
        styles.outer,
        {
          paddingTop: headerTop,
        },
      ]}>
      <View
        testID={rowTestID}
        style={[
          styles.row,
          {
            height: ScreenLayouts.headerAreaHeight,
            paddingLeft:
              LEFT_ALIGNED_HEADER_HORIZONTAL_INSET + columnInset.left,
            paddingRight:
              LEFT_ALIGNED_HEADER_HORIZONTAL_INSET + columnInset.right,
          },
        ]}>
        <View style={[styles.left, useGlassBack && styles.leftWithGlassBack]}>
          {useGlassBack ? (
            <GlassSurface style={styles.backGlass}>
              <CustomTouchableOpacity
                accessibilityRole="button"
                onPress={navBack}
                style={styles.backButtonGlass}
                testID={backButtonTestID}>
                <RcIconHeaderBack
                  width={20}
                  height={20}
                  color={colors2024['neutral-title-1']}
                />
              </CustomTouchableOpacity>
            </GlassSurface>
          ) : (
            <HeaderBackButton
              testID={backButtonTestID}
              style={styles.backButton}
              tintColor={colors2024['neutral-title-1']}
            />
          )}
          {title ? (
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.title}>
              {title}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outer: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  leftWithGlassBack: {
    gap: 8,
  },
  backButton: {
    flexShrink: 0,
  },
  backGlass: {
    borderRadius: 22,
    flexShrink: 0,
  },
  backButtonGlass: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    // Android 显式行高会裁切较高的 CJK 回退字形
    lineHeight: Platform.OS === 'android' ? undefined : 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
}));
