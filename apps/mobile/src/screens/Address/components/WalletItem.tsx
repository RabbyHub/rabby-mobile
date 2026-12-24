import TouchableView from '@/components/Touchable/TouchableView';
import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RcIconRightCC } from '@/assets/icons/common';
import { ThemeColors } from '@/constant/theme';
import { SvgProps } from 'react-native-svg';
import { makeThemeIconFromCC } from '@/hooks/makeThemeIcon';
import { Text } from '@/components/Typography';

const RcIconRight = makeThemeIconFromCC(RcIconRightCC, {
  onLight: ThemeColors.light['neutral-foot'],
  onDark: ThemeColors.dark['neutral-foot'],
});

const styles = StyleSheet.create({
  entryItem: {
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: '#FFF',
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  keyringIcon: {
    width: 28,
    height: 28,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryTitle: {
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '500',
  },
  entrySubTitle: {
    fontSize: 12,
    fontStyle: 'normal',
    fontWeight: '500',
  },
  titleWrap: {
    flexDirection: 'column',
    flexShrink: 1,
    width: '100%',
    marginLeft: 12,
  },
  flexBox: {
    flexShrink: 1,
  },
});

interface Props {
  title: string;
  Icon: React.FC<SvgProps>;
  subTitle?: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disable?: boolean;
}

export const WalletItem: React.FC<Props> = ({
  title,
  subTitle,
  Icon,
  onPress,
  style,
  disable,
}) => {
  const { colors2024, classicalColors: colors } = useTheme2024();

  return (
    <TouchableView
      style={[
        styles.entryItem,
        { backgroundColor: colors2024['neutral-card-1'] },
        // eslint-disable-next-line react-native/no-inline-styles
        { opacity: disable ? 0.5 : 1 },
        style,
      ]}
      onPress={() => {
        if (disable) {
          return;
        }
        onPress();
      }}>
      <View style={styles.flexBox}>
        <View style={[styles.keyringIcon]}>
          <Icon
            width={'100%'}
            height={'100%'}
            color={colors2024['neutral-body']}
          />
        </View>
      </View>
      <View style={styles.titleWrap}>
        <Text
          style={[styles.entryTitle, { color: colors2024['neutral-title-1'] }]}>
          {title}
        </Text>
        {subTitle ? (
          <Text
            style={[
              styles.entrySubTitle,
              { color: colors2024['neutral-body'] },
            ]}>
            {subTitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.flexBox}>
        <RcIconRight width={20} height={20} />
      </View>
    </TouchableView>
  );
};
