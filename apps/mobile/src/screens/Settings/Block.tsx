import { RoundedFontStyles } from '@/core/utils/fonts';
/* eslint-disable react-native/no-inline-styles */
import React from 'react';

import { View } from 'react-native';
import { SvgProps } from 'react-native-svg';
import { isValidElementType } from 'react-is';
import { default as RcIconRight } from '@/assets/icons/settings/icon-arrow-right.svg';
import TouchableView from '@/components/Touchable/TouchableView';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { type E2ETestID, makeTestIDProps } from '@/utils/makeTestIDProps';
import { Text } from '@/components/Typography';

export function Block({
  label,
  style,
  children,
}: React.PropsWithChildren<{
  /**
   * Omit to render the card without a section header. An empty string still
   * reserves the header row, which is what spaces label-less cards apart.
   */
  label?: string;
  style?: React.ComponentProps<typeof View>['style'];
}>) {
  const { colorsTurbo, isLight } = useThemeTurbo();
  const hasHeader = label !== undefined;

  return (
    <View style={style}>
      {hasHeader ? (
        <Text
          style={{
            fontSize: 16,
            color: colorsTurbo['neutral-secondary'],
            ...RoundedFontStyles.regular,
            paddingLeft: 12,
          }}>
          {label}
        </Text>
      ) : null}
      <View
        style={{
          borderRadius: 24,
          borderCurve: 'continuous',
          marginTop: hasHeader ? 8 : 0,
          flexDirection: 'column',
          backgroundColor: isLight
            ? colorsTurbo['neutral-bg-1']
            : colorsTurbo['neutral-bg-2'],
        }}>
        {children}
      </View>
    </View>
  );
}

type GenerateNodeCtx = {
  colors: Record<string, string>;
  rightIconNode: React.ReactNode;
};

function BlockItem({
  label,
  labelSuffix,
  icon,
  rightTextNode,
  rightNode,
  children,
  onPress,
  onDisabledPress,
  visible = true,
  disabled = false,
  testID,
  accessibilityLabel,
}: React.PropsWithChildren<{
  label?: React.ReactNode;
  /** Rendered right after the label on the same line, e.g. an info icon. */
  labelSuffix?: React.ReactNode;
  icon?: React.ReactNode | React.FC<SvgProps>;
  rightTextNode?: React.ReactNode | ((ctx: GenerateNodeCtx) => React.ReactNode);
  rightNode?: React.ReactNode | ((ctx: GenerateNodeCtx) => React.ReactNode);
  onPress?: React.ComponentProps<typeof TouchableView>['onPress'];
  onDisabledPress?: React.ComponentProps<typeof TouchableView>['onPress'];
  visible?: boolean;
  disabled?: boolean;
  testID?: E2ETestID | null;
  accessibilityLabel?: E2ETestID | null;
}>) {
  const { colorsTurbo: colors, styles } = useThemeTurbo({
    getStyle: getBlockItemStyles,
  });

  const labelNode = (
    <Text
      numberOfLines={1}
      style={[
        {
          color: colors['neutral-body'],
          fontSize: 16,
          ...RoundedFontStyles.bold,
        },
        !!labelSuffix && styles.labelBeforeSuffix,
      ]}>
      {label}
    </Text>
  );

  children =
    children ||
    (labelSuffix ? (
      <View style={styles.labelRow}>
        {labelNode}
        {labelSuffix}
      </View>
    ) : (
      labelNode
    ));

  const MaybeIconEle = icon as React.FC<SvgProps>;

  const iconNode = isValidElementType(icon) ? (
    <View style={{ marginRight: 12 }}>
      <MaybeIconEle style={{ width: 20, height: 20 }} />
    </View>
  ) : (
    (icon as React.ReactNode)
  );

  const rightIconNode = (
    <RcIconRight style={{ width: 16, height: 16, marginLeft: 4 }} />
  );

  if (typeof rightNode === 'function') {
    rightNode = rightNode({ colors, rightIconNode });
  } else if (!rightNode) {
    let rightLabelNode: React.ReactNode = null;

    if (rightTextNode) {
      if (typeof rightTextNode === 'string') {
        rightLabelNode = (
          <Text style={styles.defaultRightText}>{rightTextNode}</Text>
        );
      } else {
        rightLabelNode =
          typeof rightTextNode === 'function'
            ? rightTextNode({ colors, rightIconNode })
            : rightTextNode;
      }
    }

    rightNode = (
      <>
        {rightLabelNode}
        {rightIconNode}
      </>
    );
  }

  if (!visible) {
    return null;
  }

  return (
    <TouchableView
      {...makeTestIDProps(testID ?? null, accessibilityLabel ?? null)}
      // disabled={disabled}
      style={[styles.container, { opacity: disabled ? 0.6 : 1 }]}
      disabled={disabled ? !onDisabledPress : !onPress}
      onPress={evt => (disabled ? onDisabledPress?.(evt) : onPress?.(evt))}>
      {/* left area */}
      <View style={styles.leftArea}>
        <View>{iconNode || null}</View>
        <View style={styles.leftTextArea}>{children}</View>
      </View>
      {/* right area */}
      <View style={styles.rightArea}>{rightNode || null}</View>
    </TouchableView>
  );
}

const getBlockItemStyles = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      height: 52,
      paddingVertical: 0,
      paddingHorizontal: 16,
      // ...makeDebugBorder('yellow'),
    },
    leftArea: {
      flexDirection: 'row',
      flexShrink: 1,
      alignItems: 'center',
      flex: 1,
      overflow: 'hidden',
      height: '100%',
    },
    leftTextArea: {
      flex: 1,
      // width: '100%',
      alignItems: 'flex-start',
      // ...makeDebugBorder(),
    },
    rightArea: {
      flexDirection: 'row',
      flexShrink: 0,
      alignItems: 'center',
      height: '100%',
      // ...makeDebugBorder(),
    },
    defaultRightText: {
      color: colorsTurbo['neutral-title-1'],
      fontWeight: '400',
      fontSize: 14,
    },
    // A long label truncates so the suffix stays on the row, clear of the
    // right node.
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      maxWidth: '100%',
      paddingRight: 8,
    },
    labelBeforeSuffix: {
      flexShrink: 1,
    },
  };
});

Block.Item = BlockItem;

export type SettingConfBlock = {
  label?: string;
  items: Pick<
    React.ComponentProps<typeof BlockItem>,
    | 'label'
    | 'labelSuffix'
    | 'icon'
    | 'onPress'
    | 'rightTextNode'
    | 'rightNode'
    | 'disabled'
    | 'onDisabledPress'
    | 'visible'
    | 'testID'
    | 'accessibilityLabel'
  >[];
};
