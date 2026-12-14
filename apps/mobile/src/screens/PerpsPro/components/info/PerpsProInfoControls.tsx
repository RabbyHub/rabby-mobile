import { PerpsProCheckboxIcon } from '../common/PerpsProCheckboxIcon';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  PERPS_PRO_INFO_CONTROLS_ROW_HEIGHT,
  PERPS_PRO_POSITIONS_CONTROLS_HEIGHT,
  PERPS_PRO_POSITIONS_CONTROLS_INSET,
} from './perpsProInfoTabsSticky';

interface PerpsProInfoControlsProps {
  actionLabel: string;
  actionPending?: boolean;
  actionDisabled?: boolean;
  hideOtherSymbols: boolean;
  onAction?: () => void;
  onToggleHideOtherSymbols: () => void;
  style?: StyleProp<ViewStyle>;
  testID: string;
}

export const PerpsProInfoControls: React.FC<PerpsProInfoControlsProps> =
  React.memo(
    ({
      actionLabel,
      actionDisabled = true,
      actionPending = false,
      hideOtherSymbols,
      onAction,
      onToggleHideOtherSymbols,
      style,
      testID,
    }) => {
      const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
      const { t } = useTranslation();

      return (
        <View style={[styles.container, style]} testID={testID}>
          <Pressable
            accessibilityLabel={t('page.perps.pro.info.hideOtherSymbols')}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: hideOtherSymbols }}
            onPress={onToggleHideOtherSymbols}
            style={styles.filter}>
            <PerpsProCheckboxIcon
              checked={hideOtherSymbols}
              checkColor={colorsTurbo['neutral-InvertHighlight']}
              testID="perps-pro-info-filter-checkbox-icon"
            />
            <Text numberOfLines={1} style={styles.filterText}>
              {t('page.perps.pro.info.hideOtherSymbols')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              busy: actionPending,
              disabled: actionDisabled || actionPending,
            }}
            disabled={actionDisabled || actionPending}
            onPress={onAction}
            style={
              actionDisabled || actionPending
                ? styles.disabledAction
                : styles.action
            }>
            <Text
              style={
                actionDisabled || actionPending
                  ? styles.disabledActionText
                  : styles.actionText
              }>
              {actionLabel}
            </Text>
          </Pressable>
        </View>
      );
    },
  );

PerpsProInfoControls.displayName = 'PerpsProInfoControls';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    height: PERPS_PRO_POSITIONS_CONTROLS_HEIGHT,
    // Figma 86609:330024: 12pt list inset + 8pt row inset.
    paddingHorizontal: 20,
    paddingVertical: PERPS_PRO_POSITIONS_CONTROLS_INSET,
  },
  filter: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    minWidth: 0,
  },
  filterText: {
    color: colorsTurbo['neutral-secondary'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
  },
  action: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderRadius: 6,
    borderCurve: 'continuous',
    height: PERPS_PRO_INFO_CONTROLS_ROW_HEIGHT,
    justifyContent: 'center',
    marginLeft: 'auto',
    minWidth: 64,
    paddingHorizontal: 8,
  },
  disabledAction: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderRadius: 6,
    borderCurve: 'continuous',
    height: PERPS_PRO_INFO_CONTROLS_ROW_HEIGHT,
    justifyContent: 'center',
    marginLeft: 'auto',
    minWidth: 64,
    paddingHorizontal: 8,
  },
  actionText: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  disabledActionText: {
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
}));
