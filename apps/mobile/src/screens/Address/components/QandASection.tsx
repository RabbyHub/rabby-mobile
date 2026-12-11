import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    questionText: {
      color: colors['neutral-title-1'],
      fontSize: 15,
      fontWeight: '500',
      lineHeight: 18,
    },
    answerText: {
      color: colors['neutral-body'],
      fontSize: 13,
      lineHeight: 16,
    },
    wrapper: {
      gap: 6,
    },
  });

interface Props {
  question: string;
  answer: string;
  style?: StyleProp<ViewStyle>;
}

export const QandASection: React.FC<Props> = ({ question, answer, style }) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={StyleSheet.flatten([styles.wrapper, style])}>
      <Text style={styles.questionText}>{question}</Text>
      <Text style={styles.answerText}>{answer}</Text>
    </View>
  );
};
