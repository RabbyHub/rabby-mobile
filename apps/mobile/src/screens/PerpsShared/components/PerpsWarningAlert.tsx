import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import RcIconWarning from '@/assets2024/icons/perps/PerpsRegionWarning.svg';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import {
  PERPS_MARKET_WARNING_MESSAGES,
  type PerpsMarketWarning,
} from '../utils/perpsMarketWarning';

export const PERPS_WARNING_ALERT_DEFAULT_BOTTOM_SPACING = 12;
export const PERPS_WARNING_ALERT_HEADER_SPACING = 8;
export const PERPS_WARNING_ALERT_HORIZONTAL_MARGIN = 16;

export type PerpsWarningAlertLayout = {
  height: number;
  width: number;
};

export const PerpsWarningAlert: React.FC<{
  warning: PerpsMarketWarning;
  bottomSpacing?: number;
  /** Side inset from the host's edges; a host aligns it with its content. */
  horizontalMargin?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  topSpacing?: number;
}> = ({
  warning,
  bottomSpacing = PERPS_WARNING_ALERT_DEFAULT_BOTTOM_SPACING,
  horizontalMargin = PERPS_WARNING_ALERT_HORIZONTAL_MARGIN,
  onLayout,
  topSpacing = 0,
}) => {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const testID =
    warning === 'region' ? 'perps-region-alert' : 'perps-low-volume-alert';

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.container,
        {
          marginBottom: bottomSpacing,
          marginHorizontal: horizontalMargin,
          marginTop: topSpacing,
        },
      ]}
      testID={testID}>
      <View style={styles.icon} accessible={false} testID={`${testID}-icon`}>
        <RcIconWarning />
      </View>
      <Text style={styles.text}>
        {t(PERPS_MARKET_WARNING_MESSAGES[warning])}
      </Text>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 2,
    padding: 12,
    backgroundColor: colors2024['orange-light-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    height: 18,
    justifyContent: 'center',
    width: 18,
  },
  text: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    minWidth: 0,
    color: colors2024['orange-default'],
  },
}));
