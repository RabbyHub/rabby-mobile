const path = require('path');

const srcRoot = path.resolve(__dirname, '../src');

function isInside(filePath, dirPath) {
  const relative = path.relative(dirPath, filePath);
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  );
}

function isOldImplementationFile(filename) {
  if (!filename || filename.startsWith('<')) return false;
  const normalized = path.resolve(filename);
  return (
    isInside(
      normalized,
      path.join(srcRoot, 'components/GlobalBottomSheetModalOld'),
    ) ||
    normalized === path.join(srcRoot, 'core/services/appWinOld.ts') ||
    normalized === path.join(srcRoot, 'core/services/appWinOld.test.ts') ||
    normalized ===
      path.join(srcRoot, 'core/services/appWinOld.dismiss.test.ts') ||
    normalized === path.join(srcRoot, 'constant/theme.ts')
  );
}

function importedName(specifier) {
  return specifier.imported && specifier.imported.name;
}

module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Warn when a transitional Old-suffixed UI API is imported. Old APIs remain valid, but new work should use Turbo.',
    },
    schema: [],
  },
  create(context) {
    const filename = context.getFilename();
    if (isOldImplementationFile(filename)) {
      return {};
    }

    const report = node =>
      context.report({
        node,
        message:
          'Legacy UI API ("Old" suffix) is transitional. Prefer the Turbo equivalent when touching this file.',
      });

    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        if (
          source === '@/components/GlobalBottomSheetModalOld' ||
          source.startsWith('@/components/GlobalBottomSheetModalOld/') ||
          source === '@/core/services/appWinOld'
        ) {
          report(node);
          return;
        }

        if (source === '@/core/serviceApi/appWin') {
          const spec = node.specifiers.find(
            item => importedName(item) === 'apisAppWinOld',
          );
          if (spec) report(spec);
          return;
        }

        if (source === '@/utils/styles') {
          const spec = node.specifiers.find(
            item => importedName(item) === 'createGetStylesOld',
          );
          if (spec) report(spec);
          return;
        }

        if (source === '@/hooks/theme') {
          const spec = node.specifiers.find(item =>
            ['useThemeStylesOld', 'useThemeColorsOld'].includes(
              importedName(item),
            ),
          );
          if (spec) report(spec);
          return;
        }

        if (source === '@/constant/theme') {
          const spec = node.specifiers.find(item =>
            ['ThemeColorsOld', 'AppColorsOldVariants'].includes(
              importedName(item),
            ),
          );
          if (spec) report(spec);
        }
      },
    };
  },
};
