import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import { useSeedPhrase } from '@/hooks/useSeedPhrase';
import { createGetStylesOld } from '@/utils/styles';
import { ScrollView } from 'react-native';
import { SeedPhraseGroup } from './SeedPhraseGroup';
import { useThemeStylesOld } from '@/hooks/theme';

export const AddSeedPhraseScreen = () => {
  const { seedPhraseList, handleAddSeedPhraseAddress } = useSeedPhrase();
  const { styles } = useThemeStylesOld(getStyle);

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

const getStyle = createGetStylesOld(colors => {
  return {
    main: {
      paddingHorizontal: 20,
    },
    group: {
      marginBottom: 20,
    },
  };
});
