import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import { RootNames } from '@/constant/layout';
import { useStackScreenConfig } from '@/hooks/navigation';
import { useThemeColors } from '@/hooks/theme';
import { AccountNavigatorParamList } from '@/navigation-type';
import { MyBundleScreen } from '@/perfs/loadables/screens';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';

const AccountStack = createNativeStackNavigator<AccountNavigatorParamList>();

export function AccountNavigator() {
  const { mergeScreenOptions } = useStackScreenConfig();
  const colors = useThemeColors();

  return (
    <AccountStack.Navigator
      screenOptions={mergeScreenOptions({
        gestureEnabled: false,
        headerTitleAlign: 'center',
        headerStyle: {
          backgroundColor: 'transparent',
        },
        headerTitleStyle: {
          color: colors['neutral-title-1'],
          fontWeight: '400',
        },
      })}>
      <AccountStack.Screen
        name={RootNames.MyBundle}
        component={withScreenPropsInjection(MyBundleScreen)}
        options={{
          title: 'My Bundle',
        }}
      />
    </AccountStack.Navigator>
  );
}
