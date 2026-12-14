import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { ReactNode } from 'react';
import { StyleSheet, View, PressableProps } from 'react-native';
import { Text } from '@/components/Typography';

interface ProgressBarProps extends PressableProps {
  amount: number;
  currentCount: number;
}

export const ProgressBar = (props: ProgressBarProps) => {
  const { amount, currentCount } = props;

  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <View style={StyleSheet.flatten([styles.container])}>
      {new Array(amount).fill(null).map((_, index) => {
        const key = `block-${index}`;
        return (
          <View
            key={key}
            style={[
              styles.block,
              index + 1 === currentCount
                ? styles.currentBlock
                : index + 1 < currentCount
                ? styles.hasDoneBlock
                : styles.todoBlock,
            ]}
          />
        );
      })}
      <Text style={[styles.text]}>{`${currentCount}/${amount}`}</Text>
    </View>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    width: '100%',
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 26,
  },
  textContainer: {
    marginLeft: 12,
  },
  text: {
    color: ctx.colorsTurbo['brand-default'],
    fontWeight: '700',
    fontSize: 12,
    fontFamily: 'SF Pro Rounded',
    marginLeft: 12,
  },
  block: {
    display: 'flex',
    borderRadius: 105,
    borderCurve: 'continuous',
    flex: 1,
    height: 8,
    marginRight: 8,
  },
  currentBlock: {
    backgroundColor: ctx.colorsTurbo['brand-light-4'],
  },
  hasDoneBlock: {
    backgroundColor: ctx.colorsTurbo['brand-default'],
  },
  todoBlock: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-4'],
  },
}));
