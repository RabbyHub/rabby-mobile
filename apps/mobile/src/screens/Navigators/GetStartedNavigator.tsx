import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import 'react-native-gesture-handler';
import { RootNames } from '@/constant/layout';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import { GetStartedScreen } from '@/perfs/loadables/navigatorScreens';

const Stack = createNativeStackNavigator();

export function GetStartedNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
      initialRouteName={RootNames.GetStarted}>
      <Stack.Screen
        name={RootNames.GetStarted}
        component={withScreenPropsInjection(GetStartedScreen)}
      />
    </Stack.Navigator>
  );
}
