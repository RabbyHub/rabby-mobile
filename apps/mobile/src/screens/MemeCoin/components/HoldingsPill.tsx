import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import RcIconChevronCC from '@/assets2024/memecoin/chevron-cc.svg';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

const MAX_AVATARS = 8;
const CHEVRON_LIGHT = '#CD965E';
const CHEVRON_DARK = '#664A2D';

export const HoldingsPill = ({
  mode,
  avatars,
  onPress,
}: {
  mode: 'market' | 'holdings';
  avatars: Array<{ key: string; logoUrl: string }>;
  onPress: () => void;
}) => {
  const { t } = useTranslation();
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const chevron = isLight ? CHEVRON_LIGHT : CHEVRON_DARK;

  return (
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={styles.pill}>
      {mode === 'holdings' ? (
        <>
          <View style={[styles.chevronBox, styles.chevronBack]}>
            <RcIconChevronCC width={8} height={14} color={chevron} />
          </View>
          <Text style={[styles.text, styles.centerText]}>
            {t('page.memeCoin.backToMarket')}
          </Text>
          {/* keeps the title centered in the pill */}
          <View style={styles.chevronBox} />
        </>
      ) : (
        <>
          <View style={styles.avatars}>
            {avatars.slice(0, MAX_AVATARS).map((avatar, index) => (
              <View
                key={avatar.key}
                style={[styles.avatarRing, index > 0 && styles.avatarOverlap]}>
                <AssetAvatar logo={avatar.logoUrl} size={32} />
              </View>
            ))}
          </View>
          <Text style={styles.text}>{t('page.memeCoin.holdingsEntry')}</Text>
          <View style={styles.chevronBox}>
            <RcIconChevronCC width={8} height={14} color={chevron} />
          </View>
        </>
      )}
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  pill: {
    height: 64,
    marginTop: 20,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: colorsTurbo[isLight ? 'orange-light-2' : 'orange-light-1'],
    backgroundColor: colorsTurbo[isLight ? 'neutral-card-1' : 'neutral-bg-2'],
  },
  // Whatever does not fit wraps onto a clipped second line, so narrow screens
  // and long translations show fewer whole logos instead of covering the label.
  avatars: {
    flex: 1,
    height: 36,
    marginRight: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    overflow: 'hidden',
  },
  avatarRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: colorsTurbo['neutral-bg-1'],
    overflow: 'hidden',
  },
  avatarOverlap: {
    marginLeft: -8,
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
    color: '#9B4626',
  },
  centerText: {
    flex: 1,
    textAlign: 'center',
  },
  chevronBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronBack: {
    transform: [{ rotate: '180deg' }],
  },
}));
