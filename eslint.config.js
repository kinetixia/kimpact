export default [
  {
    files: ['**/*.{js,mjs}'],
    rules: {
      'no-dupe-keys': 'error',
      'no-dupe-class-members': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
      'no-async-promise-executor': 'error',
      'no-self-assign': 'error',
      'no-constant-binary-expression': 'error',
      'use-isnan': 'error',
    },
  },
]
