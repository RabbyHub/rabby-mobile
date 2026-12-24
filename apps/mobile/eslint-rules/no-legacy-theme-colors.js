const MESSAGE =
  'Do not import the legacy palette (`ThemeColors` / `AppColorsVariants`) directly from `@/constant/theme`. Read colors through `useTheme2024()` (`classicalColors` for legacy values, `colors2024` for 2024 values) or the `createGetStyles2024` ctx. `AppColorsVariants` is re-exported from `@/utils/styles` for raw style helpers.';

const ALLOWED_PATH_PARTS = [
  '/src/constant/',
  '/src/core/theme.ts',
  '/src/hooks/theme.ts',
  '/src/hooks/makeThemeIcon.tsx',
  '/src/utils/styles.ts',
  '/src/assets/',
  '/src/assets2024/',
  '/src/App.tsx',
  '/src/screens/Testkits/',
  '/src/screens/Address/components/WalletItem.tsx',
];

function normalize(filename) {
  return String(filename || '').replace(/\\/g, '/');
}

function isAllowedFile(filename) {
  const file = normalize(filename);
  if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(file)) {
    return true;
  }
  return ALLOWED_PATH_PARTS.some(part => file.includes(part));
}

function isConstantThemeModule(source) {
  if (typeof source !== 'string') {
    return false;
  }
  return (
    source === '@/constant/theme' ||
    source === './constant/theme' ||
    source === '../constant/theme' ||
    /(^|\/)constant\/theme$/.test(source)
  );
}

function hasLegacySpecifier(specifiers) {
  return specifiers.some(specifier => {
    const imported = specifier.imported && specifier.imported.name;
    return imported === 'ThemeColors' || imported === 'AppColorsVariants';
  });
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow importing the legacy palette (ThemeColors/AppColorsVariants) from constant/theme outside palette/tooling layers.',
    },
    schema: [],
  },
  create(context) {
    const filename = context.getFilename();
    if (isAllowedFile(filename)) {
      return {};
    }

    function checkImport(node) {
      if (
        isConstantThemeModule(node.source.value) &&
        hasLegacySpecifier(node.specifiers)
      ) {
        context.report({ node, message: MESSAGE });
      }
    }

    return {
      ImportDeclaration: checkImport,
      ImportExpression(node) {
        if (isConstantThemeModule(node.source.value)) {
          context.report({ node, message: MESSAGE });
        }
      },
      CallExpression(node) {
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'require' &&
          node.arguments.length === 1 &&
          node.arguments[0].type === 'Literal' &&
          isConstantThemeModule(node.arguments[0].value)
        ) {
          context.report({ node, message: MESSAGE });
        }
      },
    };
  },
};
