import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { toast } from '@/components2024/Toast';
import { createGetStylesTurbo } from '@/utils/styles';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { AppSwitch2024 } from '@/components/customized/Switch2024';

const historyHitSlop = {
  top: 4,
  bottom: 4,
  left: 4,
  right: 4,
};

interface Props {
  setIsShowAll: (value: React.SetStateAction<boolean>) => void;
  isShowAll: boolean;
  /**
   * Optional side effect for the owner of the data: the route-level header only
   * publishes `isShowAll`, so it does not need to run anything itself.
   */
  handleSwitchShowAll?: (value: boolean) => void;
}

export const HistoryFilterMenu = ({
  setIsShowAll,
  isShowAll,
  handleSwitchShowAll,
}: Props) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const switchShowAll = (e: boolean) => {
    setIsShowAll(prev => {
      if (prev) {
        toast.success(t('page.transactions.HideScamTransactions'));
      } else {
        toast.success(t('page.transactions.ShowScamTransactions'));
      }
      return !prev;
    });
    handleSwitchShowAll?.(e);
  };
  return (
    <View style={styles.container}>
      <CustomTouchableOpacity
        as="RNGHTouchableOpacity"
        hitSlop={historyHitSlop}
        activeOpacity={1}
        accessibilityRole="switch"
        accessibilityState={{ checked: !isShowAll }}
        onPress={() => switchShowAll(isShowAll)}>
        <View pointerEvents="none">
          <AppSwitch2024 value={!isShowAll} accessible={false} />
        </View>
      </CustomTouchableOpacity>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  tokenAmountText: {
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
  },
  ghostButton: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderColor: colorsTurbo['neutral-info'],
  },
  ghostTitle: {
    color: colorsTurbo['neutral-title-1'],
  },
  filterIcon: {
    width: 24,
    height: 24,
    color: colorsTurbo['neutral-title-1'],
  },
  menuItemText: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  valueView: {
    width: '50%',
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  container: {
    position: 'relative',
  },
  menuContainer: {
    position: 'absolute',
    top: 20,
    right: 0,
    width: 250,
    height: 56,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    paddingHorizontal: 12,
    paddingVertical: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
}));
