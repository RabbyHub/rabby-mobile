import { Button } from '@/components';

import { useTheme2024 } from '@/hooks/theme';
import { useMemoizedFn } from 'ahooks';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AppColorsVariants } from '@/utils/styles';

export interface Props {
  onClick: () => void;
  text: string;
}

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    buttonStyle: {
      backgroundColor: colors['blue-default'],
      height: 40,
      width: 180,
    },
    buttonTitleStyle: {
      color: colors['neutral-title-2'],
    },
  });

export const FooterButton: React.FC<Props> = ({
  onClick: propOnClick,
  text,
}) => {
  const [loading, setLoading] = React.useState(false);
  const onClick = useMemoizedFn(propOnClick);
  const handleClick = React.useCallback(() => {
    onClick();
    setLoading(true);
  }, [onClick]);
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  return (
    <View>
      <Button
        buttonStyle={styles.buttonStyle}
        titleStyle={styles.buttonTitleStyle}
        type="primary"
        onPress={handleClick}
        loading={loading}
        title={text}
      />
    </View>
  );
};
