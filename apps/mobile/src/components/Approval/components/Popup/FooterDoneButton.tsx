import { Button } from '@/components';

import { useTheme2024 } from '@/hooks/theme';
import { useCommonPopupView } from '@/hooks/useCommonPopupView';
import { useInterval, useMemoizedFn } from 'ahooks';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AppColorsVariants } from '@/utils/styles';

export interface Props {
  onDone: () => void;
  hide?: boolean;
}

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    buttonStyle: {
      backgroundColor: colors['green-default'],
      borderColor: colors['green-default'],
      height: 40,
      width: 180,
    },
    buttonTitleStyle: {
      color: colors['neutral-title-2'],
    },
  });

export const FooterDoneButton: React.FC<Props> = ({
  onDone: propOnDone,
  hide,
}) => {
  const onDone = useMemoizedFn(propOnDone);
  const [counter, setCounter] = React.useState(0.5);
  const { visible } = useCommonPopupView();
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  useInterval(() => {
    setCounter(counter - 1);
  }, 500);

  React.useEffect(() => {
    if (counter <= 0) {
      onDone();
    }
  }, [counter, onDone]);

  React.useEffect(() => {
    if (!visible) {
      onDone();
    }
  }, [visible, onDone]);

  if (hide) {
    return null;
  }

  return (
    <View>
      <Button
        buttonStyle={styles.buttonStyle}
        titleStyle={styles.buttonTitleStyle}
        type="primary"
        onPress={onDone}
        title={`Done ${counter < 0 ? '' : `(${counter}s)`}`}
      />
    </View>
  );
};
