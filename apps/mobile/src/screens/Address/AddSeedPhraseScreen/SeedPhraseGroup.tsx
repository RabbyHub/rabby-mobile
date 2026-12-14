import { createGetStyles2024 } from '@/utils/styles';
import { StyleSheet, View, StyleProp, ViewStyle } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { TypeKeyringGroup } from '@/hooks/useWalletTypeData';
import { AddressItemInner } from '../components/AddressItemInner';
import { Button } from '@/components';
import { useTranslation } from 'react-i18next';
import { RcIconCreateSeed } from '@/assets/icons/address';
import { Text } from '@/components/Typography';
import { withWhitelistService } from '@/hooks/whitelistServiceDependencies';

interface Props {
  index: number;
  data: TypeKeyringGroup;
  onAddAddress: (pk: string) => void;
  style?: StyleProp<ViewStyle>;
}

const SeedPhraseGroupContent: React.FC<Props> = ({
  index,
  data,
  onAddAddress,
  style,
}) => {
  const { styles } = useTheme2024({ getStyle: getStyle });
  const { t } = useTranslation();
  const { colors2024, classicalColors: colors } = useTheme2024();

  return (
    <View style={StyleSheet.flatten([styles.main, style])}>
      <View style={styles.headline}>
        <Text style={styles.headlineText}>Seed Phrase {index + 1}</Text>
      </View>
      <View style={styles.body}>
        {data.list.map(item => (
          <View key={item.address} style={styles.item}>
            <AddressItemInner isInList wallet={item} showUsd={false} />
          </View>
        ))}
      </View>
      <View style={styles.footer}>
        <Button
          onPress={() => onAddAddress(data.publicKey!)}
          buttonStyle={styles.button}
          titleStyle={styles.buttonText}
          title={t('page.manageAddress.add-address')}
          icon={
            <RcIconCreateSeed
              color={colors['blue-default']}
              width={20}
              height={20}
            />
          }
        />
      </View>
    </View>
  );
};

export const SeedPhraseGroup = withWhitelistService(SeedPhraseGroupContent);

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      main: {
        borderRadius: 6,
        borderCurve: 'continuous',
        backgroundColor: colors2024['neutral-card-1'],
      },
      headline: {
        padding: 15,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: colors['neutral-line'],
      },
      headlineText: {
        fontSize: 16,
        color: colors2024['neutral-title-1'],
        fontWeight: '500',
      },
      body: {
        paddingHorizontal: 16,
      },
      item: {
        paddingVertical: 14,
      },
      footer: {
        paddingHorizontal: 16,
        paddingBottom: 16,
        paddingTop: 8,
      },
      button: {
        backgroundColor: colors['blue-light1'],
      },
      buttonText: {
        color: colors['blue-default'],
        fontSize: 18,
        fontWeight: '500',
      },
    };
  },
);
