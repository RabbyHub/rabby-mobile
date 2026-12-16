/**
 * Require every navigator screen component to be a loadable wrapper.
 *
 * A static screen import in a navigator evaluates the screen module (and its
 * top-level work) when the navigator module loads. That defeats the lazy
 * loadable boundary used for Entry Freeze / route preloading and makes module
 * loading look like page render cost.
 *
 * Loadable screens come from `@/perfs/loadables/*` (or a local
 * `registerAppScreen(...)` call) and may be wrapped by HOCs such as
 * `withScreenPropsInjection` / `withRegressionScenario`.
 */

const LOADABLE_IMPORT_MARKER = '/perfs/loadables/';
const REGISTER_HELPER_SOURCE = '@/perfs/apis';

function unwrap(node) {
  let current = node;
  while (
    current &&
    [
      'ChainExpression',
      'ParenthesizedExpression',
      'TSAsExpression',
      'TSNonNullExpression',
      'TSTypeAssertion',
    ].includes(current.type)
  ) {
    current = current.expression;
  }
  return current;
}

function getPropertyName(node) {
  if (!node) {
    return null;
  }

  if (node.type === 'Identifier') {
    return node.name;
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }

  return null;
}

function isNavigatorScreenElement(node) {
  if (node.type !== 'JSXOpeningElement') {
    return false;
  }

  const { name } = node;
  if (name.type === 'JSXIdentifier') {
    return name.name === 'Screen';
  }

  if (name.type === 'JSXMemberExpression') {
    return name.property?.name === 'Screen';
  }

  return false;
}

function getJsxAttribute(openingElement, name) {
  return openingElement.attributes.find(
    attribute =>
      attribute.type === 'JSXAttribute' &&
      attribute.name.type === 'JSXIdentifier' &&
      attribute.name.name === name,
  );
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require navigator screen props to reference loadable screen wrappers.',
    },
    messages: {
      notLoadable:
        'Navigator screen component "{{name}}" is not a loadable wrapper{{detail}}. Import it from "@/perfs/loadables/*" or register it with registerAppScreen(...) instead of statically importing the screen module.',
    },
    schema: [],
  },
  create(context) {
    const imports = new Map();
    const variables = new Map();

    for (const statement of context.getSourceCode().ast.body) {
      if (statement.type === 'ImportDeclaration' && statement.source?.value) {
        const source = statement.source.value;
        for (const specifier of statement.specifiers) {
          if (specifier.type === 'ImportDefaultSpecifier') {
            imports.set(specifier.local.name, { source, imported: 'default' });
          } else if (specifier.type === 'ImportSpecifier') {
            imports.set(specifier.local.name, {
              source,
              imported:
                getPropertyName(specifier.imported) || specifier.local.name,
            });
          } else if (specifier.type === 'ImportNamespaceSpecifier') {
            imports.set(specifier.local.name, { source, imported: '*' });
          }
        }
        continue;
      }

      if (statement.type === 'VariableDeclaration') {
        for (const declaration of statement.declarations) {
          if (
            declaration.type === 'VariableDeclarator' &&
            declaration.id.type === 'Identifier' &&
            declaration.init
          ) {
            variables.set(declaration.id.name, declaration.init);
          }
        }
        continue;
      }

      if (
        statement.type === 'ExportNamedDeclaration' &&
        statement.declaration?.type === 'VariableDeclaration'
      ) {
        for (const declaration of statement.declaration.declarations) {
          if (
            declaration.type === 'VariableDeclarator' &&
            declaration.id.type === 'Identifier' &&
            declaration.init
          ) {
            variables.set(declaration.id.name, declaration.init);
          }
        }
      }
    }

    function isLoadableImport(importInfo) {
      return (
        typeof importInfo.source === 'string' &&
        importInfo.source.includes(LOADABLE_IMPORT_MARKER)
      );
    }

    function isRegisterAppScreenCall(node) {
      if (!node || node.type !== 'CallExpression') {
        return false;
      }

      const callee = unwrap(node.callee);
      if (!callee || callee.type !== 'Identifier') {
        return false;
      }

      if (callee.name === 'registerAppScreen') {
        return true;
      }

      const importInfo = imports.get(callee.name);
      return (
        importInfo?.source === REGISTER_HELPER_SOURCE &&
        importInfo.imported === 'registerAppScreen'
      );
    }

    function resolveExpression(node, seen = new Set()) {
      const current = unwrap(node);
      if (!current) {
        return { ok: false, detail: '' };
      }

      if (current.type === 'CallExpression') {
        if (isRegisterAppScreenCall(current)) {
          return { ok: true };
        }

        // HOCs such as withScreenPropsInjection / withRegressionScenario wrap
        // the loadable component as their first argument.
        if (current.arguments.length > 0) {
          const wrapped = resolveExpression(current.arguments[0], seen);
          if (wrapped.ok) {
            return wrapped;
          }
        }

        return { ok: false, detail: '' };
      }

      if (current.type === 'Identifier') {
        const name = current.name;
        if (seen.has(name)) {
          return { ok: false, detail: '' };
        }
        seen.add(name);

        if (variables.has(name)) {
          return resolveExpression(variables.get(name), seen);
        }

        const importInfo = imports.get(name);
        if (importInfo) {
          if (isLoadableImport(importInfo)) {
            return { ok: true };
          }
          return {
            ok: false,
            detail: ` (static import from "${importInfo.source}")`,
          };
        }

        return { ok: false, detail: ` (local component "${name}")` };
      }

      if (current.type === 'MemberExpression') {
        return resolveExpression(current.object, seen);
      }

      return { ok: false, detail: '' };
    }

    return {
      JSXOpeningElement(node) {
        if (!isNavigatorScreenElement(node)) {
          return;
        }

        const componentAttribute = getJsxAttribute(node, 'component');
        if (
          !componentAttribute ||
          componentAttribute.value?.type !== 'JSXExpressionContainer'
        ) {
          return;
        }

        const expression = componentAttribute.value.expression;
        const result = resolveExpression(expression);
        if (result.ok) {
          return;
        }

        context.report({
          node: componentAttribute.value,
          messageId: 'notLoadable',
          data: {
            name: context.getSourceCode().getText(expression),
            detail: result.detail || '',
          },
        });
      },
    };
  },
};
