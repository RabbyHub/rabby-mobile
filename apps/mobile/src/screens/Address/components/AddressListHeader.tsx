import React, { useCallback } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import RcIconSetting from '@/assets2024/icons/common/IconSetting.svg';
import { LeftAlignedStackHeader } from '@/components/LeftAlignedStackHeader';
import { RootNames } from '@/constant/layout';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { useUpgradeInfo } from '@/hooks/version';
import { createGetStyles2024 } from '@/utils/styles';

import { AddressListScreenButton } from '../AddressListScreenButton';

// 两个右侧按钮间距 12pt，内侧 hitSlop 各收窄至 4pt，保留 4pt 隔离带且单按钮热区 >= 46x46pt
const SETTINGS_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 4 } as const;
const ADD_WALLET_HIT_SLOP = { top: 8, bottom: 8, left: 4, right: 10 } as const;

/**
 * Wallets 独立页路由级 JS 顶栏：左侧返回 + 标题，右侧常驻设置入口与添加钱包入口。
 */
export const AddressListHeader = () => {
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { remoteVersion } = useUpgradeInfo();

  const handlePressSettings = useCallback(() => {
    navigation.navigateDeprecated(RootNames.StackSettings, {
      screen: RootNames.Settings,
      params: {},
    });
  }, [navigation]);

  return (
    <LeftAlignedStackHeader
      testID="wallets-header"
      rowTestID="wallets-header-row"
      title={t('component.multiAddressModal.title')}
      right={
        <View testID="wallets-header-right" style={styles.right}>
          <TouchableOpacity
            testID="wallets-header-settings-button"
            accessibilityRole="button"
            activeOpacity={0.7}
            hitSlop={SETTINGS_HIT_SLOP}
            style={styles.settingsButton}
            onPress={handlePressSettings}>
            <View style={styles.settingsIconBox}>
              <RcIconSetting
                width={20}
                height={20}
                color={colors2024['neutral-title-1']}
              />
              {remoteVersion.couldUpgrade ? (
                <View style={styles.redDot} />
              ) : null}
            </View>
          </TouchableOpacity>
          <AddressListScreenButton
            type="address"
            hitSlop={ADD_WALLET_HIT_SLOP}
          />
        </View>
      }
    />
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  right: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingsButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsIconBox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  redDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderCurve: 'continuous',
    backgroundColor: colors2024['red-default'],
    position: 'absolute',
    top: 0,
    right: -1,
  },
}));
