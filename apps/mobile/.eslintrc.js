module.exports = {
  root: true,
  // extends: '@react-native',
  extends: '@react-native-community',
  plugins: ['import'],
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react-hooks/exhaustive-deps': 'error',
    '@typescript-eslint/no-unused-vars': 'warn',
    'no-restricted-syntax': [
      'error',
      {
        selector: "JSXAttribute[name.name='className']",
        message:
          'Do not use className in the React Native app. Use style, containerStyle, or a typed variant prop instead.',
      },
      {
        selector: "TSPropertySignature[key.name='className']",
        message:
          'Do not expose className props in the React Native app. Use style, containerStyle, or a typed variant prop instead.',
      },
      {
        selector:
          'Identifier[name=/^(colors2024|useTheme2024|createGetStyles2024|getTheme2024|getColors2024)$/]',
        message:
          'Use the Turbo style API (colorsTurbo/useThemeTurbo/createGetStylesTurbo/getThemeTurbo/getColorsTurbo) instead of 2024-suffixed names.',
      },
      {
        selector:
          'Identifier[name=/^(createGlobalBottomSheetModal2024|removeGlobalBottomSheetModal2024|globalBottomSheetModalAddListener2024|presentGlobalBottomSheetModal2024|GlobalBottomSheetModal2024|apisAppWin2024)$/]',
        message:
          'Use the Turbo global bottom sheet API (…Turbo) instead of 2024-suffixed names.',
      },
    ],
    'no-runtime-service-imports': 'error',
    'no-floating-deferred-service-api-calls': 'error',
    'no-persist-store-direct-mutation': 'error',
    'no-module-scope-registration-bindings': 'error',
    'no-module-scope-dimensions': 'error',
    'no-jotai-atom': 'warn',
    'no-old-ui-api': 'warn',
    'no-dynamic-header-options': [
      'error',
      {
        // Migration allowlist (P1): shrink as each screen moves to a
        // route-level header. Never add new entries.
        allowFiles: [],
      },
    ],
    'import/no-cycle': [
      'warn',
      {
        maxDepth: 12,
        ignoreExternal: true,
      },
    ],
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'react-use',
            message:
              "Please import the specific function from react-use instead of the whole library (e.g. import useTimeout from 'react-use/lib/useTimeout')",
          },
          {
            name: 'react-native-animateable-text',
            message:
              "Please import AnimateableText from '@/components/Typography' instead",
          },
          {
            name: 'react-native',
            importNames: ['Text', 'TextInput'],
            message:
              "Please import Text/TextInput from '@/components/Typography' instead",
          },
          {
            name: 'react-native',
            importNames: ['Modal'],
            message:
              "Please import TrackedModal from '@/components/Modal/TrackedModal' instead of importing Modal directly from react-native",
          },
          {
            name: 'react-native',
            importNames: ['Dimensions'],
            message:
              "Use getDimensionsSnapshot() / useWindowDimensions() from '@/core/dimensions' instead of react-native's Dimensions",
          },
          {
            name: 'react-native-gesture-handler',
            importNames: ['Text', 'TextInput'],
            message:
              "Please import RNGHText/RNGHTextInput from '@/components/Typography' instead",
          },
          {
            name: '@rneui/base',
            importNames: ['Text'],
            message:
              "Please import RNEUIText from '@/components/Typography' instead",
          },
          {
            name: '@rneui/themed',
            importNames: ['Text'],
            message:
              "Please import RNEUIText from '@/components/Typography' instead",
          },
          {
            name: '@rabby-wallet/zeego/context-menu',
            message:
              "Use ContextMenuView from '@/components2024/ContextMenuView/ContextMenuView' so menu actions are resolved at open time",
          },
          {
            name: '@rabby-wallet/react-native-menu',
            message:
              "Use ContextMenuView from '@/components2024/ContextMenuView/ContextMenuView' instead of accessing the native context-menu package directly",
          },
          {
            name: 'zeego/context-menu',
            message:
              'Use the Rabby ContextMenuView boundary instead of importing an unscoped context-menu runtime',
          },
          {
            name: '@react-native-menu/menu',
            message:
              'Use the Rabby ContextMenuView boundary instead of importing an unscoped native menu runtime',
          },
          {
            name: '@/utils/styles',
            importNames: ['createGetStyles2024'],
            message: "Use createGetStylesTurbo from '@/utils/styles' instead.",
          },
          {
            name: '@/hooks/theme',
            importNames: ['useTheme2024', 'getTheme2024', 'getColors2024'],
            message:
              "Use useThemeTurbo/getThemeTurbo/getColorsTurbo from '@/hooks/theme' instead.",
          },
          {
            name: '@/constant/theme',
            importNames: ['ThemeColors2024', 'AppColors2024Variants'],
            message:
              'Use ThemeColorsTurbo/AppColorsTurboVariants or the Turbo theme hook.',
          },
          {
            name: '@rabby-wallet/base-utils',
            importNames: ['ThemeColors2024', 'AppColors2024Variants'],
            message:
              'Import ThemeColorsTurbo/AppColorsTurboVariants from @/constant/theme instead.',
          },
          {
            name: '@/components/GlobalBottomSheetModal',
            importNames: [
              'createGlobalBottomSheetModal2024',
              'removeGlobalBottomSheetModal2024',
              'globalBottomSheetModalAddListener2024',
              'presentGlobalBottomSheetModal2024',
              'GlobalBottomSheetModal2024',
            ],
            message:
              'Use the Turbo global bottom sheet exports from @/components/GlobalBottomSheetModal (…Turbo).',
          },
        ],
        patterns: [
          {
            group: [
              '@/components2024/GlobalBottomSheetModal',
              '@/components2024/GlobalBottomSheetModal/*',
            ],
            message:
              'Use @/components/GlobalBottomSheetModal (Turbo) instead of the 2024 path.',
          },
          {
            group: ['@/core/services2024', '@/core/services2024/*'],
            message: 'Use @/core/servicesTurbo instead of services2024.',
          },
        ],
      },
    ],
  },
  settings: {
    'import/resolver': {
      typescript: {},
    },
  },
  overrides: [
    {
      // Single adapter that imports the legacy and Turbo palette names from
      // the shared package.
      files: ['src/constant/theme.ts'],
      rules: {
        'no-restricted-imports': 'off',
      },
    },
    {
      // These files are the single owner of the app layout mutable: they must
      // read react-native's Dimensions (the native, pre-letterbox value) and
      // seed the shared values before any screen renders.
      files: [
        'src/core/dimensions.ts',
        'src/hooks/useAppLayout.ts',
        'src/components/SafeWindowFrame/**',
      ],
      rules: {
        'no-restricted-imports': 'off',
        'no-module-scope-dimensions': 'off',
      },
    },
  ],
};
