const MESSAGE =
  'Jotai is deprecated; use Zustand (zCreate) for new state. See apps/mobile/skills/state-management.md. This is a warning during migration.';

function isJotaiSource(value) {
  return (
    typeof value === 'string' &&
    (value === 'jotai' || value.startsWith('jotai/'))
  );
}

module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Warn when Jotai atoms are imported. Jotai is deprecated in favor of Zustand; migration is incremental.',
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (isJotaiSource(node.source.value)) {
          context.report({ node, message: MESSAGE });
        }
      },
      ImportExpression(node) {
        if (isJotaiSource(node.source.value)) {
          context.report({ node, message: MESSAGE });
        }
      },
      CallExpression(node) {
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'require' &&
          node.arguments.length === 1 &&
          node.arguments[0].type === 'Literal' &&
          isJotaiSource(node.arguments[0].value)
        ) {
          context.report({ node, message: MESSAGE });
        }
      },
    };
  },
};
