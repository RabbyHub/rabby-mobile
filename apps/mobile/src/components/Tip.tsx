import React, { useCallback, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  findNodeHandle,
  View,
  PressableProps,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { Pressable } from 'react-native';
import Tooltip, { TooltipProps } from 'react-native-walkthrough-tooltip';
import { colord } from 'colord';
import { useTheme2024 } from '@/hooks/theme';
import { useSwitch } from '@/hooks/useSwitch';

import { RNGHPressable, RNGHPressableProps } from './customized/reexports';
import { Text } from '@/components/Typography';
import { TrackedModal } from './Modal/TrackedModal';
import type { ModalGateId } from '@/utils/modalGate';
import RNHelpers from '@/core/native/RNHelpers';
import type { AppColorsVariants } from '@/utils/styles';

const measureAnchor: NonNullable<TooltipProps['measureAnchor']> = (
  anchor,
  viewport,
) => {
  const anchorTag = findNodeHandle(anchor);
  const viewportTag = findNodeHandle(viewport);
  if (anchorTag === null || viewportTag === null) {
    return Promise.reject(new Error('Tooltip views are not mounted'));
  }
  return RNHelpers.measureViewRelativeTo(anchorTag, viewportTag);
};

type PressableComponent = 'RNPressable' | 'RNGHPressable';
type PressableComProps<T extends PressableComponent> = T extends 'RNPressable'
  ? PressableProps
  : RNGHPressableProps;
type TipProps<T extends PressableComponent> = Omit<TooltipProps, 'content'> & {
  as?: T;
  content: string | TooltipProps['content'];
  contentTextStyle?: StyleProp<TextStyle>;
  hideArrow?: boolean;
  isLight?: boolean;
  pressableProps?: Omit<PressableComProps<T>, 'onPress'> & {
    onPress?: (ctx: {
      event: Parameters<PressableComProps<T>['onPress'] & object>[0];
      turnOn: () => void;
      turnOff: () => void;
    }) => void;
  };
  noPressable?: boolean;
  modalGateId?: ModalGateId;
  modalGateBlocking?: boolean;
  onModalDismiss?: () => void;
};

const destroyListeners = new Set<() => void>();

/**
 * Many call sites pass `cond ? text : undefined` and wrap a button. With no
 * content there is nothing to show, so the Tip must neither open (an empty
 * tooltip is an invisible full-screen Modal) nor take taps from its children.
 */
export function hasTipContent(
  content: TipProps<PressableComponent>['content'],
) {
  if (typeof content === 'string') {
    return content.trim().length > 0;
  }
  return content !== null && content !== undefined;
}

const TipModalGateContext = React.createContext<{
  modalGateId: ModalGateId;
  modalGateBlocking: boolean;
  onModalDismiss?: () => void;
} | null>(null);

const TipModalWithGate = ({
  children,
  ...modalProps
}: React.PropsWithChildren<Record<string, unknown>>) => {
  const modalGate = React.useContext(TipModalGateContext);

  if (!modalGate) {
    return null;
  }

  return (
    <TrackedModal
      {...modalProps}
      modalId={modalGate.modalGateId}
      blocking={modalGate.modalGateBlocking}
      onDismiss={modalGate.onModalDismiss}>
      {children}
    </TrackedModal>
  );
};

function destroyTips() {
  destroyListeners.forEach(listener => {
    listener();
  });
}

const TipBase = <T extends PressableComponent = 'RNPressable'>({
  as: propAs = 'RNPressable' as T,
  content,
  contentTextStyle,
  tooltipStyle,
  pressableProps,
  contentStyle,
  hideArrow,
  arrowSize,
  isLight,
  children,
  noPressable = false,
  modalGateId,
  modalGateBlocking = true,
  onModalDismiss,
  modalComponent,
  ...rest
}: TipProps<T>) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyle(colors), [colors]);

  const { on, turnOn, turnOff } = useSwitch();
  const hasContent = hasTipContent(content);

  useEffect(() => {
    if (!hasContent) {
      turnOff();
    }
  }, [hasContent, turnOff]);

  useEffect(() => {
    destroyListeners.add(turnOff);

    return () => {
      destroyListeners.delete(turnOff);
    };
  }, [turnOff]);

  const PressableComponent =
    propAs === 'RNPressable' ? Pressable : RNGHPressable;

  const _content = useMemo(() => {
    return typeof content === 'string' ? (
      <View style={styles.content}>
        <Text
          style={StyleSheet.flatten([
            styles.contentText,
            contentTextStyle,
            isLight && {
              color: colors['neutral-black'],
            },
          ])}>
          {content}
        </Text>
      </View>
    ) : (
      content
    );
  }, [
    colors,
    content,
    contentTextStyle,
    isLight,
    styles.content,
    styles.contentText,
  ]);

  const controlled = useMemo(
    () => typeof rest.isVisible !== 'undefined',
    [rest.isVisible],
  );

  const _arrowSize = useMemo(
    () => (hideArrow ? { width: 0, height: 0 } : arrowSize),
    [arrowSize, hideArrow],
  );

  const modalGateContextValue = useMemo(
    () =>
      modalGateId
        ? {
            modalGateId,
            modalGateBlocking,
            onModalDismiss,
          }
        : null,
    [modalGateBlocking, modalGateId, onModalDismiss],
  );

  const onPress = pressableProps?.onPress;
  const handleOnPress = useCallback<PressableComProps<T>['onPress'] & object>(
    evt => {
      if (typeof onPress === 'function') {
        onPress?.({ event: evt, turnOn, turnOff });
        return;
      }

      // Nothing to show: do not mount an invisible full-screen tooltip. The
      // press itself already happened above, so a button that carries an empty
      // tip keeps working.
      if (!hasContent) {
        return;
      }

      turnOn();
    },
    [hasContent, onPress, turnOff, turnOn],
  );

  const tooltipNode = (
    <Tooltip
      placement="top"
      backgroundColor={'transparent'}
      measureAnchor={measureAnchor}
      topAdjustment={0}
      onClose={turnOff}
      content={_content}
      showChildInTooltip={false}
      arrowSize={_arrowSize}
      modalComponent={modalGateId ? TipModalWithGate : modalComponent}
      {...rest}
      isVisible={hasContent && (rest.isVisible ?? on)}
      contentStyle={StyleSheet.flatten([
        styles.tooltipContent,
        contentStyle,
        isLight && {
          backgroundColor: colors['neutral-bg-1'],
        },
      ])}
      tooltipStyle={StyleSheet.flatten([styles.tooltip, tooltipStyle])}>
      {controlled || noPressable ? (
        children
      ) : (
        <PressableComponent
          hitSlop={10}
          {...pressableProps}
          // Keep the caller's disabled state only: clearing it for empty
          // content used to drop the button's own onPress.
          disabled={!!pressableProps?.disabled}
          // @ts-expect-error
          style={StyleSheet.flatten([pressableProps?.style])}
          // @ts-expect-error
          onPress={handleOnPress}>
          {children}
        </PressableComponent>
      )}
    </Tooltip>
  );

  if (modalGateContextValue) {
    return (
      <TipModalGateContext.Provider value={modalGateContextValue}>
        {tooltipNode}
      </TipModalGateContext.Provider>
    );
  }

  return tooltipNode;
};

export const Tip = Object.assign(TipBase, {
  destroy: destroyTips,
});

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    tooltip: {
      shadowColor: colord('transparent').alpha(0.16).toRgbString(),
      shadowOffset: {
        width: 0,
        height: 8,
      },
      shadowOpacity: 1,
      shadowRadius: 8,
    },
    tooltipContent: {
      backgroundColor: colors['neutral-black'],
      elevation: 10,
      borderRadius: 8,
      borderCurve: 'continuous',
      padding: 0,
    },
    content: {
      backgroundColor: 'transparent',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 8,
    },
    contentText: {
      fontSize: 12,
      color: colors['neutral-title-2'],
    },
  });
