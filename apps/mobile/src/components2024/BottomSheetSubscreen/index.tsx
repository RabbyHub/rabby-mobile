import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Typography';
import { RcIconNavLeft } from '@/components/AccountSelectModalTx/icons';
import { FontWeightEnum } from '@/core/utils/fonts';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { touchedFeedback } from '@/utils/touch';

/**
 * Simple in-sheet screen stack. Mirrors the send-to business modal
 * (AccountSelectModalTx/SelectAccountSheetModal) screen state pattern without
 * pushing a navigation screen.
 */
export function useBottomSheetSubscreen<TName extends string>(
  initialScreen: TName,
) {
  const [stack, setStack] = useState<TName[]>([initialScreen]);
  const currentScreen = stack[stack.length - 1];
  const canGoBack = stack.length > 1;

  const push = useCallback((screen: TName) => {
    setStack(prev => [...prev, screen]);
  }, []);

  const pop = useCallback(() => {
    setStack(prev => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const reset = useCallback(
    (screen?: TName) => {
      setStack([screen ?? initialScreen]);
    },
    [initialScreen],
  );

  return { currentScreen, canGoBack, push, pop, reset };
}

export function BottomSheetSubscreenHeader({
  title,
  canGoBack,
  onBack,
  rightNode,
  backTestID,
  titleTestID,
}: {
  title: string;
  canGoBack: boolean;
  onBack?: () => void;
  rightNode?: React.ReactNode;
  backTestID?: string;
  titleTestID?: string;
}) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View style={styles.modalHeader}>
      <View style={[styles.headerIconPlaceholder, styles.navBack]}>
        {canGoBack ? (
          <Pressable
            testID={backTestID}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={10}
            onPress={() => {
              touchedFeedback();
              onBack?.();
            }}>
            <RcIconNavLeft width={24} height={24} />
          </Pressable>
        ) : null}
      </View>
      <Text
        testID={titleTestID}
        style={styles.title}
        numberOfLines={1}
        accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.headerIconPlaceholder, styles.rightIcon]}>
        {rightNode}
      </View>
    </View>
  );
}

const getStyle = createGetStyles2024(ctx => ({
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    flexShrink: 0,
    paddingHorizontal: 20,
  },
  headerIconPlaceholder: {
    width: 48,
    height: 24,
  },
  navBack: {
    alignItems: 'flex-start',
  },
  rightIcon: {
    alignItems: 'flex-end',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: FontWeightEnum.heavy,
    lineHeight: 24,
    color: ctx.colors2024['neutral-title-1'],
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
    minHeight: 24,
    flexShrink: 1,
  },
}));
