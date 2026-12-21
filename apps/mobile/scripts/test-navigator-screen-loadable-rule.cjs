#!/usr/bin/env node

const assert = require('assert');
const { Linter } = require('eslint');
const typescriptParser = require('@typescript-eslint/parser');
const requireLoadableNavigatorScreen = require('../eslint-rules/require-loadable-navigator-screen');

const linter = new Linter();
linter.defineRule(
  'require-loadable-navigator-screen',
  requireLoadableNavigatorScreen,
);
linter.defineParser('@typescript-eslint/parser', typescriptParser);

const config = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  rules: {
    'require-loadable-navigator-screen': 'error',
  },
};

function verify(source) {
  return linter.verify(source, config, 'fixture.tsx');
}

const validCases = [
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
    const Screen = () => <Stack.Screen component={withScreenPropsInjection(FooScreen)} />;
  `,
  `
    import { registerAppScreen } from '@/perfs/apis';
    const FooScreen = registerAppScreen({ loader: () => import('@/screens/Foo'), name: 'Foo' });
    const Screen = () => <Stack.Screen component={FooScreen} />;
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
    import { withRegressionScenario } from '@/devtools/regressionScenarios/react';
    const RegressionFoo = withRegressionScenario(FooScreen, { screen: 'Foo' });
    const Screen = () => <Stack.Screen component={withScreenPropsInjection(RegressionFoo)} />;
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    const Stack = createNativeStackNavigator({ screens: { Foo: FooScreen } });
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    const Stack = createNativeStackNavigator({
      screens: { Foo: { screen: FooScreen } },
    });
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    const screens = { Foo: FooScreen };
    const Stack = createNativeStackNavigator({ screens });
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    const Stack = createNativeStackNavigator({
      groups: { Main: { screens: { Foo: FooScreen } } },
    });
  `,
  `
    import { FooScreen } from '@/perfs/loadables/navigatorScreens';
    const Screen = () => <Stack.Navigator screens={{ Foo: FooScreen }} />;
  `,
];

const invalidCases = [
  `
    import FooScreen from '@/screens/Foo';
    const Screen = () => <Stack.Screen component={FooScreen} />;
  `,
  `
    import FooScreen from '@/screens/Foo';
    import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
    const Screen = () => <Stack.Screen component={withScreenPropsInjection(FooScreen)} />;
  `,
  `
    import FooScreen from '@/screens/Foo';
    function LocalScreen() { return null; }
    const Screen = () => <Stack.Screen component={LocalScreen} />;
  `,
  `
    import FooScreen from '@/screens/Foo';
    const Stack = createNativeStackNavigator({ screens: { Foo: FooScreen } });
  `,
  `
    import FooScreen from '@/screens/Foo';
    const Stack = createNativeStackNavigator({
      screens: { Foo: { screen: FooScreen } },
    });
  `,
  `
    import FooScreen from '@/screens/Foo';
    const screens = { Foo: FooScreen };
    const Stack = createNativeStackNavigator({ screens });
  `,
  `
    import FooScreen from '@/screens/Foo';
    const Stack = createNativeStackNavigator({
      groups: { Main: { screens: { Foo: FooScreen } } },
    });
  `,
  `
    import FooScreen from '@/screens/Foo';
    const Screen = () => <Stack.Navigator screens={{ Foo: FooScreen }} />;
  `,
  `
    const Stack = createNativeStackNavigator({ screens: componentMap });
  `,
];

validCases.forEach((source, index) => {
  assert.deepStrictEqual(
    verify(source),
    [],
    `expected valid navigator screen case ${index + 1} to pass`,
  );
});

invalidCases.forEach((source, index) => {
  const messages = verify(source);
  assert.strictEqual(
    messages.length,
    1,
    `expected invalid navigator screen case ${index + 1} to report once`,
  );
  assert.strictEqual(messages[0].ruleId, 'require-loadable-navigator-screen');
  assert.strictEqual(messages[0].severity, 2);
});

console.log('require-loadable-navigator-screen rule: ok');
