#!/usr/bin/env node

const assert = require('assert');
const { Linter } = require('eslint');
const noJotaiAtom = require('../eslint-rules/no-jotai-atom');

const linter = new Linter();
linter.defineRule('no-jotai-atom', noJotaiAtom);

const config = {
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  rules: {
    'no-jotai-atom': 'warn',
  },
};

function verify(source) {
  return linter.verify(source, config, 'fixture.ts');
}

const validCases = [
  `import { zCreate } from '@/core/utils/reexports';`,
  `const atom = value => value;`,
  `import { something } from 'another-state-library';`,
];

const invalidCases = [
  `import { atom } from 'jotai';`,
  `import { selectAtom } from 'jotai/utils';`,
  `const { atom } = require('jotai');`,
  `const state = import('jotai');`,
];

validCases.forEach((source, index) => {
  assert.deepStrictEqual(
    verify(source),
    [],
    `expected valid case ${index + 1} to pass`,
  );
});

invalidCases.forEach((source, index) => {
  const messages = verify(source);
  assert.strictEqual(
    messages.length,
    1,
    `expected invalid case ${index + 1} to report once`,
  );
  assert.strictEqual(messages[0].ruleId, 'no-jotai-atom');
  assert.strictEqual(messages[0].severity, 1);
});

console.log('no-jotai-atom rule: ok');
