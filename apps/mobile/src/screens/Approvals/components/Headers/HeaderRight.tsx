import RcIconSearch from '@/assets2024/icons/approval/search.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Text } from '@/components/Typography';
import { useTranslation } from 'react-i18next';

interface IProps {
  isSearching?: boolean;
  onTap?: () => void;
}

export const HeaderRight = (props: IProps) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  return (
    <CustomTouchableOpacity
      as="RNGHTouchableOpacity"
      style={styles.button}
      onPress={props.onTap}>
      {props.isSearching ? (
        <Text style={styles.text}>{t('global.cancel')}</Text>
      ) : (
        <RcIconSearch />
      )}
    </CustomTouchableOpacity>
  );
};
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  // Keep the trailing action the same minimum width as the native back item.
  button: {
    minWidth: 44,
    // Fill the header row so the tap target is 44x48 instead of 44x24.
    height: '100%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
  },
}));
