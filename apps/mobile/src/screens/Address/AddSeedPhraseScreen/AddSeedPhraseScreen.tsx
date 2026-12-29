import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import { useSeedPhrase } from '@/hooks/useSeedPhrase';
import { createGetStyles2024 } from '@/utils/styles';
import { ScrollView } from 'react-native';
import { SeedPhraseGroup } from './SeedPhraseGroup';
import { useTheme2024 } from '@/hooks/theme';

export const AddSeedPhraseScreen = () => {
  const { seedPhraseList, handleAddSeedPhraseAddress } = useSeedPhrase();
  const { styles } = useTheme2024({ getStyle: getStyle });

  return (
    <NormalScreenContainer>
      <ScrollView style={styles.main}>
        {seedPhraseList.map((item, index) => (
          <SeedPhraseGroup
            onAddAddress={handleAddSeedPhraseAddress}
            key={index}
            index={index}
            data={item}
            style={styles.group}
          />
        ))}
      </ScrollView>
    </NormalScreenContainer>
  );
};

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      main: {
        paddingHorizontal: 20,
      },
      group: {
        marginBottom: 20,
      },
    };
  },
);
