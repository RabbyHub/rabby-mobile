import { Button, ButtonProps } from '@/components2024/Button';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { ReactElement } from 'react';
import { ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import { GasAccountBenefitsCard } from './GasAccountBenefitsCard';
import { GasAccountWarning } from './GasAccountWarning';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

export const GasAccountEmptyState: React.FC<{
  style?: StyleProp<ViewStyle>;
  onPrimaryPress?(): void;
  primaryTitle?: string;
  primaryContent?: ReactElement;
  primaryType?: ButtonProps['type'];
  primaryLoading?: boolean;
  primaryContainerStyle?: StyleProp<ViewStyle>;
  warningMessage?: string;
}> = ({
  style,
  onPrimaryPress,
  primaryTitle,
  primaryContent,
  primaryType,
  primaryLoading,
  primaryContainerStyle,
  warningMessage,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { bottom } = useSafeAreaInsets();

  return (
    <View style={[styles.container, style]}>
      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        <GasAccountWarning style={styles.warning} message={warningMessage} />
        <GasAccountBenefitsCard style={styles.card} />
      </ScrollView>
      <Button
        type={primaryType || 'primary'}
        onPress={onPrimaryPress}
        loading={primaryLoading}
        containerStyle={[
          styles.primaryButton,
          { marginBottom: getBottomButtonBottomOffset(bottom) },
          primaryContainerStyle,
        ]}
        title={
          primaryContent || (
            <Text style={styles.primaryButtonText}>
              {primaryTitle || 'Deposit Now'}
            </Text>
          )
        }
      />
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 16,
  },
  contentScroll: {
    flex: 1,
    minHeight: 0,
  },
  contentContainer: {
    flexGrow: 1,
    gap: 12,
    paddingBottom: 12,
  },
  warning: {
    marginHorizontal: 0,
  },
  card: {
    marginHorizontal: 0,
  },
  primaryButton: {
    width: '100%',
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  primaryButtonText: {
    color: colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: BOTTOM_BUTTON_TEXT_SIZE,
    fontWeight: '700',
    lineHeight: 22,
  },
}));
