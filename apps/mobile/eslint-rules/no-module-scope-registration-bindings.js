/**
 * Forbid calling registration-asserting serviceApi helpers at module scope.
 *
 * Helpers such as `bindKeyringEventSync` read the service registry and throw
 * when the service has not been registered yet. Calling them while a module is
 * being evaluated makes correctness depend on import/module-evaluation order,
 * which differs between build environments and Metro caches.
 *
 * Use the deferred variant (`bindKeyringEventAfterRegistration`) or move the
 * binding into a startup task / effect that runs after registration.
 */
const SERVICE_API_IMPORT_PATTERN = /(?:^|\/)core\/serviceApi\//;
const REGISTRATION_BINDING_PATTERN = /^bind[A-Za-z0-9_]*Sync$/;

function isFunctionNode(node) {
  return (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  );
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow module-scope calls to registration-asserting serviceApi helpers',
    },
    schema: [],
    messages: {
      moduleScopeBinding:
        '{{name}} asserts the service is already registered. Do not call it at module scope; use the *AfterRegistration variant or run it from a startup task after registration.',
    },
  },
  create(context) {
    const registrationBindings = new Set();

    return {
      ImportDeclaration(node) {
        const source = node.source?.value;
        if (
          typeof source !== 'string' ||
          !SERVICE_API_IMPORT_PATTERN.test(source)
        ) {
          return;
        }
        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier') continue;
          const imported =
            specifier.imported?.name ?? specifier.imported?.value ?? '';
          if (REGISTRATION_BINDING_PATTERN.test(imported)) {
            registrationBindings.add(specifier.local.name);
          }
        }
      },
      CallExpression(node) {
        if (
          node.callee.type !== 'Identifier' ||
          !registrationBindings.has(node.callee.name)
        ) {
          return;
        }
        let ancestor = node.parent;
        while (ancestor) {
          if (isFunctionNode(ancestor)) return;
          ancestor = ancestor.parent;
        }
        context.report({
          node,
          messageId: 'moduleScopeBinding',
          data: { name: node.callee.name },
        });
      },
    };
  },
};
