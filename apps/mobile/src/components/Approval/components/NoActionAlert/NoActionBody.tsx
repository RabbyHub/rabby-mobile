import IconEmail from '@/assets/icons/add-chain/email.svg';

import { useTheme2024 } from '@/hooks/theme';
import { noop } from 'lodash';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

interface Props {
  isRequested?: boolean;
  requestedCount: number;
  isRequesting?: boolean;
  handleRequest(): void;
}

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    line: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors['neutral-line'],
      width: '100%',
      marginVertical: 12,
    },
    text: {
      color: colors['neutral-foot'],
      lineHeight: 16,
      textAlign: 'center',
    },
    buttonText: {
      columnGap: 6,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
    },
    requestText: {
      color: colors['blue-default'],
    },
  });

export const NoActionBody: React.FC<Props> = ({
  isRequested,
  requestedCount,
  isRequesting,
  handleRequest,
}) => {
  const { t } = useTranslation();
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  return (
    <View>
      <View style={styles.line} />
      <View>
        {isRequested ? (
          <Text style={styles.text}>
            {requestedCount > 1
              ? t('page.switchChain.requestsReceivedPlural', {
                  count: requestedCount,
                })
              : t('page.switchChain.requestsReceived')}
          </Text>
        ) : (
          <TouchableOpacity
            // eslint-disable-next-line react-native/no-inline-styles
            style={[styles.buttonText, { opacity: isRequesting ? 0.7 : 1 }]}
            onPress={isRequesting ? noop : handleRequest}>
            {<IconEmail width={16} height={16} />}
            <Text style={styles.requestText}>
              {t('page.switchChain.requestRabbyToSupport')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};
