import React from 'react';
import { Platform, View } from 'react-native';

import { HeaderBackButton } from '@/components/NavigationHeaderBack';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { Text } from '@/components/Typography';
import { ScreenLayouts } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { createGetStyles2024 } from '@/utils/styles';

export const LEFT_ALIGNED_HEADER_HORIZONTAL_INSET = 16;

export type LeftAlignedStackHeaderProps = {
  title?: string;
  /** 标题文字前置节点（例如 Token 图标） */
  titlePrefix?: React.ReactNode;
  /** 左侧紧随标题后的附属操作（例如隐私显隐按钮） */
  leftExtra?: React.ReactNode;
  /** 右侧操作区内容 */
  right?: React.ReactNode;
  /** 整行自定义内容（例如搜索态），复用顶栏安全区与折叠屏边距 */
  customContent?: React.ReactNode;
  backgroundColor?: string;
  rowHeight?: number;
  testID?: string;
  rowTestID?: string;
};

/**
 * 路由级自定义左对齐 JS 顶栏底座：
 * 统一封装状态栏安全区、Duo/折叠屏内容列边距、返回按钮与 Android CJK 安全标题排版。
 */
export const LeftAlignedStackHeader = ({
  title,
  titlePrefix,
  leftExtra,
  right,
  customContent,
  backgroundColor = 'transparent',
  rowHeight = ScreenLayouts.headerAreaHeight,
  testID,
  rowTestID,
}: LeftAlignedStackHeaderProps) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

  return (
    <View
      testID={testID}
      style={[
        styles.outer,
        {
          paddingTop: headerTop,
          backgroundColor,
        },
      ]}>
      <View
        testID={rowTestID}
        style={[
          styles.row,
          {
            height: rowHeight,
            paddingLeft:
              LEFT_ALIGNED_HEADER_HORIZONTAL_INSET + columnInset.left,
            paddingRight:
              LEFT_ALIGNED_HEADER_HORIZONTAL_INSET + columnInset.right,
          },
        ]}>
        {customContent ?? (
          <>
            <View style={styles.left}>
              <HeaderBackButton
                style={styles.backButton}
                tintColor={colors2024['neutral-title-1']}
              />
              {titlePrefix}
              {title ? (
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={styles.title}>
                  {title}
                </Text>
              ) : null}
              {leftExtra}
            </View>
            {right}
          </>
        )}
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
  backButton: {
    flexShrink: 0,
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
