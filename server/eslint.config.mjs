// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import noStaleRelationFk from './eslint-rules/no-stale-relation-fk.js';

// Local, project-specific rules — not published, just a plain object
// implementing ESLint's rule API (see eslint-rules/*.js for why each
// one exists).
const localRules = {
  rules: { 'no-stale-relation-fk': noStaleRelationFk },
};

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'eslint-rules/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    plugins: { local: localRules },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      "prettier/prettier": ["error", { endOfLine: "auto" }],
      // See eslint-rules/no-stale-relation-fk.js and
      // docs/backend-overview.md's "Changing a relation" convention.
      // 'warn', not 'error' — this is a syntactic heuristic (no type
      // info, class-level not call-site-level), so a finding is a
      // prompt to go look, not a guaranteed bug.
      'local/no-stale-relation-fk': 'warn',
    },
  },
);
