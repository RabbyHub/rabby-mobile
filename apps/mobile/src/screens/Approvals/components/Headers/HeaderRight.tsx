import RcIconSearch from '@/assets2024/icons/approval/search.svg';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Text } from '@/components/Typography';
import { useTranslation } from 'react-i18next';

interface IProps {
  isSearching?: boolean;
  onTap?: () => void;
}

export const HeaderRight = (props: IProps) => {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  return (
    <CustomTouchableOpacity
      as="RNGHTouchableOpacity"
      testID={
        props.isSearching
          ? 'approvals-header-search-cancel'
          : 'approvals-header-search-button'
      }
      style={[styles.button, !props.isSearching && styles.iconButton]}
      onPress={props.onTap}>
      {props.isSearching ? (
        <Text style={styles.text}>{t('global.cancel')}</Text>
      ) : (
        <RcIconSearch />
      )}
    </CustomTouchableOpacity>
  );
};
const getStyle = createGetStyles2024(({ colors2024 }) => ({
  // Keep the trailing action the same minimum width as the native back item.
  button: {
    minWidth: 44,
    // Fill the header row so the tap target is 44x48 instead of 44x24.
    height: '100%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  iconButton: {
    width: 44,
    alignItems: 'center',
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    color: colors2024['neutral-secondary'],
  },
}));
