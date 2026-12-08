import React from 'react';
import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Card } from '@/components2024/Card';
import { Pressable, View } from 'react-native';
import { RcIconMan } from '@/assets2024/icons/whitelist';
import { RcIconLockCC } from '@/assets/icons/send';
import { Text } from '@/components/Typography';

const EmptyWhiteListHolder = ({
  onAddWhitelist,
}: {
  onAddWhitelist?: () => void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  return (
    <Card>
      <Text style={styles.header1}>
        {t('page.sendPoly.emptyWhitelistHeader')}
      </Text>
      <Text style={styles.header2}>
        {t('page.sendPoly.emptyWhitelistContent')}
      </Text>
      <Card style={styles.holder}>
        <View style={styles.iconWrapper}>
          <RcIconMan
            style={styles.man}
            width={34}
            height={34}
            bgColor={colorsTurbo['brand-disable']}
            iconColor={colorsTurbo['neutral-bg-1']}
          />
          <RcIconLockCC
            style={styles.lock}
            color={colorsTurbo['brand-disable']}
            surroundColor={colorsTurbo['neutral-bg-1']}
            width={18}
            height={18}
          />
        </View>
        <View style={styles.loadings}>
          <View style={styles.loadingSection1} />
          <View style={styles.loadingSection2} />
        </View>
      </Card>
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {t('page.sendPoly.emptyWhitelistTip')}
        </Text>
        <Pressable style={styles.footerBtn} onPress={onAddWhitelist}>
          <Text style={styles.footerBtnText}>
            {t('page.sendPoly.emptyWhitelistBtn')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
};

export default EmptyWhiteListHolder;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  header1: {
    position: 'relative',
    color: colorsTurbo['neutral-title-1'],
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 22,
  },
  header2: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 16,
    width: '100%',
    fontFamily: 'SF Pro Rounded',
    marginTop: 15,
    marginBottom: 20,
  },
  holder: {
    width: '100%',
    marginBottom: 28,
    display: 'flex',
    flexDirection: 'row',
    borderColor: colorsTurbo['brand-light-1'],
    borderRadius: 19,
    borderCurve: 'continuous',
    gap: 12,
  },
  iconWrapper: {
    width: 34,
    height: 34,
    position: 'relative',
  },
  man: {
    width: 34,
    height: 34,
  },
  lock: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    zIndex: 999,
    transform: [{ translateX: 3 }, { translateY: 4 }],
  },
  loadings: {
    flex: 1,
    height: 25,
    gap: 8,
    justifyContent: 'center',
  },
  loadingSection1: {
    width: 37,
    height: 7,
    backgroundColor: colorsTurbo['brand-light-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  loadingSection2: {
    width: 58,
    height: 7,
    backgroundColor: colorsTurbo['brand-light-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
    lineHeight: 24,
  },
  footerBtn: {},
  footerBtnText: {
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['brand-default'],
    fontWeight: '800',
    fontSize: 16,
    lineHeight: 24,
  },
}));
